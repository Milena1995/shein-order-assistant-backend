import { test } from "node:test";
import assert from "node:assert/strict";
import { SheinScraper } from "../src/services/sheinScraper";

test("extractUrl keeps only the link from a pasted share message", () => {
  const shared =
    "J'ai trouvé ces articles sur SHEIN, jetez un œil ! https://api-shein.shein.com/h5/sharejump/appjump?link=abc&localcountry=MU.";
  assert.equal(
    SheinScraper.extractUrl(shared),
    "https://api-shein.shein.com/h5/sharejump/appjump?link=abc&localcountry=MU"
  );
});

test("extractUrl returns null when there is no link", () => {
  assert.equal(SheinScraper.extractUrl("panier de Kelly"), null);
});

test("parsePrice handles the formats shown by Shein", () => {
  assert.equal(SheinScraper.parsePrice("US$12.99"), 12.99);
  assert.equal(SheinScraper.parsePrice("12,99 €"), 12.99);
  assert.equal(SheinScraper.parsePrice("$1,234.56"), 1234.56);
  assert.equal(SheinScraper.parsePrice("1.234,56 €"), 1234.56);
  assert.equal(SheinScraper.parsePrice("Rs 1,299"), 1299);
  assert.equal(SheinScraper.parsePrice("Rs 1 299"), 1299);
  assert.equal(SheinScraper.parsePrice("gratuit"), 0);
});
