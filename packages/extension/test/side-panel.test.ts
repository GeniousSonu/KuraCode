import { afterEach, describe, expect, it, vi } from "vitest";
import { openSidePanel } from "../src/shared/side-panel";

function stubBrowser(openedAsToolbarPopup: boolean) {
  const page = { close: vi.fn() };
  const open = vi.fn(async () => {});
  vi.stubGlobal("window", page);
  vi.stubGlobal("chrome", {
    windows: { getCurrent: async () => ({ id: 7 }) },
    sidePanel: { open },
    extension: { getViews: () => (openedAsToolbarPopup ? [page] : []) },
  });
  return { page, open };
}

describe("openSidePanel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the panel in the current window and closes the toolbar popup", async () => {
    const { page, open } = stubBrowser(true);
    await openSidePanel();
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("leaves popup.html open when it is shown in a tab", async () => {
    const { page, open } = stubBrowser(false);
    await openSidePanel();
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
    expect(page.close).not.toHaveBeenCalled();
  });
});
