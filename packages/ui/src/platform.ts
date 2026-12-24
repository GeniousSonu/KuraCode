import type { LibraryHost } from "./types.ts";

/** What any browser page can do. The extension replaces the parts its pages do differently. */
export const browserPlatform: Pick<LibraryHost, "copyText" | "copyImage" | "readClipboard" | "openUrl" | "downloadFile"> = {
  copyText: async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      // Refused, or no focus. The old way still works from a click in most browsers.
      const field = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
      field.style.cssText = "position:fixed;opacity:0";
      (document.querySelector("dialog[open]") ?? document.body).append(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      if (!copied) throw err;
    }
  },
  copyImage: async (png) => {
    if (!globalThis.ClipboardItem) throw new Error("This browser can't copy pictures. Download it instead."); // Firefox before 127
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  },
  readClipboard: () => navigator.clipboard.readText(),
  openUrl: (url) => void window.open(url, "_blank", "noopener,noreferrer"),
  downloadFile: (name, content, type) => {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: `${type};charset=utf-8` }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
