# Root Cause Analysis: Inline Save Button Collision with Host Controls

**Document Version:** 1.0.0  
**Date:** 2026-11-14  
**Task:** TASK FIX-HOSTUI-001  
**Product:** KuraCode  

---

## 1. Executive Summary

When KuraCode is enabled, the inline "Save" button injected on code blocks collides with and blocks the native "Copy" button on Claude (`claude.ai`), ChatGPT, documentation frameworks (Docusaurus/VitePress), and other host sites. Host controls become unclickable or difficult to click because KuraCode's injected element intercepts pointer events at the top-right of the code block.

---

## 2. Evidence & Reproduction

### 2.1 Playwright Interception Trace
When testing native button clicks on a fixture modeling Claude's code block patterns (`packages/test-fixtures/fixtures/claude.html`), Playwright's automated click failed with the following call log:

```text
Call log:
  - waiting for locator('#copy-btn-3')
    - locator resolved to <button type="button" id="copy-btn-3" aria-label="Copy code" class="claude-copy-btn">…</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <div></div> from <pre id="pre-3" data-kuracode-ui="true">…</pre> subtree intercepts pointer events
```

### 2.2 `document.elementsFromPoint` Trace
At the center coordinate `(x: 970, y: 546.5)` of the native copy button (`#copy-btn-2`), `document.elementsFromPoint` returned:

1. `DIV` (KuraCode Shadow DOM host container)
2. `SPAN` (KuraCode button label / icon)
3. `BUTTON#copy-btn-2` (Claude native copy button — occluded)
4. `DIV.actions` (Claude toolbar actions container)
5. `DIV#toolbar-2` (Claude embedded header)
6. `PRE#pre-2` (Code container)

KuraCode's injected element sat strictly in front of the native copy button in the browser's hit-test stack.

---

## 3. Confirmed Root Causes

### Root Cause 1: Hardcoded Absolute Top-Right Coordinates and Maximum Z-Index
In `packages/extension/src/content/capture.ts`:
```css
button {
  position: absolute; top: 8px; right: 8px; z-index: 2147483647;
  ...
}
```
And:
```typescript
host.style.position = "absolute";
host.style.top = "0";
host.style.right = "0";
host.style.zIndex = "2147483647";
```
Modern web applications and AI chat interfaces (Claude, ChatGPT, Perplexity, GitHub, MDN) standardize on placing their native "Copy" button in the upper-right corner of the code block or its header bar. Placing KuraCode's button at `top: 8px; right: 8px` with maximum 32-bit signed integer z-index (`2147483647`) guaranteed direct geometric and stacking collision.

### Root Cause 2: Pointer Events Occlusion
Although the host wrapper `host.style.pointerEvents = "none"` was set, the inner `<button>` inside the shadow root set `pointerEvents = "auto"`. When hovered or active, its bounding rectangle covered the native button, capturing all pointer and click events intended for the host.

### Root Cause 3: Direct Mutation of Host DOM Styling
`capture.ts` explicitly mutated host element inline styles:
```typescript
if (getComputedStyle(pre).position === "static")
  pre.style.position = "relative";
```
Directly mutating host elements violates the principle of non-destructive content scripts. It can trigger layout shifts, interfere with host framework change detection (React, Vue, Svelte), and alter stacking contexts.

### Root Cause 4: Zero Structural Toolbar Awareness or Collision Guards
The injector treated every `<pre>` identically without inspecting whether an adjacent or embedded toolbar already existed. It did not query for host interactive elements (`button`, `a`, `[role=button]`), did not compute bounding boxes, and did not test `document.elementsFromPoint` before rendering.

### Root Cause 5: Inadequate Lifecycle and Memory Management During Streaming
During streaming responses on Claude or ChatGPT, message content is continuously re-rendered. The original `attachInlineButton` code attached `mouseenter` and `mouseleave` event listeners with timer handles that were never cleaned up when nodes were replaced by React, leading to detached node retention and erratic button states.

### Root Cause 6: Missing User Controls and Per-Site Toggle
There was no user-configurable option to disable the inline button globally (e.g. "Hover only", "Always", or "Off") or to toggle it off for specific domains (such as `claude.ai`).

---

## 4. Failing Regression Test
The failure has been captured in `packages/extension/e2e/hostui-collision.spec.ts`, which demonstrates that:
1. Native button clicks are intercepted by the KuraCode host subtree.
2. `document.elementsFromPoint` at native control center points returns the injected element.
3. Screenshots and JSON traces are preserved in `docs/agent/evidence/hostui/`.
