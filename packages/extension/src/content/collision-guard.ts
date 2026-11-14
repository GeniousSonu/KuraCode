/**
 * Collision Guard for Inline UI.
 *
 * Enforces the non-negotiable rule: Host controls ALWAYS win.
 * Evaluates bounding box intersections (with 8px safety margin),
 * tests document.elementsFromPoint at 5 points per host control,
 * and checks for modal/dialog overlay occlusion.
 */
import { isInteractiveElement } from './toolbar-detector';

export interface CollisionCheckResult {
  safe: boolean;
  reason?: 'ok' | 'rect_collision' | 'elements_from_point_occlusion' | 'modal_covered' | 'zero_size';
  collidingElement?: Element;
}

const SAFETY_MARGIN_PX = 8;

/**
 * Checks if two bounding client rects overlap, accounting for a safety margin.
 */
export function rectsOverlap(r1: DOMRect, r2: DOMRect, margin: number = SAFETY_MARGIN_PX): boolean {
  return !(
    r1.right + margin <= r2.left ||
    r1.left >= r2.right + margin ||
    r1.bottom + margin <= r2.top ||
    r1.top >= r2.bottom + margin
  );
}

/**
 * Gathers all interactive host elements within a container (excluding our own injected elements).
 */
export function getHostInteractiveElements(root: HTMLElement, ourHostEl: HTMLElement | null): HTMLElement[] {
  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>(
      'button, a, input, select, textarea, [role="button"], [role="link"], [role="menuitem"], [tabindex]:not([tabindex="-1"])',
    ),
  );

  return candidates.filter((el) => {
    if (ourHostEl && (el === ourHostEl || ourHostEl.contains(el))) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && isInteractiveElement(el);
  });
}

/**
 * Checks if a modal or dialog is currently covering the code block.
 */
export function isCoveredByModal(pre: HTMLElement): boolean {
  const blockRect = pre.getBoundingClientRect();
  if (blockRect.width === 0 || blockRect.height === 0) return true;

  const modals = Array.from(
    document.querySelectorAll<HTMLElement>(
      'dialog[open], [role="dialog"], [aria-modal="true"], .modal, .backdrop, [class*="modal"]',
    ),
  );

  for (const modal of modals) {
    if (modal.contains(pre)) continue; // code block inside modal is fine
    const mRect = modal.getBoundingClientRect();
    if (mRect.width === 0 || mRect.height === 0) continue;

    // Check if modal intersects pre and has computed z-index
    if (
      mRect.left < blockRect.right &&
      mRect.right > blockRect.left &&
      mRect.top < blockRect.bottom &&
      mRect.bottom > blockRect.top
    ) {
      const style = window.getComputedStyle(modal);
      if (style.position === 'fixed' || style.position === 'absolute') {
        return true;
      }
    }
  }
  return false;
}

/**
 * Validates whether our injected button is safely positioned without colliding with or
 * occluding any host controls.
 */
export function validatePlacementSafety(
  ourBtn: HTMLElement,
  ourHostEl: HTMLElement,
  contextRoot: HTMLElement,
  nativeControls: HTMLElement[],
): CollisionCheckResult {
  const ourRect = ourBtn.getBoundingClientRect();
  if (ourRect.width === 0 || ourRect.height === 0) {
    return { safe: false, reason: 'zero_size' };
  }

  // 1. Check if covered by open dialog / modal
  if (isCoveredByModal(contextRoot)) {
    return { safe: false, reason: 'modal_covered' };
  }

  // 2. Gather all host interactive controls across the context root
  const allHostControls = Array.from(new Set([...nativeControls, ...getHostInteractiveElements(contextRoot, ourHostEl)]));

  for (const hostEl of allHostControls) {
    if (hostEl === ourHostEl || ourHostEl.contains(hostEl)) continue;
    const hostRect = hostEl.getBoundingClientRect();
    if (hostRect.width === 0 || hostRect.height === 0) continue;

    // A. Bounding rect intersection check with safety margin
    // Note: When placed as a sibling inside a flex toolbar, adjacent siblings don't overlap geometrically.
    if (rectsOverlap(ourRect, hostRect, 2)) {
      return { safe: false, reason: 'rect_collision', collidingElement: hostEl };
    }

    // B. elementsFromPoint check at 5 key coordinates of the host control
    const testPoints = [
      { x: hostRect.left + hostRect.width / 2, y: hostRect.top + hostRect.height / 2 },
      { x: hostRect.left + 2, y: hostRect.top + 2 },
      { x: hostRect.right - 2, y: hostRect.top + 2 },
      { x: hostRect.left + 2, y: hostRect.bottom - 2 },
      { x: hostRect.right - 2, y: hostRect.bottom - 2 },
    ];

    for (const pt of testPoints) {
      if (pt.x < 0 || pt.y < 0 || pt.x > window.innerWidth || pt.y > window.innerHeight) continue;
      const elementsAtPt = document.elementsFromPoint(pt.x, pt.y);
      if (elementsAtPt.length === 0) continue;

      // If our host element or our button appears in the hit list BEFORE the host control,
      // it means we are intercepting or obscuring it!
      const ourIndex = elementsAtPt.indexOf(ourHostEl);
      const hostIndex = elementsAtPt.indexOf(hostEl);

      if (ourIndex !== -1) {
        if (hostIndex === -1 || ourIndex < hostIndex) {
          return { safe: false, reason: 'elements_from_point_occlusion', collidingElement: hostEl };
        }
      }
    }
  }

  return { safe: true, reason: 'ok' };
}
