import { createRoot } from "react-dom/client";
import { LibraryApp } from "../src/index.ts";
import type { LibraryHost, Prefs } from "../src/types.ts";
import "../src/styles.css";
import { createMemoryHost } from "./memory-host.tsx";

// ?surface=web|popup|sidepanel&theme=dark|light|system&state=live|signedout|offline|paused|error|trial|empty|loading|full|viewer|many
const q = new URLSearchParams(location.search);
const host = createMemoryHost({
  surface: (q.get("surface") ?? "web") as LibraryHost["surface"],
  theme: (q.get("theme") ?? "dark") as Prefs["theme"],
  state: q.get("state") ?? "live",
});
(window as any).__host = host;
createRoot(document.getElementById("root")!).render(<LibraryApp host={host} />);
