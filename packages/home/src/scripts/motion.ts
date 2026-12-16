/**
 * Smooth scrolling (Lenis) + scroll-triggered animation (GSAP ScrollTrigger).
 * Nothing here runs when the visitor prefers reduced motion. Markup always holds the final,
 * readable state; animations only play *from* a hidden start, so content never depends on JS.
 * GSAP (~50 KB gzipped) loads only on pages that have something to animate, and off the critical path.
 */
import Lenis from "lenis";
import type { gsap as Gsap } from "gsap";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";

export interface Motion {
  gsap: typeof Gsap;
  ScrollTrigger: typeof ScrollTriggerType;
  lenis: Lenis;
}

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const animates = Boolean(document.querySelector("[data-reveal], [data-stagger], [data-motion]"));
let ready: Promise<Motion | null> = Promise.resolve(null);

/** Runs `setup` once motion is ready, and never when the visitor prefers reduced motion. */
export function onMotion(setup: (m: Motion) => void): void {
  void ready.then((m) => m && setup(m));
}

/** In-page links: smooth scroll, keep the URL hash, and move focus for keyboard and screen-reader users. */
function smoothAnchors(lenis: Lenis) {
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const url = new URL(link.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!target) return;
    e.preventDefault();
    history.pushState(null, "", url.hash);
    lenis.scrollTo(target, { offset: -72, duration: 1.1 });
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

function reveals({ gsap }: Motion) {
  // Opacity only (never visibility): content must stay focusable before it is revealed.
  const pending = new Map<Element, gsap.core.Tween>();
  const reveal = (el: Element, vars: gsap.TweenVars, targets: gsap.TweenTarget = el) => {
    const tween = gsap.from(targets, {
      ...vars,
      scrollTrigger: { trigger: el, start: "top 90%", once: true },
      onComplete: () => { pending.delete(el); },
    });
    pending.set(el, tween);
  };
  for (const el of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
    reveal(el, { opacity: 0, y: 26, duration: 0.9, ease: "power3.out", delay: Number(el.dataset.revealDelay ?? 0) });
  }
  for (const group of document.querySelectorAll<HTMLElement>("[data-stagger]")) {
    reveal(group, { opacity: 0, y: 22, duration: 0.75, ease: "power3.out", stagger: 0.07 }, group.children);
  }
  // Keyboard users can tab into a section before it scrolls into view: show it at once.
  document.addEventListener("focusin", (e) => {
    for (const [el, tween] of pending) if (el.contains(e.target as Node)) { tween.progress(1); pending.delete(el); }
  });
}

if (!reduced) {
  if (animates) {
    ready = Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ lerp: 0.11, smoothWheel: true, autoRaf: false });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
      smoothAnchors(lenis);
      const motion = { gsap, ScrollTrigger, lenis };
      reveals(motion);
      return motion;
    });
  } else {
    smoothAnchors(new Lenis({ lerp: 0.11, smoothWheel: true, autoRaf: true }));
  }
}
