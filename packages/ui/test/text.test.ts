import { describe, expect, it } from "vitest";
import { linkToCode } from "../src/text.ts";

describe("the way back to a page", () => {
  it("points at the first telling line of the code, next to an anchor that was there", () => {
    expect(linkToCode("https://a.dev/x", "{\n  const top-left = [1, 2];\n}")).toBe("https://a.dev/x#:~:text=const%20top%2Dleft%20%3D%20%5B1%2C%202%5D%3B");
    expect(linkToCode("https://a.dev/x#usage", "npm run build")).toBe("https://a.dev/x#usage:~:text=npm%20run%20build");
  });
  it("leaves the address alone when nothing in the code would be found, or it already points somewhere", () => {
    expect(linkToCode("https://a.dev/x", "a\nb")).toBe("https://a.dev/x");
    expect(linkToCode("https://a.dev/x", "y".repeat(121))).toBe("https://a.dev/x");
    expect(linkToCode("https://a.dev/x#:~:text=here", "npm run build")).toBe("https://a.dev/x#:~:text=here");
  });
});
