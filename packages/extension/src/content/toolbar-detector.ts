/**
 * Structural Toolbar Detector for Code Blocks.
 *
 * Detects toolbars structurally (never relying purely on fragile host class names).
 * Looks for adjacent or embedded header elements containing language tags, copy buttons,
 * or interactive controls aligned in a row.
 */

export interface DetectedToolbar {
  /** The root toolbar element */
  toolbar: HTMLElement;
  /** The container where action buttons reside (can be toolbar itself) */
  actionsContainer: HTMLElement;
  /** Where to insert our button relative to native controls: 'prepend' or 'append' */
  placement: 'prepend' | 'append';
  /** Detected native copy button, if present */
  nativeCopyButton: HTMLElement | null;
}

const COPY_LABEL_REGEX = /copy|clipboard|duplicate|clippy/i;

/**
 * Checks if an element is an interactive control (button, role=button, etc.)
 */
export function isInteractiveElement(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select') return true;
  const role = el.getAttribute('role');
  if (role === 'button' || role === 'link' || role === 'menuitem') return true;
  if (el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1') return true;
  return false;
}

/**
 * Checks if an interactive element looks like a native Copy / Clipboard button.
 */
export function isCopyLikeButton(el: Element): boolean {
  if (!isInteractiveElement(el)) return false;
  const aria = el.getAttribute('aria-label') || '';
  const title = (el as HTMLElement).title || el.getAttribute('title') || '';
  const text = (el.textContent || '').trim();
  const className = typeof el.className === 'string' ? el.className : '';
  const id = el.id || '';

  return (
    COPY_LABEL_REGEX.test(aria) ||
    COPY_LABEL_REGEX.test(title) ||
    COPY_LABEL_REGEX.test(text) ||
    COPY_LABEL_REGEX.test(className) ||
    COPY_LABEL_REGEX.test(id)
  );
}

/**
 * Checks if an element has horizontal flex/grid row alignment characteristic of a toolbar.
 */
function isRowLayout(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const display = style.display;
  if (display.includes('flex')) {
    return style.flexDirection === 'row' || style.flexDirection === 'row-reverse' || !style.flexDirection;
  }
  if (display.includes('grid')) {
    return true;
  }
  return false;
}

/**
 * Inspects a candidate container to see if it qualifies structurally as a code-block toolbar.
 */
function inspectCandidate(candidate: Element | null, pre: HTMLElement): DetectedToolbar | null {
  if (!(candidate instanceof HTMLElement)) return candidate ? null : null;
  if (candidate === pre) return null;

  // A host control is never a toolbar. Without this, a bare "Copy" button that
  // happens to wrap a <span> is mistaken for a toolbar and our button is nested
  // *inside* the host's own control, covering it. The collision guard cannot
  // catch that case, because the element it validates against is the very
  // control being covered.
  if (isInteractiveElement(candidate)) return null;

  // Must be visible
  const rect = candidate.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;

  // Find all interactive controls in candidate
  const interactiveEls = Array.from(candidate.querySelectorAll('*')).filter(isInteractiveElement);
  const nativeCopyBtn = interactiveEls.find(isCopyLikeButton) as HTMLElement | undefined;

  // A language indicator must actually look like one. A bare `span` or `code`
  // matches nearly every element on a page and is not evidence of a toolbar.
  const hasLangIndicator = !!candidate.querySelector(
    '[class*="lang"], [class*="language"], [data-language], [data-lang]',
  );

  // A toolbar must have at least one interactive control, or both row layout and a language indicator
  if (interactiveEls.length === 0 && !hasLangIndicator) {
    return null;
  }

  // Determine actions container: look for an inner container holding the buttons, or use candidate
  let actionsContainer = candidate;
  if (nativeCopyBtn && nativeCopyBtn.parentElement && nativeCopyBtn.parentElement !== candidate) {
    const parent = nativeCopyBtn.parentElement;
    if (isRowLayout(parent) || parent.childElementCount <= 4) {
      actionsContainer = parent;
    }
  } else {
    // If there's an element on the right (flex end or float right)
    const subGroups = Array.from(candidate.children).filter((c) => c instanceof HTMLElement) as HTMLElement[];
    const rightGroup = subGroups.find((g) => {
      const style = window.getComputedStyle(g);
      return (
        style.justifyContent.includes('end') ||
        style.marginLeft === 'auto' ||
        g.querySelector('button, [role="button"]')
      );
    });
    if (rightGroup) actionsContainer = rightGroup;
  }

  // Placement: if native copy button is present, we place as sibling before it or after it
  // Default is 'prepend' inside actions container so we sit to the left of Copy,
  // matching standard toolbar order [Language] ... [Save to KuraCode] [Copy]
  return {
    toolbar: candidate,
    actionsContainer,
    placement: 'prepend',
    nativeCopyButton: nativeCopyBtn || null,
  };
}

/**
 * Structurally detects a code block toolbar for a given <pre> element.
 */
export function detectCodeBlockToolbar(pre: HTMLElement): DetectedToolbar | null {
  // 1. Check preceding sibling element (e.g. Claude Pattern 1, ChatGPT, GitHub)
  const prev = pre.previousElementSibling;
  const fromPrev = inspectCandidate(prev, pre);
  if (fromPrev) return fromPrev;

  // 2. Check parent element's first child if parent is a wrapper container
  const parent = pre.parentElement;
  if (parent && parent.children.length >= 2) {
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (child === pre) break; // only check children before pre
      const fromParentChild = inspectCandidate(child, pre);
      if (fromParentChild) return fromParentChild;
    }
  }

  // 3. Check inside pre for an embedded header toolbar (e.g. Claude Pattern 2)
  for (let i = 0; i < pre.children.length; i++) {
    const child = pre.children[i];
    if (child.tagName === 'CODE') continue;
    const fromEmbedded = inspectCandidate(child, pre);
    if (fromEmbedded) return fromEmbedded;
  }

  return null;
}
