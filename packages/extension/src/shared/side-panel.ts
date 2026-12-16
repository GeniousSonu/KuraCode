/**
 * Opens the KuraCode library in the browser side panel (Chrome/Edge, needs the sidePanel permission).
 * Call it from a click handler: chrome.sidePanel.open() only works during a user gesture.
 */
export async function openSidePanel(): Promise<void> {
  const win = await chrome.windows.getCurrent();
  await chrome.sidePanel.open({ windowId: win.id! });
  // Close the toolbar popup so the side panel takes over; leave popup.html alone when it is open in a tab.
  if (chrome.extension.getViews({ type: "popup" }).includes(window)) window.close();
}
