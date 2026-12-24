/**
 * The home page: things to try, and movement tied to scrolling. The markup holds the finished state of
 * everything, so without JavaScript or with reduced motion nothing is missing.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { hasFilter, mark, matches, parseQuery, previewLine, toggleFilter } from "@kuracode/ui/search";
import type { Snippet } from "@kuracode/ui/types";
import type { Entry } from "../data/library.ts";
import { lenis } from "./site.ts";

const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;
const $$ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) => [...root.querySelectorAll<T>(selector)];
const words = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---- Copy buttons ----------------------------------------------------------------------------------

for (const button of $$<HTMLButtonElement>("[data-copy]")) {
  button.addEventListener("click", async () => {
    const said = await navigator.clipboard.writeText(button.dataset.copy!).then(() => "Copied", () => "Blocked by your browser");
    button.textContent = said;
    setTimeout(() => (button.textContent = "Copy"), 1600);
  });
}

// ---- Save it in one click --------------------------------------------------------------------------

{
  const demo = $("[data-save-demo]");
  const list = $("[data-lib]", demo);
  const none = $("[data-none]", demo);
  const count = $("[data-count]", demo);
  const entries = $$("[data-entry]", demo);
  const draw = () => {
    const n = entries.filter((e) => !e.hidden).length;
    none.hidden = n > 0;
    list.hidden = n === 0;
    count.textContent = n ? words(n, "snippet") : "Empty";
    ScrollTrigger.refresh();
  };
  entries.forEach((e) => (e.hidden = true));
  $$("[data-page]", demo).forEach((page, i) => {
    const button = $("[data-save]", page);
    button.hidden = false;
    button.addEventListener("click", () => {
      const entry = entries[i];
      if (!entry.hidden) {
        $("[data-say]", demo).textContent = "Already in your library.";
        return;
      }
      page.classList.add("is-saved");
      page.classList.toggle("is-secret", Boolean(entry.querySelector(".keep")));
      $("span", button).textContent = "Saved";
      $("[data-before]", page).hidden = true;
      $("[data-after]", page).hidden = false;
      $("[data-say]", demo).textContent = $("[data-after]", page).textContent;
      entry.hidden = false;
      list.prepend(entry);
      draw();
      if (lenis) gsap.from(entry, { height: 0, paddingBlock: 0, opacity: 0, duration: 0.55, ease: "power3.out", overflow: "hidden", clearProps: "all", onComplete: () => ScrollTrigger.refresh() });
    });
  });
  draw();
}

// ---- Find it by any word: the product's own search --------------------------------------------------

{
  const demo = $("[data-search-demo]");
  const input = $<HTMLInputElement>("[data-input]", demo);
  const chips = $$<HTMLButtonElement>("[data-lang]", demo);
  const samples = JSON.parse($("#library-samples").textContent!) as Entry[];
  const rows = $$("[data-i]", demo).map((el, i) => {
    const s = samples[i];
    const snippet = { ...s, note: "", domain: s.site, pageTitle: "", heading: "", sourceUrl: `https://${s.site}` } as unknown as Snippet;
    return { el, snippet, name: $("[data-name]", el), hit: $("[data-hit]", el) };
  });
  const write = (into: HTMLElement, text: string, found: string[]) => into.replaceChildren(...mark(text, found).map((p) => (p.hit ? Object.assign(document.createElement("mark"), { textContent: p.text }) : p.text)));
  const draw = (say: boolean) => {
    const query = parseQuery(input.value);
    let shown = 0;
    for (const { el, snippet, name, hit } of rows) {
      const fits = matches(snippet, query);
      el.hidden = !fits;
      shown += Number(fits);
      write(name, snippet.title, query.words);
      const inCode = query.words.some((w) => snippet.code.toLowerCase().includes(w));
      write(hit, inCode ? previewLine(snippet, query.words) : "", query.words);
    }
    for (const chip of chips) chip.setAttribute("aria-pressed", String(hasFilter(input.value, "lang", chip.dataset.lang!)));
    $("[data-empty]", demo).hidden = shown > 0;
    if (say) $("[data-say]", demo).textContent = `${words(shown, "sample")} found.`;
    ScrollTrigger.refresh();
  };
  $("[data-tools]", demo).hidden = false;
  input.addEventListener("input", () => draw(true));
  for (const chip of chips) {
    chip.addEventListener("click", () => {
      const id = chip.dataset.lang!;
      // One language at a time: a snippet never has two.
      const others = chips.filter((c) => c !== chip && hasFilter(input.value, "lang", c.dataset.lang!)).reduce((text, c) => toggleFilter(text, "lang", c.dataset.lang!), input.value);
      input.value = toggleFilter(others, "lang", id);
      draw(true);
    });
  }
  $("[data-clear]", demo).addEventListener("click", () => {
    input.value = "";
    draw(true);
    input.focus();
  });
  for (const d of $$("details", demo)) d.addEventListener("toggle", () => ScrollTrigger.refresh());
}

// ---- Live on every device ----------------------------------------------------------------------------

{
  const demo = $("[data-live-demo]");
  const net = $("[data-net]", demo);
  const wait = $("[data-wait]", demo);
  const pulse = $("[data-pulse]", demo);
  const sides = $$("[data-side]", demo).map((el) => ({ el, title: $<HTMLInputElement>("[data-title]", el), pin: $("[data-pin]", el), at: 0, changes: 0 }));
  const [laptop, home] = sides;
  let online = true;
  let clock = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const pin = (side: (typeof sides)[number], on: boolean) => {
    side.pin.setAttribute("aria-pressed", String(on));
    $("span", side.pin).textContent = on ? "Pinned" : "Pin";
  };
  const draw = () => {
    laptop.el.classList.toggle("is-off", !online);
    $(".pair", demo).classList.toggle("cut", !online);
    $("[data-state] span", laptop.el).textContent = online ? "Live" : laptop.changes ? "Offline, saved here" : "Offline";
    wait.textContent = online ? "" : laptop.changes ? "The change waits on the laptop and goes out when you’re back." : "Change something on the laptop. It’s saved there all the same.";
  };
  /** The newer edit goes to the other side, as in the real thing. */
  const sync = () => {
    if (!online || laptop.at === home.at) return;
    const [from, to] = laptop.at > home.at ? [laptop, home] : [home, laptop];
    const land = () => {
      if (document.activeElement !== to.title) to.title.value = from.title.value;
      pin(to, from.pin.getAttribute("aria-pressed") === "true");
      to.at = from.at;
      laptop.changes = 0;
      to.el.classList.add("is-new");
      setTimeout(() => to.el.classList.remove("is-new"), 700);
      draw();
    };
    if (!lenis) return land();
    const down = getComputedStyle($(".pair", demo)).gridTemplateColumns.split(" ").length === 1;
    const [a, b] = from === laptop ? ["0%", "100%"] : ["100%", "0%"];
    gsap.timeline({ onComplete: land })
      .set(pulse, { opacity: 1, left: down ? "50%" : a, top: down ? a : "50%" })
      .to(pulse, { left: down ? "50%" : b, top: down ? b : "50%", duration: 0.55, ease: "power2.inOut" })
      .set(pulse, { opacity: 0 });
  };
  const changed = (side: (typeof sides)[number]) => {
    side.at = ++clock;
    if (side === laptop) laptop.changes++;
    draw();
    clearTimeout(timer);
    timer = setTimeout(sync, 420);
  };
  for (const side of sides) {
    side.title.addEventListener("input", () => changed(side));
    side.pin.addEventListener("click", () => {
      pin(side, side.pin.getAttribute("aria-pressed") !== "true");
      changed(side);
    });
  }
  net.addEventListener("click", () => {
    online = !online;
    net.setAttribute("aria-checked", String(online));
    draw();
    if (online) sync();
  });
}

