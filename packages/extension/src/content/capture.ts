/**
 * Content Script — KuraCode Capture Engine & Safe Inline UI.
 *
 * Implements non-destructive, collision-free inline Save button injection.
 * Non-negotiable principle: Host controls ALWAYS win.
 * - Structurally toolbar-aware (places next to native controls without layout disruption)
 * - Safe edge slot fallback (anchored bottom-right, well clear of top-right copy buttons)
 * - Zero host event interception; zero host style mutation
 * - Frame-aligned batching and streaming debounce (under 20ms per block)
 * - Full support for User Settings (Off / Hover only / Always) and Per-Site disable
 */
import { cleanCode, detectLanguage, extractCodeText, nearestHeading } from '../shared/cleaner';
import { getActiveWorkspace, listSnippets, makeSnippet, saveSnippet } from '../shared/storage';
import { computeContentHash } from '../shared/hash';
import {
  MSG_CAPTURE_SELECTION,
  MSG_GET_PAGE_DIAGNOSTIC,
  MSG_TOGGLE_SITE_INLINE,
  MSG_INLINE_SETTINGS_CHANGED,
  MSG_GET_SITE_STATUS,
  type ExtensionMessage,
} from '../shared/messages';
import type { SnippetContext } from '../shared/types';
import {
  getInlineSettings,
  isInlineEnabledForHost,
  toggleHostDisabled,
  type InlineSettings,
} from '../shared/inline-settings';
import { placeInlineButton, setButtonLabel, UI_CONTAINER_ATTR, type PlacementResult } from './placement-engine';
import { validatePlacementSafety } from './collision-guard';
import { buildPageDiagnostic } from './diagnostic';
import { applyCaptureSettings, getSettings } from '../shared/settings';

const ATTR_INSTRUMENTED = 'data-kuracode-ui';

interface ActiveBlockRecord {
  pre: HTMLElement;
  hostEl: HTMLElement;
  btn: HTMLButtonElement;
  slot: 'toolbar' | 'bottom-right';
  cleanup: () => void;
}

const activeBlocks = new WeakMap<HTMLElement, ActiveBlockRecord>();
let currentSettings: InlineSettings | null = null;
let mutationRafId = 0;
let streamingDebounceTimer: number | null = null;
let observer: MutationObserver | null = null;
const observedShadowRoots = new WeakSet<ShadowRoot>();
const OBSERVE_OPTIONS: MutationObserverInit = { childList: true, subtree: true, characterData: true };

/**
 * Every <pre> on the page, including those inside open shadow roots: web-component
 * sites (e.g. MDN's <mdn-code-example>) render code there, out of document.querySelectorAll's reach.
 * Shadow roots found here are observed too, so code rendered into them later is picked up.
 * ponytail: walks every element per scan (scans are debounced); track roots incrementally if it shows in profiles.
 */
function findCodeBlocks(): HTMLElement[] {
  const pres: HTMLElement[] = [];
  const visit = (root: Document | ShadowRoot) => {
    pres.push(...root.querySelectorAll<HTMLElement>('pre'));
    for (const el of root.querySelectorAll('*')) {
      const shadow = el.shadowRoot;
      if (!shadow || el.hasAttribute(UI_CONTAINER_ATTR)) continue; // our own button hosts hold no code
      if (observer && !observedShadowRoots.has(shadow)) {
        observedShadowRoots.add(shadow);
        observer.observe(shadow, OBSERVE_OPTIONS);
      }
      visit(shadow);
    }
  };
  visit(document);
  return pres;
}

function autoTitle(code: string): string {
  const first = code
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!first) return 'Untitled snippet';
  const cleaned = first.replace(/[{}();]/g, '').trim();
  return cleaned.slice(0, 48) || 'Untitled snippet';
}

async function buildContext(pre: HTMLElement | null): Promise<SnippetContext> {
  const context: SnippetContext = {
    sourceUrl: location.href,
    pageTitle: document.title,
    domain: location.hostname,
    capturedAt: Date.now(),
    heading: nearestHeading(pre),
  };
  return applyCaptureSettings(context, await getSettings());
}

/** Saves a capture. Returns 'duplicate' when the active workspace already holds the same code. */
async function persistSnippet(
  raw: string,
  language: string,
  context: SnippetContext,
): Promise<'saved' | 'duplicate'> {
  const cleaned = cleanCode(raw);
  const activeWorkspace = await getActiveWorkspace();
  const hash = computeContentHash(cleaned);
  const existing = await listSnippets(activeWorkspace);
  if (existing.some((s) => s.contentHash === hash)) return 'duplicate';
  await saveSnippet(
    makeSnippet({
      title: autoTitle(cleaned),
      code: cleaned,
      raw,
      language,
      context,
      workspaceId: activeWorkspace,
      contentHash: hash,
    }),
  );
  return 'saved';
}

