import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const dist = "dist";
const canonicalRoutes = [
  ["/", "index.html"],
  ["/faq/", "faq/index.html"],
  ["/privacy-policy/", "privacy-policy/index.html"],
  ["/terms-of-use/", "terms-of-use/index.html"],
];
const storeUrl = "https://nalaro.store/";
const legacyStoreHost = "store.nalaro.digital";
const read = filename => readFile(join(dist, filename), "utf8");
for (const [route, filename] of canonicalRoutes) {
  const html = await read(filename);
  assert.ok(html.includes('name="description"'), "Missing description " + route);
  assert.ok(html.includes('href="https://nalaro.digital' + route + '"'), "Missing canonical " + route);
  assert.ok(html.includes('type="application/ld+json"'), "Missing schema " + route);
  assert.ok(html.includes('https://nalaro.digital/og/nalaro-og.png'), "Missing OG " + route);
  assert.ok(html.includes('content="index, follow'), "Not indexable " + route);
  assert.ok(!html.includes(legacyStoreHost), "Obsolete Store hostname on " + route);
  assert.match(html, /<meta property="og:site_name" content="Nalaro Digital"/);
  console.log("SEO OK:", route);
}
const homepage = await read("index.html");
const expectedTitle = "Nalaro Digital - Bikin Website & Aplikasi untuk Bisnismu";
const expectedDescription = "Nalaro Digital membuat website, aplikasi, sistem informasi, dan produk SaaS untuk bisnis, UMKM, institusi, serta komunitas. Konsultasikan proyekmu.";
assert.equal(homepage.match(/<title>(.*?)<\/title>/s)?.[1].replace(/&amp;/g, "&"), expectedTitle);
assert.ok(homepage.includes(`name="description" content="${expectedDescription}"`));
assert.equal((homepage.match(/<link\s+rel="icon"(?=\s|>)/g) || []).length, 1, "Use one unambiguous search favicon");
const manifest = JSON.parse(await read("site.webmanifest"));
assert.equal(manifest.name, "Nalaro Digital");
assert.equal(manifest.short_name, "Nalaro");
assert.equal(manifest.description, expectedDescription);
for (const value of [storeUrl, "https://class.nalaro.digital", "business@nalaro.digital", "untuk bisnismu", "https://skripzy.id/"]) {
  assert.ok(homepage.includes(value), "Missing home content: " + value);
}
assert.match(homepage, /<link rel="icon" type="image\/png" sizes="96x96" href="\/favicon-96x96\.png"/);
const favicon = await readFile(join(dist, "favicon-96x96.png"));
assert.ok(favicon.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")), "Expected a PNG favicon");
assert.equal(favicon.readUInt32BE(16), 96);
assert.equal(favicon.readUInt32BE(20), 96);
for (const [file, size] of [["favicon-96x96.png", 96], ["android-chrome-512x512.png", 512], ["favicon-32x32.png", 32], ["favicon-16x16.png", 16]]) {
  const { data, info } = await sharp(join(dist, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, size, file);
  assert.equal(info.height, size, file);
  let dark = 0, light = 0;
  for (let i = 0; i < data.length; i += 4) {
    assert.equal(data[i + 3], 255, `${file}: transparent pixel`);
    if (Math.max(data[i], data[i + 1], data[i + 2]) < 48) dark++;
    if (Math.min(data[i], data[i + 1], data[i + 2]) > 220) light++;
  }
  assert.ok(dark > size * size * 0.2 && light > size * size * 0.1, `${file}: insufficient contrast`);
}
assert.equal((homepage.match(/href="https:\/\/skripzy\.id\/"/g) || []).length, 2,
  "Product and footer must both link to Skripzy");
assert.equal(homepage.split(`href="${storeUrl}"`).length - 1, 2,
  "Product and footer must both link directly to Nalaro Store");
const homeSchema = JSON.parse(homepage.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)?.[1]);
const org = homeSchema["@graph"].find(node => node["@type"] === "Organization");
const website = homeSchema["@graph"].find(node => node["@type"] === "WebSite");
for (const node of [org, website]) {
  assert.equal(node.name, "Nalaro Digital");
  assert.equal(node.alternateName, "Nalaro");
}
assert.equal(org.logo.url, "https://nalaro.digital/android-chrome-512x512.png");
assert.equal(website.publisher["@id"], org["@id"]);
for (const { item } of homeSchema["@graph"].find(node => node["@type"] === "ItemList").itemListElement) {
  assert.equal(item.publisher["@id"], org["@id"]);
}
const storeItem = homeSchema["@graph"].find(node => node["@type"] === "ItemList")
  ?.itemListElement.find(({ item }) => item.name === "Nalaro Store")?.item;
assert.equal(storeItem?.url, storeUrl, "Store schema URL must match the visible links");
assert.ok(!homepage.includes("ww.skripzy.id"), "Obsolete Skripzy link");
assert.equal((homepage.match(/<h1(?:\s|>)/g) || []).length, 1, "Home must have one H1");
const sitemap = await read("sitemap.xml");
const robots = await read("robots.txt");
for (const [route] of canonicalRoutes) assert.ok(sitemap.includes("<loc>https://nalaro.digital" + route + "</loc>"));
assert.ok(!sitemap.includes(legacyStoreHost) && !sitemap.includes(storeUrl),
  "Store URLs do not belong in the Nalaro Digital sitemap");
assert.ok(robots.includes("Sitemap: https://nalaro.digital/sitemap.xml"));
const notFound = await read("404.html");
assert.ok(notFound.includes('content="noindex, follow"'));
console.log("SEO checks passed for four canonical pages, robots, sitemap, schema and product links.");