// ---- What leaves your device ---------------------------------------------------------------------------

{
  const demo = $("[data-leaves]");
  const switches = $$("[data-switch]", demo);
  const isOn = (s: HTMLElement) => s.getAttribute("aria-checked") === "true";
  const draw = () => {
    for (const s of switches) {
      const row = s.closest("li")!;
      $("[data-on]", row).hidden = !isOn(s);
      $("[data-off]", row).hidden = isOn(s);
    }
    const sending = switches.some((s) => isOn(s) && s.dataset.switch === "sends");
    $("[data-sum]", demo).textContent = sending ? "Only what is written next to the green switches is sent." : switches.some(isOn) ? "Still nothing leaves your browser." : "Without an account nothing you save leaves your browser.";
  };
  $("[data-sum]", demo).setAttribute("role", "status");
  for (const s of switches) {
    s.hidden = false;
    s.addEventListener("click", () => {
      s.setAttribute("aria-checked", String(!isOn(s)));
      draw();
    });
  }
  draw();
}

// ---- Hands on the keys ------------------------------------------------------------------------------------

{
  const board = $("[data-board]");
  const says = $("[data-says]", board);
  const keys = $$<HTMLButtonElement>("[data-keys-for]", board);
  if (/Mac|iPhone|iPad/.test(navigator.userAgent)) for (const k of $$("kbd[data-mac]", board)) k.textContent = k.dataset.mac!;
  const press = (key: HTMLButtonElement) => {
    for (const k of keys) {
      k.classList.toggle("on", k === key);
      k.setAttribute("aria-pressed", String(k === key));
    }
    says.textContent = key.dataset.action!;
  };
  for (const key of keys) {
    key.addEventListener("click", () => {
      press(key);
      key.focus({ preventScroll: true }); // Safari doesn't, and then the real keys would do nothing
    });
  }
  // Enter presses the key somebody went to with Tab, as on any button. After the mouse it stands for the Enter key.
  let mouse = false;
  board.addEventListener("pointerdown", () => (mouse = true));
  addEventListener("keydown", (e) => e.key === "Tab" && (mouse = false));
  // Only while one of these keys has the focus, so nobody's typing or browser shortcuts are touched elsewhere.
  board.addEventListener("keydown", (e) => {
    if (e.key === "Tab" || e.key === " " || (e.key === "Enter" && (e.repeat || !mouse))) return;
    const name = e.key === "," && (e.ctrlKey || e.metaKey) ? "Control+," : e.ctrlKey || e.metaKey || e.altKey ? "" : e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const key = keys.find((k) => k.dataset.keysFor!.split(" ").includes(name));
    if (!key) return;
    e.preventDefault();
    press(key);
    key.classList.add("down");
    setTimeout(() => key.classList.remove("down"), 140);
  });
}