/** Small, self-contained confirmation (shadow DOM, so host styles can't touch it). */
function showPageToast(message: string): void {
  document.querySelector('[data-kuracode-toast]')?.remove();
  const host = document.createElement('div');
  host.setAttribute('data-kuracode-toast', '');
  host.setAttribute(ATTR_INSTRUMENTED, 'toast');
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.textContent = message;
  box.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:320px;padding:10px 14px;' +
    'border-radius:8px;background:#161b22;color:#f0f6fc;border:1px solid #00b96c;' +
    'font:500 13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);';
  root.append(box);
  document.documentElement.append(host);
  window.setTimeout(() => host.remove(), 2600);
}

function showSaved(btn: HTMLButtonElement): void {
  setButtonLabel(btn, true);
  window.setTimeout(() => {
    setButtonLabel(btn, false);
  }, 2000);
}

async function captureElement(pre: HTMLElement, btn: HTMLButtonElement): Promise<void> {
  const codeEl = pre.querySelector('code');
  const raw = extractCodeText(codeEl ?? pre);
  if (!raw.trim()) return;
  const language = detectLanguage(codeEl ?? pre, raw);
  const context = await buildContext(pre);
  const result = await persistSnippet(raw, language, context);
  showSaved(btn);
  if (result === 'duplicate') showPageToast('Already in your KuraCode library');
}

/**
 * Removes active inline UI from a code block cleanly.
 */
function removeBlockUI(pre: HTMLElement): void {
  const record = activeBlocks.get(pre);
  if (record) {
    record.cleanup();
    activeBlocks.delete(pre);
  }
  pre.removeAttribute(ATTR_INSTRUMENTED);
}

/**
 * Attaches safe inline Save button to a code block.
 */
function instrumentBlock(pre: HTMLElement, settings: InlineSettings): void {
  // If already instrumented and connected, skip
  if (activeBlocks.has(pre) && activeBlocks.get(pre)?.hostEl.isConnected) {
    return;
  }

  // Ensure clean slate
  removeBlockUI(pre);

  if (!isInlineEnabledForHost(settings, location.hostname)) {
    return;
  }

  // Run placement engine
  const placement: PlacementResult | null = placeInlineButton(pre, settings.mode, location.hostname);
  if (!placement) {
    // If no safe slot exists, host controls win — do not inject
    return;
  }

  const { hostEl, buttonEl, slot } = placement;
  pre.setAttribute(ATTR_INSTRUMENTED, 'true');

  const cleanups: (() => void)[] = [];

  // 1. Click handling: listeners attached ONLY to our own button in bubble phase
  const onClick = (e: MouseEvent) => {
    e.stopPropagation(); // Stop only for clicks that originated on our button
    void captureElement(pre, buttonEl);
  };
  buttonEl.addEventListener('click', onClick);
  cleanups.push(() => buttonEl.removeEventListener('click', onClick));

  // 2. Keyboard handling: Enter / Space triggers button
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      e.preventDefault();
      void captureElement(pre, buttonEl);
    }
  };
  buttonEl.addEventListener('keydown', onKeyDown);
  cleanups.push(() => buttonEl.removeEventListener('keydown', onKeyDown));

  // 3. Hover / Focus management for edge slot
  if (slot === 'bottom-right') {
    let hideTimer = 0;
    const show = () => {
      window.clearTimeout(hideTimer);
      buttonEl.classList.add('visible');
    };
    const scheduleHide = () => {
      window.clearTimeout(hideTimer);
      if (settings.mode === 'hover') {
        hideTimer = window.setTimeout(() => buttonEl.classList.remove('visible'), 350);
      }
    };

    if (settings.mode === 'always') {
      buttonEl.classList.add('visible');
    } else {
      pre.addEventListener('mouseenter', show);
      pre.addEventListener('mouseleave', scheduleHide);
      hostEl.addEventListener('mouseenter', show);
      hostEl.addEventListener('mouseleave', scheduleHide);
      pre.addEventListener('focusin', show);
      pre.addEventListener('focusout', scheduleHide);

      cleanups.push(() => {
        window.clearTimeout(hideTimer);
        pre.removeEventListener('mouseenter', show);
        pre.removeEventListener('mouseleave', scheduleHide);
        hostEl.removeEventListener('mouseenter', show);
        hostEl.removeEventListener('mouseleave', scheduleHide);
        pre.removeEventListener('focusin', show);
        pre.removeEventListener('focusout', scheduleHide);
      });
    }
  }

  // 4. ResizeObserver for dynamic collision re-checks
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      const safety = validatePlacementSafety(buttonEl, hostEl, pre, []);
      if (!safety.safe) {
        removeBlockUI(pre);
      }
    });
    ro.observe(pre);
    cleanups.push(() => ro.disconnect());
  }

  const record: ActiveBlockRecord = {
    pre,
    hostEl,
    btn: buttonEl,
    slot: slot === 'toolbar' ? 'toolbar' : 'bottom-right',
    cleanup: () => {
      cleanups.forEach((fn) => fn());
      hostEl.remove();
    },
  };

  activeBlocks.set(pre, record);
}

