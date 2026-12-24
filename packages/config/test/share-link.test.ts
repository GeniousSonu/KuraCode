import { describe, expect, it } from "vitest";
import { LinkTooLongError, decodeShare, encodeShare, safeHttpUrl, toSharedSnippet } from "../src/share-link.ts";

const snippet = { title: "Debounce ⏱", code: "export const x = `é\\n${1}`;\n\t// 日本\n", language: "typescript", sourceUrl: "https://developer.mozilla.org/x?a=1#b" };

describe("links that carry the snippet", () => {
  it("round-trips byte for byte and is safe to paste anywhere", async () => {
    const link = await encodeShare(snippet);
    expect(link).toMatch(/^1[A-Za-z0-9_-]+$/);
    expect(await decodeShare(`#${link}`)).toEqual(snippet);
  });

  it("refuses snippets that would make a broken link", async () => {
    const random = Array.from({ length: 30_000 }, () => String.fromCharCode(33 + Math.floor(Math.random() * 90))).join("");
    await expect(encodeShare({ ...snippet, code: random })).rejects.toBeInstanceOf(LinkTooLongError);
  });

  it("returns null for damaged, foreign or hostile links instead of throwing", async () => {
    const link = await encodeShare(snippet);
    for (const bad of ["", "#", "1", "2abc", "1!!!!", link.slice(0, -6), `1${"A".repeat(50_000)}`]) expect(await decodeShare(bad)).toBeNull();
    // A few hundred bytes that inflate to many megabytes must be cut off.
    const bomb = await encodeShare({ ...snippet, code: "a".repeat(3_000_000) });
    expect(bomb.length).toBeLessThan(8_000);
    expect(await decodeShare(bomb)).toBeNull();
  });

  it("drops source links that aren't web pages", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBe("");
    expect(safeHttpUrl("data:text/html,x")).toBe("");
    expect(toSharedSnippet({ code: "x", sourceUrl: "javascript:alert(1)" })?.sourceUrl).toBe("");
    expect(toSharedSnippet({ code: "   " })).toBeNull();
  });
});
