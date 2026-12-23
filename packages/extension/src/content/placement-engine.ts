/**
 * Safe Placement Engine for Inline Save Button.
 *
 * Implements the 3-tier placement strategy:
 * Tier A: Toolbar sibling (inserted alongside native controls)
 * Tier B: Edge slot (anchored to bottom-right corner, away from top-right native controls)
 * Tier C: None (do not inject if no safe, collision-free slot exists)
 *
 * Rule: Host controls ALWAYS win; never cover them, never mutate host layout destructively.
 */
import { detectCodeBlockToolbar, type DetectedToolbar } from './toolbar-detector';
import { validatePlacementSafety } from './collision-guard';
import { KNOWN_HOST_RULES, type InlineButtonMode } from '../shared/inline-settings';

export type PlacementSlot = 'toolbar' | 'bottom-right' | 'none';

export interface PlacementResult {
  slot: PlacementSlot;
  hostEl: HTMLElement;
  buttonEl: HTMLButtonElement;
  shadowRoot: ShadowRoot;
}

export const UI_CONTAINER_ATTR = 'data-kuracode-inline';

const SHARED_CSS = `
  :host {
    all: initial;
    display: inline-flex !important;
    vertical-align: middle;
  }
  @media print {
    :host { display: none !important; }
  }
  button {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    font-size: 12px;
    line-height: 1;
    font-weight: 500;
    cursor: pointer;
    border: none;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    user-select: none;
    outline: none;
    transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.1s ease;
  }
  button:focus-visible {
    outline: 2px solid #E6B55C;
    outline-offset: 1px;
  }
  svg {
    width: 13px;
    height: 13px;
    fill: currentColor;
    flex-shrink: 0;
  }
  .label {
    white-space: nowrap;
  }
`;

const TOOLBAR_BTN_CSS = `
  ${SHARED_CSS}
  button {
    padding: 3px 8px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
    color: #C5C7CE;
    border: 1px solid rgba(255, 255, 255, 0.12);
    /* The host element carries pointer-events:none so it can never intercept a
       click meant for a host control. pointer-events is inherited, so the button
       itself must opt back in or it is injected but unclickable. */
    pointer-events: auto;
  }
  button:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #FFFFFF;
  }
  button:active {
    transform: scale(0.97);
  }
  button.saved {
    color: #23C185;
    border-color: rgba(35, 193, 133, 0.4);
    background: rgba(35, 193, 133, 0.1);
  }
`;

const EDGE_BTN_CSS = `
  ${SHARED_CSS}
  :host {
    position: absolute;
    bottom: 8px;
    right: 8px;
    z-index: 10;
    pointer-events: none;
  }
  button {
    padding: 5px 10px;
    border-radius: 6px;
    background: rgba(22, 24, 29, 0.90);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #EDEDEF;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    pointer-events: auto;
    opacity: 0;
    transform: scale(0.95);
  }
  button.visible {
    opacity: 1;
    transform: scale(1);
  }
  button:hover {
    background: rgba(32, 35, 42, 0.98);
    color: #FFFFFF;
  }
  button:active {
    transform: scale(0.97);
  }
  button.saved {
    color: #23C185;
    border-color: rgba(35, 193, 133, 0.4);
  }
`;

function createShadowButton(css: string): { host: HTMLElement; btn: HTMLButtonElement; shadow: ShadowRoot } {
  const host = document.createElement('div');
  host.setAttribute(UI_CONTAINER_ATTR, 'true');
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = css;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Save to KuraCode');
  btn.title = 'Save to KuraCode';

  setButtonLabel(btn, false);

  shadow.append(style, btn);
  return { host, btn, shadow };
}

export function setButtonLabel(btn: HTMLButtonElement, saved: boolean): void {
  btn.replaceChildren();

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    saved
      ? 'M20 6 9 17l-5-5 1.4-1.4L9 14.2 18.6 4.6 20 6z'
      : 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z',
  );
  svg.append(path);

  const span = document.createElement('span');
  span.className = 'label';
  span.textContent = saved ? 'Saved' : 'Save';

  btn.append(svg, span);
  if (saved) {
    btn.classList.add('saved');
  } else {
    btn.classList.remove('saved');
  }
}

/**
 * Attempts placement in detected toolbar (Strategy A).
 */
