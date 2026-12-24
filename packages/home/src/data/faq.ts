/** Homepage FAQ. Each answer is checked against the extension's code, PRIVACY.md and the manifest. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is KuraCode free?",
    a: "Yes. Everything that works on your device is free, unlimited and needs no account: saving, search, tags, workspaces, export, and links that carry the code in them. Pro adds live sync across devices, cloud backup, short links, and team workspaces. Pro is free for everyone during early access.",
  },
  {
    q: "Do I need an account?",
    a: "No. All local features work without an account. Sign in with Google or GitHub only when you want your snippets on more than one device or browser.",
  },
  {
    q: "Where are my snippets stored?",
    a: "In your browser's local storage, on your device. When you sign in, KuraCode also syncs them to its cloud so your other browsers stay in step. Snippets that look like credentials stay on the device and are never synced.",
  },
  {
    q: "What happens to my snippets if I stop using Pro?",
    a: "Nothing is deleted. Local snippets are never touched. Cloud snippets stay accessible: you can pull and export them. New uploads stop until you are on Pro again.",
  },
  {
    q: "Can my team use KuraCode?",
    a: "Yes. Create a team workspace and invite people by role. Team workspaces and live updates are part of Pro.",
  },
  {
    q: "What happens if I save an API key by accident?",
    a: "KuraCode checks each snippet for patterns that look like keys and tokens. A match marks it local-only: it stays on this device and is never synced. Treat it as a safety net, not a guarantee.",
  },
  {
    q: "Which browsers does it support?",
    a: "Chrome 114 or newer, Edge 114 or newer, and Firefox 115 or newer.",
  },
  {
    q: "Who makes KuraCode?",
    a: "Wefik, a web design and development studio in Kolkata, India.",
  },
];
