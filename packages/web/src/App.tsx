import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { normalizeInvite } from "./pages/invite";

const Library = lazy(() => import("./pages/Library"));
const Shared = lazy(() => import("./pages/Shared"));
const Device = lazy(() => import("./pages/Device"));
const Callback = lazy(() => import("./pages/Callback"));
const Moved = lazy(() => import("./pages/Moved"));
const Offline = lazy(() => import("./pages/Offline"));

const clean = (path: string): string => path.replace(/\/+$/, "") || "/";

/** The addresses in packages/home/vercel.json that lead here. Everything else on this site is a page of packages/home. */
function route(path: string, navigate: (to: string, replace?: boolean) => void): [title: string | null, view: React.ReactNode] {
  const [, first, second, ...rest] = path.split("/");
  if (path === "/app") return [null, <Library />];
  if (first === "s" && !rest.length) return ["Shared snippet", <Shared id={second} onNavigate={navigate} />];
  if (first === "join" && second && !rest.length) return ["Join a workspace", <Library action={{ kind: "join", code: normalizeInvite(second) }} />];
  if (path === "/device") return ["Connect the extension", <Device />];
  if (path === "/auth/callback") return ["Signing in", <Callback onNavigate={navigate} />];
  if (path === "/moved") return ["Bring your library along", <Moved />];
  // The service worker answers with the app when there is no network for a page of the site.
  return ["You're offline", <Offline />];
}

export function App() {
  const [path, setPath] = useState(() => clean(location.pathname));
  useEffect(() => {
    const onPop = () => setPath(clean(location.pathname));
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const navigate = useCallback((to: string, replace = false) => {
    history[replace ? "replaceState" : "pushState"]({}, "", to);
    setPath(clean(location.pathname));
    scrollTo(0, 0);
  }, []);
  const [title, view] = route(path, navigate);
  useEffect(() => {
    document.title = title ? `${title} · KuraCode` : "KuraCode";
  }, [title]);
  return <Suspense fallback={null}>{view}</Suspense>;
}
