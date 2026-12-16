/** Homepage FAQ. Each answer is checked against the extension's code, PRIVACY.md and the manifest. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is KuraCode free?",
    a: "Yes. KuraCode is free to use for personal and commercial work. There is no paid plan.",
  },
  {
    q: "Do I need an account?",
    a: "No. Capture, search, groups, trash and export all work without an account. Signing in with Google or GitHub only adds sync between your browsers.",
  },
  {
    q: "Where are my snippets stored?",
    a: "In your browser's extension storage, on your device. If you sign in, KuraCode also syncs them to its cloud so your other browsers get them. Snippets that look like credentials stay on the device and are never synced.",
  },
  {
    q: "Does KuraCode read my clipboard?",
    a: "No, not in the background. It saves only when you press Save, use the shortcut, or pick it from the right-click menu. It reads the clipboard only when you click \"Paste from clipboard\" in the popup, and writes to it when you click Copy.",
  },
  {
    q: "Which browsers does it support?",
    a: "Chrome 114 or newer, Microsoft Edge 114 or newer, and Firefox 115 or newer.",
  },
  {
    q: "Is it in the Chrome Web Store?",
    a: "Not yet. The store listings are not published. You can install the same release from the download page, with step-by-step instructions for each browser.",
  },
  {
    q: "What happens if I save an API key by accident?",
    a: "KuraCode checks each snippet for patterns that look like keys and tokens. A snippet that matches is marked local-only: it stays on this device and is never sent to the cloud. The check is pattern-based, so treat it as a safety net, not a guarantee.",
  },
  {
    q: "Will the Save button get in the way on sites I use?",
    a: "It sits beside a page's own copy button or in a corner of the code block, and it is not added where it would cover a page's controls. You can set it to show on hover, always, or never, and switch it off for a single site.",
  },
  {
    q: "Can I export my snippets?",
    a: "Yes. Export any workspace to JSON or Markdown at any time.",
  },
  {
    q: "Who makes KuraCode?",
    a: "Wefik, a web design and development studio in Kolkata, India.",
  },
];
