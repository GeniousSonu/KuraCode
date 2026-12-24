import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  DEFAULT_INLINE_SETTINGS,
  KNOWN_HOST_RULES,
  getInlineSettings,
  isInlineEnabledForHost,
  saveInlineSettings,
  toggleHostDisabled,
  SETTINGS_KEY_INLINE,
  type InlineSettings,
} from "../src/shared/inline-settings";

describe("Inline Settings & Known Host Rules", () => {
  let mockStorage: Record<string, unknown> = {};

  beforeEach(() => {
    mockStorage = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: mockStorage[key] })),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(mockStorage, items);
          }),
        },
      },
    };
  });

  describe("Defaults and Settings Retrieval", () => {
    it("returns DEFAULT_INLINE_SETTINGS when no storage data exists", async () => {
      const settings = await getInlineSettings();
      expect(settings).toEqual(DEFAULT_INLINE_SETTINGS);
      expect(settings.mode).toBe("hover");
      expect(settings.disabledHosts).toEqual([]);
    });

    it("persists and reads back modified settings", async () => {
      await saveInlineSettings({ mode: "always", disabledHosts: ["example.com"] });
      const settings = await getInlineSettings();
      expect(settings.mode).toBe("always");
      expect(settings.disabledHosts).toEqual(["example.com"]);
    });

    it("sanitizes invalid modes back to 'hover'", async () => {
      mockStorage[SETTINGS_KEY_INLINE] = { mode: "invalid_mode", disabledHosts: "not-an-array" };
      const settings = await getInlineSettings();
      expect(settings.mode).toBe("hover");
      expect(settings.disabledHosts).toEqual([]);
    });
  });

  describe("isInlineEnabledForHost", () => {
    it("returns false if mode is 'off'", () => {
      const settings: InlineSettings = { mode: "off", disabledHosts: [], omitSourcePage: false };
      expect(isInlineEnabledForHost(settings, "claude.ai")).toBe(false);
      expect(isInlineEnabledForHost(settings, "github.com")).toBe(false);
    });

    it("returns true for unlisted hosts when mode is 'hover' or 'always'", () => {
      const settings: InlineSettings = { mode: "hover", disabledHosts: ["blocked.com"], omitSourcePage: false };
      expect(isInlineEnabledForHost(settings, "claude.ai")).toBe(true);
      expect(isInlineEnabledForHost(settings, "github.com")).toBe(true);
    });

    it("returns false for disabled hosts and subdomains", () => {
      const settings: InlineSettings = { mode: "hover", disabledHosts: ["claude.ai"], omitSourcePage: false };
      expect(isInlineEnabledForHost(settings, "claude.ai")).toBe(false);
      expect(isInlineEnabledForHost(settings, "app.claude.ai")).toBe(false);
      expect(isInlineEnabledForHost(settings, "CLAUDE.AI")).toBe(false);
      expect(isInlineEnabledForHost(settings, "other.com")).toBe(true);
    });
  });

  describe("toggleHostDisabled", () => {
    it("disables an enabled host", async () => {
      const isNowDisabled = await toggleHostDisabled("claude.ai");
      expect(isNowDisabled).toBe(true);
      const settings = await getInlineSettings();
      expect(settings.disabledHosts).toContain("claude.ai");
    });

    it("re-enables a disabled host on second toggle", async () => {
      await toggleHostDisabled("claude.ai");
      const isNowDisabled = await toggleHostDisabled("claude.ai");
      expect(isNowDisabled).toBe(false);
      const settings = await getInlineSettings();
      expect(settings.disabledHosts).not.toContain("claude.ai");
    });
  });

  describe("Known Host Rules Registry", () => {
    it("includes required known hosts", () => {
      const hosts = Object.keys(KNOWN_HOST_RULES);
      expect(hosts).toContain("claude.ai");
      expect(hosts).toContain("chatgpt.com");
      expect(hosts).toContain("github.com");
      expect(hosts).toContain("stackoverflow.com");
      expect(hosts).toContain("developer.mozilla.org");
    });

    it("strictly forbids top-right placement on claude.ai and chatgpt.com", () => {
      expect(KNOWN_HOST_RULES["claude.ai"].forbiddenSlots).toContain("top-right");
      expect(KNOWN_HOST_RULES["chatgpt.com"].forbiddenSlots).toContain("top-right");
    });

    it("prefers toolbar on claude.ai and bottom-right on stackoverflow.com", () => {
      expect(KNOWN_HOST_RULES["claude.ai"].preferredSlot).toBe("toolbar");
      expect(KNOWN_HOST_RULES["stackoverflow.com"].preferredSlot).toBe("bottom-right");
    });
  });
});
