import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, buildSeo, faqJsonLd, softwareJsonLd } from "../../src/lib/seo.ts";

const desc = "Capture code from any web page with its source, cleaned and searchable, in a local-first library.";

describe("buildSeo", () => {
  it("makes absolute canonical URLs on the production host", () => {
    expect(buildSeo({ title: "Download", description: desc, path: "/download" }).canonical).toBe(
      "https://kuracode.wefik.world/download",
    );
    expect(buildSeo({ title: "Home", description: desc, path: "/" }).canonical).toBe("https://kuracode.wefik.world/");
  });

  it("suffixes the brand unless the title already names it", () => {
    expect(buildSeo({ title: "Download", description: desc, path: "/download" }).title).toBe("Download · KuraCode");
    expect(buildSeo({ title: "KuraCode: save code from any page", description: desc, path: "/" }).title).toBe(
      "KuraCode: save code from any page",
    );
  });

  it("refuses descriptions search engines would truncate or ignore", () => {
    expect(() => buildSeo({ title: "X", description: "Too short.", path: "/x" })).toThrow(/description/);
    expect(() => buildSeo({ title: "X", description: "a".repeat(161), path: "/x" })).toThrow(/description/);
  });

  it("refuses titles longer than 60 characters", () => {
    expect(() => buildSeo({ title: "t".repeat(55), description: desc, path: "/x" })).toThrow(/title/);
  });

  it("points social cards at an absolute image", () => {
    expect(buildSeo({ title: "Download", description: desc, path: "/download" }).image).toMatch(
      /^https:\/\/kuracode\.wefik\.world\/.+\.png$/,
    );
  });
});

describe("structured data", () => {
  it("describes a free developer application published by Wefik", () => {
    const ld = softwareJsonLd();
    expect(ld["@type"]).toBe("SoftwareApplication");
    expect(ld.applicationCategory).toBe("DeveloperApplication");
    expect(ld.offers).toMatchObject({ "@type": "Offer", price: "0" });
    expect(ld.publisher).toMatchObject({ "@type": "Organization", name: "Wefik", url: "https://wefik.in" });
  });

  it("turns question/answer pairs into an FAQPage", () => {
    const ld = faqJsonLd([{ q: "Is it free?", a: "Yes." }]);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity[0]).toMatchObject({
      "@type": "Question",
      name: "Is it free?",
      acceptedAnswer: { "@type": "Answer", text: "Yes." },
    });
  });

  it("builds breadcrumbs from home to the page", () => {
    const ld = breadcrumbJsonLd([{ name: "Download", path: "/download" }]);
    expect(ld.itemListElement.map((i: { item: string }) => i.item)).toEqual([
      "https://kuracode.wefik.world/",
      "https://kuracode.wefik.world/download",
    ]);
  });
});
