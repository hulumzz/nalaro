import { launchBrowser } from "./browser.mjs";
import sharp from "sharp";

const origin = process.env.TEST_URL || "http://127.0.0.1:4321";
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
  for (const [clip, seconds] of Object.entries({ skripzy: 0.5, class: 0.5, enveely: 0.5, store: 0.5, "process-order": 36 })) {
    await page.goto(`${origin}/motion/${clip}.html?t=${seconds}`);
    await page.waitForFunction(() => typeof window.seek === "function");
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode().catch(() => {}))));
    await sharp(await page.screenshot()).resize(clip === "process-order" ? 1366 : 900).webp({ quality: 85 }).toFile(`public/motion/${clip}.webp`);
  }
} finally {
  await browser.close();
}