/**
 * Scans and instruments all visible code blocks on the page.
 */
function scanAndInstrument(): void {
  if (!currentSettings || !isInlineEnabledForHost(currentSettings, location.hostname)) {
    return;
  }
  findCodeBlocks().forEach((pre) => instrumentBlock(pre, currentSettings!));
}

/**
 * Debounced batch processing of DOM mutations.
 */
function handleMutations(): void {
  if (mutationRafId) cancelAnimationFrame(mutationRafId);
  mutationRafId = requestAnimationFrame(() => {
    // If streaming tokens are actively arriving, debounce slightly to avoid churning
    if (streamingDebounceTimer) window.clearTimeout(streamingDebounceTimer);
    streamingDebounceTimer = window.setTimeout(() => {
      scanAndInstrument();
    }, 40);
  });
}

function startMutationObserver(): void {
  observer = new MutationObserver((records) => {
    let hasRelevantChange = false;
    for (const record of records) {
      if (record.target instanceof HTMLElement && record.target.closest(`[${ATTR_INSTRUMENTED}]`)) {
        continue;
      }
      if (record.addedNodes.length > 0 || record.type === 'characterData') {
        hasRelevantChange = true;
        break;
      }
    }
    if (hasRelevantChange) handleMutations();
  });

  observer.observe(document.body || document.documentElement, OBSERVE_OPTIONS);
}

/** The current selection, including text selected inside inputs and textareas. */
function selectedText(): { text: string; anchor: HTMLElement | null } {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type === 'text')) {
    const { selectionStart: start, selectionEnd: end } = active;
    if (start !== null && end !== null && end > start) return { text: active.value.slice(start, end), anchor: active };
  }
  const selection = window.getSelection();
  return { text: selection?.toString() ?? '', anchor: (selection?.anchorNode?.parentElement as HTMLElement | null) ?? null };
}

async function captureSelection(): Promise<void> {
  const { text, anchor } = selectedText();
  if (!text.trim()) {
    showPageToast('Select some code first, then press the shortcut again.');
    return;
  }
  const pre = anchor?.closest('pre') ?? anchor;
  const codeEl = pre?.querySelector<HTMLElement>('code');
  const language = detectLanguage(codeEl ?? pre, text);
  const context = await buildContext(pre);
  const result = await persistSnippet(text, language, context);
  showPageToast(result === 'duplicate' ? 'Already in your KuraCode library' : 'Saved to KuraCode');
}

/**
 * Message listener for extension inter-surface communication.
 */
chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const msg = message as ExtensionMessage;
  if (!msg || !msg.kind) return false;

  if (msg.kind === MSG_CAPTURE_SELECTION) {
    void captureSelection().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.kind === MSG_GET_PAGE_DIAGNOSTIC) {
    const diagnostic = buildPageDiagnostic();
    sendResponse({ ok: true, diagnostic });
    return false;
  }

  if (msg.kind === MSG_TOGGLE_SITE_INLINE) {
    void (async () => {
      const targetHost = msg.hostname || location.hostname;
      const isNowDisabled = await toggleHostDisabled(targetHost);
      currentSettings = await getInlineSettings();
      if (isNowDisabled) {
        findCodeBlocks().forEach(removeBlockUI);
      } else {
        scanAndInstrument();
      }
      sendResponse({ ok: true, disabled: isNowDisabled });
    })();
    return true;
  }

  if (msg.kind === MSG_INLINE_SETTINGS_CHANGED) {
    void (async () => {
      currentSettings = await getInlineSettings();
      if (!isInlineEnabledForHost(currentSettings, location.hostname)) {
        findCodeBlocks().forEach(removeBlockUI);
      } else {
        scanAndInstrument();
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.kind === MSG_GET_SITE_STATUS) {
    void (async () => {
      const settings = currentSettings ?? (await getInlineSettings());
      const enabled = isInlineEnabledForHost(settings, location.hostname);
      sendResponse({ ok: true, enabled, mode: settings.mode, hostname: location.hostname });
    })();
    return true;
  }

  return false;
});

// Bootstrap execution
if (!(window as unknown as { __kuracode?: boolean }).__kuracode) {
  (window as unknown as { __kuracode?: boolean }).__kuracode = true;

  void (async () => {
    currentSettings = await getInlineSettings();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        startMutationObserver();
        scanAndInstrument();
      });
    } else {
      startMutationObserver();
      scanAndInstrument();
    }
  })();
}
