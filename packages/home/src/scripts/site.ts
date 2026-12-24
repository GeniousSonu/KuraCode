/** On every page: the phone menu, smooth scrolling, and the contents list of long documents. */
import Lenis from "lenis";

const menu = document.getElementById("menu");
menu?.addEventListener("click", (e) => (e.target as Element).closest("a") && menu.hidePopover());

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Null when the visitor asked for less motion. The home page ties its own movement to this one. */
export const lenis = still ? null : new Lenis({ lerp: 0.11, autoRaf: !document.querySelector("[data-home]"), prevent: (n) => Boolean(n.closest?.(".toc")) });

/** Links inside a page: a smooth way there, the address in the bar, and focus where the reader is now. */
if (lenis) {
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!target) return;
    e.preventDefault();
    history.pushState(null, "", url.hash);
    lenis.scrollTo(target, { offset: target.classList.contains("band") ? 0 : -104, duration: 1.1 });
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

const entries = [...document.querySelectorAll<HTMLAnchorElement>(".toc a")];
if (entries.length) {
  const seen = new IntersectionObserver((found) => {
    for (const f of found) if (f.isIntersecting) for (const a of entries) a.classList.toggle("here", a.hash === `#${f.target.id}`);
  }, { rootMargin: "-15% 0px -75%" });
  for (const a of entries) {
    const heading = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (heading) seen.observe(heading);
  }
}
