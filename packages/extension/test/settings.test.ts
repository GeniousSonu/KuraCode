import { beforeEach, describe, expect, it, vi } from "vitest";
import { SETTINGS_KEY, applyCaptureSettings, getSettings, saveSettings } from "../src/shared/settings";
import type { SnippetContext } from "../src/shared/types";

const context: SnippetContext = {
  sourceUrl: "https://example.com/docs?token=abc",
  pageTitle: "Private doc",
  domain: "example.com",
  capturedAt: 1,
};

describe("Options settings", () => {
  let store: Record<string, unknown>;

  beforeEach(() => {
    store = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(store, items)),
        },
      },
    };
  });

  it("keeps page URL and title by default", async () => {
    expect(applyCaptureSettings(context, await getSettings())).toEqual(context);
  });

  it("omitSourcePage blanks URL and title but keeps the site", async () => {
    await saveSettings({ omitSourcePage: true });
    const saved = applyCaptureSettings(context, await getSettings());
    expect(saved.sourceUrl).toBe("");
    expect(saved.pageTitle).toBe("");
    expect(saved.domain).toBe("example.com");
  });

  it("a stored legacy stripUrls: true does not turn on omitSourcePage", async () => {
    store[SETTINGS_KEY] = { wrapLines: true, tabSize: 2, lineNumbers: false, secretScan: true, stripUrls: true };
    expect((await getSettings()).omitSourcePage).toBe(false);
  });
});