function tryToolbarPlacement(
  pre: HTMLElement,
  toolbarInfo: DetectedToolbar,
): PlacementResult | null {
  const { actionsContainer, nativeCopyButton, placement } = toolbarInfo;
  const { host, btn, shadow } = createShadowButton(TOOLBAR_BTN_CSS);

  host.style.display = 'inline-flex';
  host.style.alignItems = 'center';
  host.style.verticalAlign = 'middle';
  host.style.pointerEvents = 'none';

  // Insert into toolbar actions container as sibling
  if (nativeCopyButton && nativeCopyButton.parentElement === actionsContainer) {
    if (placement === 'prepend') {
      actionsContainer.insertBefore(host, nativeCopyButton);
    } else {
      actionsContainer.insertBefore(host, nativeCopyButton.nextSibling);
    }
  } else if (actionsContainer.firstChild) {
    actionsContainer.insertBefore(host, actionsContainer.firstChild);
  } else {
    actionsContainer.append(host);
  }

  // Verify safety immediately
  const safety = validatePlacementSafety(
    btn,
    host,
    toolbarInfo.toolbar,
    nativeCopyButton ? [nativeCopyButton] : [],
  );

  if (!safety.safe) {
    host.remove();
    return null;
  }

  return { slot: 'toolbar', hostEl: host, buttonEl: btn, shadowRoot: shadow };
}

/**
 * Anchors tried for the edge slot, in order of preference. A host's own floating
 * control is most often pinned top-right, so we start furthest from it.
 */
const EDGE_ANCHORS: { bottom?: string; top?: string; right?: string; left?: string }[] = [
  { bottom: '8px', right: '8px' },
  { bottom: '8px', left: '8px' },
  { top: '8px', left: '8px' },
];

/**
 * The element whose subtree can hold controls that visually overlay this code
 * block. A host control pinned over the block is frequently a sibling of the
 * <pre> inside a positioned wrapper, so checking only the <pre> would miss it.
 */
function getCollisionContextRoot(pre: HTMLElement): HTMLElement {
  const parent = pre.parentElement;
  if (!parent || parent === document.body || parent === document.documentElement) {
    return pre;
  }
  return parent;
}

/**
 * Attempts placement in an edge slot anchored inside the <pre> (Strategy B).
 * Each anchor is validated against every host control that could overlay the
 * block; the first collision-free anchor wins, and if none is safe we inject
 * nothing so the host's own controls keep the space.
 */
function tryEdgePlacement(
  pre: HTMLElement,
): PlacementResult | null {
  const contextRoot = getCollisionContextRoot(pre);

  const computedPos = window.getComputedStyle(pre).position;
  if (computedPos === 'static') {
    pre.style.position = 'relative';
  }

  for (const anchor of EDGE_ANCHORS) {
    const { host, btn, shadow } = createShadowButton(EDGE_BTN_CSS);

    host.style.position = 'absolute';
    host.style.bottom = anchor.bottom ?? '';
    host.style.top = anchor.top ?? '';
    host.style.right = anchor.right ?? '';
    host.style.left = anchor.left ?? '';
    host.style.zIndex = '5';
    host.style.pointerEvents = 'none';
    host.style.display = 'inline-flex';
    host.style.width = 'max-content';
    host.style.height = 'max-content';

    pre.append(host);

    const safety = validatePlacementSafety(btn, host, contextRoot, []);
    if (safety.safe) {
      return { slot: 'bottom-right', hostEl: host, buttonEl: btn, shadowRoot: shadow };
    }
    host.remove();
  }

  return null;
}

/**
 * Executes the full placement engine for a code block.
 */
export function placeInlineButton(
  pre: HTMLElement,
  mode: InlineButtonMode,
  hostname: string,
): PlacementResult | null {
  if (mode === 'off') return null;

  // Determine host preferences if any
  const rule = KNOWN_HOST_RULES[hostname.toLowerCase()];
  const preferToolbar = !rule || rule.preferredSlot === 'toolbar';

  // 1. Try Strategy A (Toolbar) if permitted
  if (preferToolbar && (!rule || !rule.forbiddenSlots.includes('toolbar'))) {
    const toolbar = detectCodeBlockToolbar(pre);
    if (toolbar) {
      const res = tryToolbarPlacement(pre, toolbar);
      if (res) return res;
    }
  }

  // 2. Try Strategy B (Bottom-Right edge slot anchored inside pre)
  const edgeRes = tryEdgePlacement(pre);
  if (edgeRes) {
    // In 'hover' mode, button remains invisible until hover or focus
    if (mode === 'always') {
      edgeRes.buttonEl.classList.add('visible');
    }
    return edgeRes;
  }

  // 3. Strategy C: None (do not inject)
  return null;
}
