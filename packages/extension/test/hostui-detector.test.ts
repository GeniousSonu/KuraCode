import { describe, expect, it, beforeAll } from "vitest";
import {
  rectsOverlap,
} from "../src/content/collision-guard";
import {
  isCopyLikeButton,
  isInteractiveElement,
} from "../src/content/toolbar-detector";

class MockElement {
  tagName: string;
  id: string = "";
  className: string = "";
  title: string = "";
  textContent: string = "";
  attributes: Record<string, string> = {};

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }
}

beforeAll(() => {
  if (typeof (globalThis as any).HTMLElement === "undefined") {
    (globalThis as any).HTMLElement = MockElement;
  }
  if (typeof (globalThis as any).document === "undefined") {
    (globalThis as any).document = {
      createElement: (tag: string) => new MockElement(tag),
    };
  }
});

describe("Collision Guard & Structural Detection Math", () => {
  describe("rectsOverlap", () => {
    it("detects direct intersection", () => {
      const r1 = { left: 10, top: 10, right: 50, bottom: 50, width: 40, height: 40 } as DOMRect;
      const r2 = { left: 30, top: 30, right: 70, bottom: 70, width: 40, height: 40 } as DOMRect;
      expect(rectsOverlap(r1, r2, 0)).toBe(true);
    });

    it("detects safety margin violation when rects are adjacent but within margin", () => {
      // r1 ends at right=50, r2 starts at left=54. Distance is 4px.
      // With margin=8px, they violate the safety boundary!
      const r1 = { left: 10, top: 10, right: 50, bottom: 50, width: 40, height: 40 } as DOMRect;
      const r2 = { left: 54, top: 10, right: 90, bottom: 50, width: 36, height: 40 } as DOMRect;

      expect(rectsOverlap(r1, r2, 0)).toBe(false); // geometrically no overlap
      expect(rectsOverlap(r1, r2, 8)).toBe(true);  // collision guard flags margin overlap!
    });

    it("returns false when rects are well separated", () => {
      const r1 = { left: 10, top: 10, right: 50, bottom: 50, width: 40, height: 40 } as DOMRect;
      const r2 = { left: 80, top: 80, right: 120, bottom: 120, width: 40, height: 40 } as DOMRect;
      expect(rectsOverlap(r1, r2, 8)).toBe(false);
    });

    it("distinguishes top-right from bottom-right slots", () => {
      // Native control at top-right: (left: 400, top: 10, right: 480, bottom: 40)
      const nativeTopRight = { left: 400, top: 10, right: 480, bottom: 40, width: 80, height: 30 } as DOMRect;
      // Injected button at bottom-right: (left: 400, top: 260, right: 480, bottom: 290)
      const ourBottomRight = { left: 400, top: 260, right: 480, bottom: 290, width: 80, height: 30 } as DOMRect;

      expect(rectsOverlap(ourBottomRight, nativeTopRight, 8)).toBe(false);
    });
  });

  describe("isCopyLikeButton", () => {
    it("recognizes standard aria-labels", () => {
      const el1 = document.createElement("button");
      el1.setAttribute("aria-label", "Copy code to clipboard");
      expect(isCopyLikeButton(el1)).toBe(true);

      const el2 = document.createElement("button");
      el2.setAttribute("aria-label", "Copy");
      expect(isCopyLikeButton(el2)).toBe(true);
    });

    it("recognizes title attributes", () => {
      const el = document.createElement("button");
      el.title = "Copy raw snippet";
      expect(isCopyLikeButton(el)).toBe(true);
    });

    it("recognizes button text content", () => {
      const el = document.createElement("button");
      el.textContent = "Copy";
      expect(isCopyLikeButton(el)).toBe(true);
    });

    it("recognizes copy classes and ids", () => {
      const el = document.createElement("div");
      el.setAttribute("role", "button");
      el.className = "btn-copy-code";
      expect(isCopyLikeButton(el)).toBe(true);
    });

    it("returns false for non-copy buttons", () => {
      const el = document.createElement("button");
      el.textContent = "Run snippet";
      expect(isCopyLikeButton(el)).toBe(false);
    });
  });

  describe("isInteractiveElement", () => {
    it("returns true for button, link, input, select", () => {
      expect(isInteractiveElement(document.createElement("button"))).toBe(true);
      expect(isInteractiveElement(document.createElement("a"))).toBe(true);
      expect(isInteractiveElement(document.createElement("input"))).toBe(true);
    });

    it("returns true for role=button and tabindex", () => {
      const divRole = document.createElement("div");
      divRole.setAttribute("role", "button");
      expect(isInteractiveElement(divRole)).toBe(true);

      const divTab = document.createElement("div");
      divTab.setAttribute("tabindex", "0");
      expect(isInteractiveElement(divTab)).toBe(true);
    });

    it("returns false for plain elements or negative tabindex", () => {
      expect(isInteractiveElement(document.createElement("div"))).toBe(false);
      const divNeg = document.createElement("div");
      divNeg.setAttribute("tabindex", "-1");
      expect(isInteractiveElement(divNeg)).toBe(false);
    });
  });
});
