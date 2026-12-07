import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { launchBrowser } from "./browser.mjs";
import AxeBuilder from "@axe-core/playwright";

const origin = process.env.TEST_URL || "http://127.0.0.1:4321";
await fs.mkdir("artifacts", { recursive: true });
const browser = await launchBrowser();
const report = { widths: [], errors: [], checks: [] };
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", error => report.errors.push(error.message));
  page.on("response", response => { if (response.url().startsWith(origin) && response.status() >= 400) report.errors.push(response.status() + " " + response.url()); });
  for (const width of [320, 390, 600, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(origin, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const measurements = await page.evaluate(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      h1: document.querySelectorAll("h1").length,
      brokenImages: [...document.images].filter(image => image.loading !== "lazy" && (!image.complete || !image.naturalWidth)).map(image => image.src),
      badAnchors: [...document.querySelectorAll('a[href*="#"]')].filter(a => a.hash && !document.getElementById(a.hash.slice(1))).map(a => a.getAttribute("href")),
    }));
    assert.equal(measurements.scrollWidth, width, "Horizontal overflow at " + width);
    // Verify the viewport cannot be panned horizontally, even on touch-sized layouts.
    await page.evaluate(() => window.scrollTo({ left: 1000, top: 0, behavior: "instant" }));
    assert.equal(await page.evaluate(() => window.scrollX), 0, "Horizontal panning at " + width);
    assert.equal(await page.locator("#hero-title").innerText().then(text => text.replace(/\s+/g, " ")), "Solusi digital untuk bisnismu.");
    assert.equal(measurements.h1, 1);
    assert.deepEqual(measurements.brokenImages, []);
    assert.deepEqual(measurements.badAnchors, []);
    report.widths.push(measurements);
    for (const picture of await page.locator(".editorial-product-frame img").all()) {
      await picture.scrollIntoViewIfNeeded();
      await picture.evaluate(image => image.decode());
    }
    if (width === 390) {
      assert.ok(await page.locator("#products-title").evaluate(el => el.getBoundingClientRect().top + scrollY < 820), "Product heading should fit in the initial mobile viewport");
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    if ([390, 1440].includes(width)) {
      await page.screenshot({ path: "artifacts/home-" + width + ".png", fullPage: true });
      if (width === 1440) await page.screenshot({ path: "artifacts/hero-desktop.png" });
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      const violations = axe.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) }));
      await fs.writeFile("artifacts/axe-" + width + ".json", JSON.stringify(violations, null, 2));
      assert.deepEqual(violations, [], "Accessibility violations at " + width);
    }
  }
  report.checks.push("No horizontal panning, responsive layout, images, anchors and axe at desktop/mobile");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin);
  for (const link of await page.locator(".desktop-nav a").all()) {
    const href = await link.getAttribute("href");
    const id = new URL(href, origin).hash.slice(1);
    await link.click();
    await page.waitForFunction(sectionId => {
      const heading = document.querySelector("#" + sectionId + " h2");
      return heading.getBoundingClientRect().top >= document.querySelector(".site-header").getBoundingClientRect().bottom - 1
        && heading.getBoundingClientRect().bottom < innerHeight;
    }, id);
  }
  report.checks.push("Sticky header does not cover desktop section headings");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin);
  await page.getByRole("button", { name: "Menu" }).click();
  assert.equal(await page.locator(".menu-toggle").getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".menu-toggle").getAttribute("aria-expanded"), "false");
  assert.equal(await page.locator("#mobile-nav").isVisible(), false);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.locator("#mobile-nav").getByRole("link", { name: /Solusi/ }).click();
  assert.equal(await page.locator("#mobile-nav").isVisible(), false);
  report.checks.push("Mobile menu, Escape, anchor navigation");
  assert.equal(await page.locator(".flow-steps > li").count(), 4);
  const faq = page.locator(".editorial-faq");
  assert.equal(await faq.locator("details").count(), 3);
  await faq.locator("summary").first().click();
  assert.equal(await faq.locator("details[open]").count(), 1);
  assert.equal(await faq.getByRole("link", { name: "Lihat FAQ lengkap" }).getAttribute("href"), "/faq/");
  assert.equal(await page.locator(".editorial-hero .button-primary").getAttribute("href"), "#contact");
  assert.equal(await page.locator('.editorial-product a[href="https://skripzy.id/"]').count(), 1);
  assert.equal(await page.locator('.footer-products a[href="https://skripzy.id/"]').count(), 1);
  report.checks.push("Product links, service CTA, and three FAQ disclosures");
  await page.getByRole("button", { name: "Buka email" }).click();
  assert.equal(await page.locator("#name-error").isVisible(), true);
  await page.locator("#contact-name").fill("   ");
  await page.locator("#contact-message").fill("   ");
  await page.getByRole("button", { name: "Buka WhatsApp" }).click();
  assert.equal(await page.locator("#message-error").isVisible(), true);
  await page.locator("#contact-name").fill("Uji Nalaro");
  await page.locator("#contact-message").fill("Butuh aplikasi untuk tim & laporan.");
  await page.evaluate(() => { window.open = (url) => { window.__testOpenedUrl = String(url); return null; }; });
  await page.getByRole("button", { name: "Buka WhatsApp" }).click();
  const url = new URL(await page.evaluate(() => window.__testOpenedUrl));
  assert.equal(url.origin + url.pathname, "https://wa.me/6285771298582");
  assert.ok(url.searchParams.get("text").includes("Butuh aplikasi untuk tim & laporan."));
  // Capture email navigation before the browser can invoke an external app.
  const channels = page.locator(".contact-links a");
  assert.equal(await channels.count(), 3);
  assert.equal(await channels.locator(".contact-link-icon svg").count(), 3, "Email, WhatsApp, form links each need an SVG icon");
  assert.ok(await page.locator('.contact-links a[href^="https://wa.me/"]').count() > 0);
  assert.equal(await page.locator('.contact-links a[href="https://order.nalaro.digital/form/"]').count(), 1);
  const mailto = await page.locator('.contact-links a[href^="mailto:"]').getAttribute("href");
  assert.equal(mailto, "mailto:business@nalaro.digital");
  report.checks.push("Blank/whitespace validation and encoded WhatsApp draft; no message sent");
  await page.goto(origin);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://nalaro.digital/");
  assert.ok((await page.locator('meta[name="robots"]').getAttribute("content")).startsWith("index"));
  assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), "https://nalaro.digital/og/nalaro-og.png");
  JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  const sitemap = await (await context.request.get(origin + "/sitemap.xml")).text();
  for (const path of ["/", "/faq/", "/privacy-policy/", "/terms-of-use/"]) assert.ok(sitemap.includes("https://nalaro.digital" + path));
  assert.equal(await page.locator("#product-store").count(), 1);
  assert.ok(await page.locator('a[href="https://class.nalaro.digital"]').count() > 0);
  assert.ok((await (await context.request.get(origin + "/robots.txt")).text()).includes("https://nalaro.digital/sitemap.xml"));
  assert.equal((await context.request.get(origin + "/og/nalaro-og.png")).status(), 200);
  const errorPage = await context.newPage();
  await errorPage.goto(origin + "/404.html");
  assert.equal(await errorPage.locator('meta[name="robots"]').getAttribute("content"), "noindex, follow");
  report.checks.push("Canonical, robots, sitemap, structured data, social image and 404");
  const noJs = await browser.newContext({ javaScriptEnabled: false, reducedMotion: "reduce" });
  const staticPage = await noJs.newPage();
  await staticPage.goto(origin);
  assert.equal(await staticPage.locator(".editorial-product").count(), 4);
  await staticPage.locator(".editorial-faq summary").first().click();
  assert.equal(await staticPage.locator(".editorial-faq details[open]").count(), 1);
  assert.equal(await staticPage.locator("[data-motion-stage] > img").count(), 5);
  const staticFlow = staticPage.locator("[data-project-flow]");
  assert.equal(await staticFlow.locator("[data-flow-pane]:visible").count(), 1);
  assert.match(await staticFlow.locator("[data-flow-pane]:visible").innerText(), /Catatan pesanan/);
  for (const [step, expected] of [["Coba prototipe","Daftar pesanan"],["Uji bersama","Akses staf sudah diuji"],["Rilis","Dasbor pesanan siap"]]) {
    await staticFlow.locator("label").filter({ hasText: step }).click();
    assert.equal(await staticFlow.locator("[data-flow-pane]:visible").count(), 1);
    assert.match(await staticFlow.locator("[data-flow-pane]:visible").innerText(), new RegExp(expected));
  }
  const first = staticFlow.getByRole("radio", { name: /Bahas kebutuhan/ });
  await first.focus();
  await staticPage.keyboard.press("ArrowRight");
  assert.equal(await staticFlow.getByRole("radio", { name: /Coba prototipe/ }).isChecked(), true);
  assert.equal(await staticFlow.locator("[data-flow-pane]:visible").evaluate(el => getComputedStyle(el).animationName), "none");
  for (const width of [390, 1440]) {
    await staticPage.setViewportSize({ width, height: 900 });
    await staticFlow.screenshot({ path: `artifacts/project-flow-${width}.png` });
  }
  report.checks.push("CLI project flow: all four screens work without JavaScript, keyboard selection and reduced motion");
  assert.equal(await page.locator("[data-motion-src] iframe").count(), 0, "Reduced motion keeps still frames");
  assert.equal(await page.locator("[data-motion-toggle]:visible").count(), 0);
  report.checks.push("Catalogue and native project disclosure without JavaScript");
  const interactive = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  const motion = await interactive.newPage();
  motion.on("pageerror", error => report.errors.push(error.message));
  await motion.goto(origin);
  assert.equal(await motion.locator("[data-studio-demo]").count(), 0);
  const globe = motion.locator("[data-hero-globe]");
  const canvas = globe.locator("canvas");
  await canvas.waitFor({ state: "visible" });
  assert.equal(await globe.locator("iframe").count(), 0);
  const pixels = () => canvas.evaluate(cv => cv.toDataURL());
  const firstFrame = await pixels();
  await motion.waitForTimeout(350);
  assert.notEqual(await pixels(), firstFrame, "Globe particles move");
  await motion.waitForFunction(() => document.querySelector("[data-hero-globe] canvas").dataset.shape === "monitor", null, { timeout: 7000 });
  await motion.waitForFunction(() => document.querySelector("[data-hero-globe] canvas").dataset.shape === "logo", null, { timeout: 7000 });
  assert.equal(await globe.getByRole("button").count(), 0, "Hero autoplay has no visible controls");
  await motion.emulateMedia({ reducedMotion: "reduce" });
  await canvas.waitFor({ state: "hidden" });
  const stoppedFrame = await pixels();
  await motion.waitForTimeout(250);
  assert.equal(await pixels(), stoppedFrame, "Reduced motion releases the animation loop");
  await motion.emulateMedia({ reducedMotion: "no-preference" });
  await canvas.waitFor({ state: "visible" });
  for (const [width, height] of [[320,568],[360,640],[390,844],[430,932],[1366,768],[1440,900]]) {
    await motion.setViewportSize({width,height});
    await motion.goto(origin);
    await canvas.waitFor({state:"visible"});
    const firstView = await motion.locator("#index").evaluate(el => ({ bottom: el.getBoundingClientRect().bottom, width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    assert.ok(firstView.bottom <= height + 1, `Hero must fit the first viewport at ${width}×${height}; bottom ${firstView.bottom}`);
    assert.equal(firstView.width, firstView.scrollWidth);
    const box = await globe.boundingBox();
    const innerBox = await canvas.boundingBox();
    assert.ok(Math.abs(innerBox.width - box.width) < 2 && Math.abs(innerBox.height - box.height) < 2, "Live canvas fills its designed square");
    assert.ok(Math.abs(box.width - box.height) <= 1 && box.width >= 185, "Globe keeps a full, square canvas");
    if (width === 390 || width === 1366) await motion.screenshot({path:`artifacts/hero-globe-${width}.png`});
  }
  assert.equal(await page.locator("[data-hero-globe] canvas").isVisible(), false);
  assert.equal(await page.locator("[data-globe-control]").isVisible(), false);
  await staticPage.locator("[data-hero-globe] img").evaluate(img => img.decode());
  report.checks.push("Globe to monitor to logo, stop/restart, still frame without JS or motion, and first viewport fit");
  const clips = ["skripzy", "class", "enveely", "store", "process-order"];
  for (const width of [320, 390, 1366, 1440]) {
    await motion.setViewportSize({ width, height: width === 1366 ? 768 : 900 });
    await motion.goto(origin);
    for (const clip of clips) {
      const url = `/motion/${clip}.html`;
      const preview = motion.locator(`[data-motion-src="${url}"]`);
      await preview.evaluate(el => {
        const main = el.closest("main");
        const fold = el.closest("[data-fold-page]");
        let top = main.getBoundingClientRect().top + scrollY;
        for (let node = fold.previousElementSibling; node; node = node.previousElementSibling) top += node.offsetHeight;
        for (let node = el; node && node !== fold; node = node.offsetParent) top += node.offsetTop;
        scrollTo({ top: top - (innerHeight - el.offsetHeight) / 2, behavior: "instant" });
      });
      await preview.locator("iframe").waitFor({ timeout: 5000 });
      const embed = preview.locator("iframe");
      await embed.waitFor();
      const source = await embed.getAttribute("src");
      const inner = await (await embed.elementHandle()).contentFrame();
      assert.equal(source, url);
      assert.equal(await embed.getAttribute("sandbox"), "allow-scripts");
      const pair = width > 760 && clip !== "process-order";
      const running = await motion.locator("[data-motion-src] iframe").evaluateAll(frames => frames.map(frame => frame.getAttribute("src")));
      assert.deepEqual(running, pair
        ? (["skripzy", "class"].includes(clip) ? ["/motion/skripzy.html", "/motion/class.html"] : ["/motion/enveely.html", "/motion/store.html"])
        : [url], "Autoplay runs exactly one visible row");
      assert.equal(await preview.getByRole("link", { name: /ukuran penuh/i }).count(), 0);
      await inner.waitForFunction(() => typeof window.seek === "function");
      const view = await inner.evaluate(() => {
        const frame = document.getElementById("frame");
        const before = document.getElementById("world").style.transform;
        window.seek(23);
        const rect = frame.getBoundingClientRect();
        return { w: rect.width, h: rect.height, viewportW: innerWidth, viewportH: innerHeight, rendered: before !== document.getElementById("world").style.transform };
      });
      assert.ok(Math.abs(view.w - view.viewportW) < 2 && Math.abs(view.h - view.viewportH) < 2, `${clip}: letterboxing or clipping at ${width}px`);
      assert.equal(view.rendered, true, clip + " renders its original animation");
      if (clip === "process-order" && width >= 1366) {
        const box = await preview.locator("[data-motion-stage]").boundingBox();
        assert.ok(box.height <= (width === 1366 ? 768 : 900) * .53);
        assert.ok(box.y >= 0 && box.y + box.height <= (width === 1366 ? 768 : 900));
        assert.equal(await motion.locator("#project-case-title").innerText(), "Kita bangun bersama");
      }
      if (clip === "class" && width !== 320) {
        const stage = await preview.locator("[data-motion-stage]").boundingBox();
        const matte = await preview.locator(".motion-preview-matte").boundingBox();
        assert.ok(stage.x > matte.x + 6 && stage.width < matte.width - 12, "Product window has an inset");
        await preview.locator("..").screenshot({ path: `artifacts/product-motion-${width}.png` });
      }
      if (clip === "process-order" && width !== 320) {
        await preview.screenshot({ path: `artifacts/order-motion-${width}.png` });
      }
      if (clip === "process-order") {
        await preview.getByRole("button", { name: /^Hentikan/ }).click();
        await embed.waitFor({ state: "detached" });
        await preview.getByRole("button", { name: /^Putar/ }).click();
        await embed.waitFor({ state: "visible" });
      }
    }
  }
  assert.equal(await motion.locator("[data-case-demo]").count(), 0);
  await motion.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await motion.locator(".editorial-ghost-flight").evaluate(el => getComputedStyle(el).animationName), "nalaro-flight");
  assert.equal(await motion.locator(".editorial-footer-mark img").count(), 1);
  await motion.waitForFunction(() => document.querySelectorAll(".is-fold-ready .fold-page").length === 6);
  await motion.setViewportSize({ width: 1440, height: 900 });
  await motion.goto(origin);
  await motion.evaluate(() => window.scrollTo(0, 240));
  await motion.waitForFunction(() => document.querySelector(".is-folding .fold-sheet")?.style.transform.includes("rotateX"));
  await motion.emulateMedia({ reducedMotion: "reduce" });
  await motion.waitForFunction(() => getComputedStyle(document.querySelector(".fold-page")).position === "relative");
  assert.equal(await motion.locator(".editorial-ghost-flight").evaluate(el => getComputedStyle(el).animationName), "none");
  await interactive.close();
  report.checks.push("Fold motion and reduced motion, both Ghosts, five original motions, simultaneous desktop row playback, mobile single playback, inset product window and compact laptop process panel");
  assert.deepEqual(report.errors, []);
  await fs.writeFile("artifacts/ui-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