// ---- Get KuraCode: the visitor's own browser ----------------------------------------------------------------

{
  const browser = /Firefox\//.test(navigator.userAgent) ? "firefox" : /Edg\//.test(navigator.userAgent) ? "edge" : "chrome";
  const file = $(`[data-file="${browser}"]`);
  const button = $<HTMLAnchorElement>("[data-get]");
  button.href = file.getAttribute("href")!;
  button.textContent = `Download for ${file.dataset.label}`;
  for (const steps of $$("[data-steps-for]")) steps.hidden = (steps.dataset.stepsFor === "firefox") !== (browser === "firefox");
  if (browser === "edge") $("[data-extensions-page]").textContent = "edge://extensions";
}

// ---- Movement ---------------------------------------------------------------------------------------------------

if (lenis) {
  document.documentElement.classList.add("js");
  gsap.registerPlugin(ScrollTrigger);
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis!.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // The diamond between the brackets grows until it is the next section.
  {
    const hero = $("[data-hero]");
    const stage = $(".stage", hero);
    const portal = $(".portal", hero);
    const brackets = hero.querySelector<SVGElement>(".brackets")!;
    const state = { p: 0 };
    let from = 0;
    let to = 0;
    const measure = () => {
      const probe = getComputedStyle(portal);
      const [cx, cy] = probe.transformOrigin.split(" ").map(parseFloat);
      from = brackets.clientWidth / 3.707 || brackets.getBoundingClientRect().width / 3.707 / (Number(gsap.getProperty(brackets, "scale")) || 1);
      to = Math.max(cx, stage.clientWidth - cx) + Math.max(cy, stage.clientHeight - cy) + 40;
    };
    const draw = () => {
      const size = from + (to - from) * state.p;
      portal.style.setProperty("--o", `${size}px`);
      gsap.set(brackets, { scale: size / from });
    };
    gsap.timeline({ scrollTrigger: { trigger: hero, start: "top top", end: () => `+=${innerHeight * 0.54}`, scrub: 0.4, invalidateOnRefresh: true, onRefreshInit: measure, onRefresh: draw } })
      .to(state, { p: 1, ease: "power2.in", duration: 1, onUpdate: draw })
      .to($(".text", hero), { yPercent: -14, autoAlpha: 0, ease: "none", duration: 0.5 }, 0.1)
      .to(".b-code", { opacity: 0, duration: 0.25 }, 0.2);
    measure();
    draw();

    // The brackets make room when the pointer comes close.
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const left = gsap.quickTo(".hero .b-left", "x", { duration: 0.9, ease: "power3" });
      const right = gsap.quickTo(".hero .b-right", "x", { duration: 0.9, ease: "power3" });
      stage.addEventListener("pointermove", (e) => {
        const box = portal.getBoundingClientRect();
        const [cx, cy] = getComputedStyle(portal).transformOrigin.split(" ").map(parseFloat);
        const near = Math.max(0, 1 - Math.hypot(e.clientX - box.left - cx, e.clientY - box.top - cy) / (from * 3.4));
        left(-60 * near);
        right(60 * near);
      });
    }
    gsap.from(".screen img", { rotationX: 24, scale: 0.86, y: 70, ease: "none", scrollTrigger: { trigger: ".screen figure", start: "top bottom", end: "top 25%", scrub: 0.6 } });
  }

  // The block follows the text next to it.
  {
    const panel = $("[data-panel]");
    const steps = $$("[data-steps] [data-step]");
    ScrollTrigger.create({
      trigger: "[data-steps] ol", start: "top 68%", end: "bottom 68%",
      onUpdate: ({ progress }) => {
        const now = Math.min(steps.length - 1, Math.floor(progress * steps.length));
        panel.dataset.panel = String(now);
        steps.forEach((s, i) => s.classList.toggle("on", i === now));
      },
    });
  }

  // A long address narrows until all of it fits.
  {
    const long = $("[data-long]");
    const axes = { w: 860, s: 124 };
    const draw = () => {
      long.style.setProperty("--w", String(Math.round(axes.w)));
      long.style.setProperty("--s", `${axes.s}%`);
    };
    draw();
    gsap.to(axes, { w: 300, s: 75, ease: "none", onUpdate: draw, scrollTrigger: { trigger: long, start: "top 92%", end: "top 28%", scrub: 0.5 } });
  }

  for (const name of $$("[data-sweep]")) gsap.fromTo(name, { "--p": 0 }, { "--p": 1, ease: "none", scrollTrigger: { trigger: name, start: "top 82%", end: "top 42%", scrub: 0.4 } });

  // The brackets close around KuraCode.
  gsap.timeline({ scrollTrigger: { trigger: "[data-end]", start: "top 70%", end: "bottom 97%", scrub: 0.5 }, defaults: { ease: "none", duration: 1 } })
    .from("[data-end] .b-left", { x: -330 }, 0)
    .from("[data-end] .b-right", { x: 330 }, 0)
    .from("[data-end] .b-dia", { scale: 0, transformOrigin: "50% 50%" }, 0.35)
    .from("[data-end] .mark", { scale: 0.3, autoAlpha: 0, duration: 0.5 }, 0.95);

  void document.fonts.ready.then(() => ScrollTrigger.refresh());
  addEventListener("load", () => ScrollTrigger.refresh());
}
