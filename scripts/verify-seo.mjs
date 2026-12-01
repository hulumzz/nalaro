import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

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
for (const value of [storeUrl, "https://class.nalaro.digital", "business@nalaro.digital", "untuk bisnismu", "https://skripzy.id/"]) {
  assert.ok(homepage.includes(value), "Missing home content: " + value);
}
assert.match(homepage, /<link rel="icon" type="image\/png" sizes="96x96" href="\/favicon-96x96\.png"/);
const favicon = await readFile(join(dist, "favicon-96x96.png"));
assert.ok(favicon.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")), "Expected a PNG favicon");
assert.equal(favicon.readUInt32BE(16), 96);
assert.equal(favicon.readUInt32BE(20), 96);
assert.equal((homepage.match(/href="https:\/\/skripzy\.id\/"/g) || []).length, 2,
  "Product and footer must both link to Skripzy");
assert.equal(homepage.split(`href="${storeUrl}"`).length - 1, 2,
  "Product and footer must both link directly to Nalaro Store");
const homeSchema = JSON.parse(homepage.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)?.[1]);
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
