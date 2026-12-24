/** Opens the library beside the page. Browsers only allow this during a click. */
export async function openSidePanel(): Promise<void> {
  // Firefox calls it the sidebar.
  const sidebar = (globalThis as { browser?: { sidebarAction?: { open(): Promise<void> } } }).browser?.sidebarAction;
  if (sidebar) await sidebar.open();
  else await chrome.sidePanel.open({ windowId: (await chrome.windows.getCurrent()).id! });
  // The popup has done its job. popup.html opened in a tab stays.
  if (chrome.extension.getViews({ type: "popup" }).includes(window)) window.close();
}

/** The same library with the whole window to itself. */
export const LIBRARY_PAGE = "sidepanel.html";
