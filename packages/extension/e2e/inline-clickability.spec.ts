import { test, expect } from "./extension";

/**
 * Probes whether the injected inline Save button can actually be clicked in each
 * placement slot, and whether it ever intercepts the host's own Copy button.
 * Placement being "safe" is not the same as the button being usable.
 */
const PAGE = "http://localhost:8931/toolbar-clickability.html";

test("inline Save button is clickable in whichever slot it lands in", async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForTimeout(1500);

  const report = await page.evaluate(() => {
    const out: any[] = [];
    for (const id of ["pre-toolbar", "pre-bare"]) {
      const pre = document.getElementById(id)!;
      // Our host is either inside the toolbar (sibling of Copy) or inside the pre.
      const scope = pre.parentElement!;
      const host = scope.querySelector<HTMLElement>("[data-kuracode-inline]");
      if (!host) {
        out.push({ id, injected: false });
        continue;
      }
      const btn = host.shadowRoot!.querySelector("button") as HTMLElement;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topMost = document.elementsFromPoint(cx, cy)[0];
      out.push({
        id,
        injected: true,
        slot: host.style.position === "absolute" ? "bottom-right" : "toolbar",
        hostPointerEvents: getComputedStyle(host).pointerEvents,
        btnPointerEvents: getComputedStyle(btn).pointerEvents,
        // If pointer events are off, the hit test at the button's centre returns
        // whatever sits behind it instead of our host.
        hitTestReachesUs: topMost === host || host.contains(topMost),
        center: { x: Math.round(cx), y: Math.round(cy) },
      });
    }
    return out;
  });

  console.log("PLACEMENT REPORT", JSON.stringify(report, null, 2));

  for (const slot of report) {
    expect(slot.injected, `no button injected for ${slot.id}`).toBe(true);
    expect(
      slot.btnPointerEvents,
      `${slot.id} (${slot.slot}): button computed pointer-events is "${slot.btnPointerEvents}", so it cannot receive a click`
    ).toBe("auto");
    expect(
      slot.hitTestReachesUs,
      `${slot.id} (${slot.slot}): hit test at the button centre does not reach our element`
    ).toBe(true);
  }
});

test("inline Save button never steals the host Copy button's clicks", async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForTimeout(1500);
  await page.click("#native-copy");
  expect(await page.evaluate(() => (window as any).__nativeCopyClicks)).toBe(1);
});

test("clicking the toolbar-slot Save button actually saves the snippet", async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForTimeout(1500);

  const label = await page.evaluate(async () => {
    const host = document
      .getElementById("pre-toolbar")!
      .parentElement!.querySelector<HTMLElement>("[data-kuracode-inline]")!;
    const btn = host.shadowRoot!.querySelector("button") as HTMLButtonElement;
    btn.click();
    await new Promise((r) => setTimeout(r, 900));
    return btn.querySelector(".label")!.textContent;
  });

  expect(label, "button label should flip to Saved after a successful capture").toBe("Saved");
});

test("the inline button is never injected inside a host control", async ({ page }) => {
  // claude.html pattern 3 is a bare floating Copy <button> wrapping a <span>,
  // next to the <pre>. Treating that as a "toolbar" nests our button inside the
  // host's own control, which covers it and cannot be caught by the collision
  // guard, because the element it validates against is the control being covered.
  for (const fixture of ["claude.html", "chatgpt.html", "github.html", "docs-framework.html"]) {
    await page.goto(`http://localhost:8931/${fixture}`);
    await page.waitForTimeout(1200);

    const nested = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-kuracode-inline]"))
        .filter((host) => host.closest('button, a, [role="button"], [role="link"]') !== null)
        .map((host) => host.closest('button, a, [role="button"], [role="link"]')!.outerHTML.slice(0, 120))
    );

    expect(nested, `${fixture}: inline button injected inside a host control`).toEqual([]);
  }
});
