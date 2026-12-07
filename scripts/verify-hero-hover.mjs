import assert from "node:assert/strict";
import { launchBrowser } from "./browser.mjs";

const origin = process.env.TEST_URL || "http://127.0.0.1:4321";
const browser = await launchBrowser();
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const clear = proto.clearRect;
    const arc = proto.arc;
    proto.clearRect = function (...args) {
      if (this.canvas.closest("[data-hero-globe]")) window.heroFrame = [];
      return clear.apply(this, args);
    };
    proto.arc = function (...args) {
      if (this.canvas.closest("[data-hero-globe]")) window.heroFrame?.push([args[0], args[1]]);
      return arc.apply(this, args);
    };
  });
  const page = await context.newPage();
  await page.goto(origin);
  const globe = page.locator("[data-hero-globe]");
  const canvas = globe.locator("canvas");
  await canvas.waitFor();
  const gridSheet = page.locator(".fold-grid:not(.fold-grid-soft) > .fold-sheet");
  assert.equal(await gridSheet.count(), 1);
  const gridStyle = await gridSheet.evaluate(el => ({
    image: getComputedStyle(el).backgroundImage,
    step: getComputedStyle(el).getPropertyValue("--grid-step").trim(),
    width: el.clientWidth,
    viewport: document.documentElement.clientWidth,
  }));
  assert.match(gridStyle.image, /linear-gradient/);
  assert.equal(gridStyle.step, "42px");
  assert.equal(gridStyle.width, gridStyle.viewport, "Grid spans the full hero");
  assert.equal(await globe.evaluate(el => getComputedStyle(el, "::before").content), "none");
  for (const id of ["solutions", "about"]) {
    assert.equal(await page.locator("#"+id).evaluate(el => el.closest(".fold-page").classList.contains("fold-grid-soft")), true);
  }
  for (const id of ["products", "works", "contact"]) {
    assert.equal(await page.locator("#"+id).evaluate(el => getComputedStyle(el.closest(".fold-sheet")).backgroundImage), "none");
  }
  await page.waitForFunction(() => document.querySelector("[data-hero-globe] canvas").dataset.shape === "monitor");
  const box = await canvas.boundingBox();
  const originX = box.width * .27, originY = box.height * .30;
  const frame = () => page.evaluate(() => window.heroFrame);
  const initial = await frame();
  const near = initial.map(([x,y],i) => Math.hypot(x-originX,y-originY)<30 ? i : -1).filter(i=>i>=0);
  const far = initial.map(([x,y],i) => Math.hypot(x-originX,y-originY)>110 ? i : -1).filter(i=>i>=0);
  assert.ok(near.length > 20 && far.length > 200, "Monitor has particles in both regions");
  const meanDelta = (next,indices) => indices.reduce((s,i) => s+Math.hypot(next[i][0]-initial[i][0],next[i][1]-initial[i][1]),0)/indices.length;
  await page.mouse.move(box.x+originX,box.y+originY);
  await page.waitForTimeout(320);
  const pushed = await frame();
  const nearDelta = meanDelta(pushed,near);
  assert.ok(nearDelta>9, "Pointer moves nearby particles conspicuously");
  assert.ok(meanDelta(pushed,far)<3, "Distant particles retain their existing motion");
  await page.mouse.move(12,100);
  await page.waitForTimeout(650);
  assert.ok(meanDelta(await frame(),near)<3, "Particles return to their original shape after exit");
  await page.emulateMedia({ reducedMotion:"reduce" });
  await canvas.waitFor({ state:"hidden" });
  assert.equal(await globe.locator("img").evaluate(el=>getComputedStyle(el).opacity),"0.9");

  const phone = await browser.newContext({ viewport:{ width:390,height:844 }, hasTouch:true, isMobile:true });
  const mobile = await phone.newPage();
  await mobile.goto(origin);
  const mobileGlobe = mobile.locator("[data-hero-globe]");
  await mobileGlobe.locator("canvas").waitFor();
  const mobileGrid = mobile.locator(".fold-grid:not(.fold-grid-soft) > .fold-sheet");
  assert.equal(await mobileGrid.evaluate(el => getComputedStyle(el).getPropertyValue("--grid-step").trim()), "32px");
  assert.match(await mobileGrid.evaluate(el => getComputedStyle(el).backgroundImage), /linear-gradient/);
  const handle = await mobileGlobe.boundingBox();
  await mobile.touchscreen.tap(handle.x + handle.width/2,handle.y + handle.height/2);
  assert.equal(await mobile.evaluate(()=>matchMedia("(any-pointer: fine)").matches),false);
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  console.log("Desktop grid and local repulsion/recovery, reduced motion and touch layout verified.");
} finally {
  await browser.close();
}
