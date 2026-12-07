import assert from "node:assert/strict";
import test from "node:test";
import { convertCurrency, currencyForLocale, FALLBACK_RATES } from "../src/lib/fx";

test("locale and timezone detection choose a local currency", () => {
  assert.equal(currencyForLocale("en-GB"), "GBP");
  assert.equal(currencyForLocale("en-NG"), "NGN");
  assert.equal(currencyForLocale("de-DE"), "EUR");
  assert.equal(currencyForLocale("en-US"), "USD");
  assert.equal(currencyForLocale("en", "Africa/Nairobi"), "KES");
  assert.equal(currencyForLocale("en", "Unknown/Zone"), "USD");
});

test("currency conversion pivots through USD and rejects unknown rates", () => {
  assert.equal(convertCurrency(100, "USD", "EUR", FALLBACK_RATES), 92);
  assert.equal(convertCurrency(92, "EUR", "USD", FALLBACK_RATES), 100);
  assert.ok(Math.abs(convertCurrency(100, "USD", "NGN", FALLBACK_RATES) - 148000) < 0.001);
  assert.equal(convertCurrency(10, "USD", "USD", FALLBACK_RATES), 10);
  assert.ok(Number.isNaN(convertCurrency(10, "USD", "ZZZ", FALLBACK_RATES)));
});
