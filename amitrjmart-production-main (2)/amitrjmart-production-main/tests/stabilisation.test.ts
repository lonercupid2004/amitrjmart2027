import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readLocalState, writeLocalState } from "../localStateFile.ts";
import { mergeProductPlacement } from "../shared/productPlacement.ts";
import { defaultStoreControls, goniAllowedByStoreControls, packetPaymentPrices, validateStoreControls } from "../shared/storeControls.ts";
import { api } from "../src/api.ts";
import { findExistingTallyProduct } from "../tallyProductIdentity.ts";
import { hashCustomerPin, matchesCredentialHash, normalizeLoginMobile } from "../customerLogin.ts";

test("mobile sign-in normalizes Indian numbers and PIN hashes preserve leading zeroes", () => {
  assert.equal(normalizeLoginMobile("+91 98765-43210"), "9876543210");
  assert.equal(normalizeLoginMobile("9876543210"), "9876543210");
  assert.equal(normalizeLoginMobile("00919876543210"), "");
  assert.equal(normalizeLoginMobile("9876543210 ext 1"), "");
  const credential = hashCustomerPin("0123");
  assert.ok(matchesCredentialHash(credential.hash, hashCustomerPin("0123", credential.salt).hash));
  assert.equal(matchesCredentialHash(credential.hash, hashCustomerPin("1230", credential.salt).hash), false);
});

test("local state preserves corrupt bytes and replaces state without temporary leftovers", context => {
  const directory = mkdtempSync(join(tmpdir(), "amit-state-test-"));
  const file = join(directory, "fixture.json");
  context.after(() => {
    rmSync(file, { force: true });
    rmdirSync(directory);
  });
  assert.equal(readLocalState(file), undefined);
  const first = { products: [{ stock: 0.375 }], orders: [] };
  writeLocalState(file, first);
  assert.deepEqual(readLocalState(file), first);
  const second = { products: [{ stock: 0.125 }], orders: [{ id: "fixture-order" }] };
  writeLocalState(file, second);
  assert.deepEqual(readLocalState(file), second);
  assert.deepEqual(readdirSync(directory), ["fixture.json"]);
  writeFileSync(file, '{"orders":', "utf8");
  assert.throws(() => readLocalState(file), /invalid JSON/);
  assert.equal(readFileSync(file, "utf8"), '{"orders":');
});

test("placement keeps missing items anchored and ignores unknown or repeated requests", () => {
  const saved = mergeProductPlacement(["b", "b", "x", "a"], ["a", "temporarily-absent", "b"], ["a", "b", "new"]);
  assert.deepEqual(saved, ["b", "temporarily-absent", "a", "new"]);
  assert.deepEqual(mergeProductPlacement([], saved, ["a", "b", "temporarily-absent", "new"]), saved);
});

test("Tally sync prioritises exact identities over names and rejects ambiguous legacy matches", () => {
  const legacy = { id: "tally-legacy", description: "Tally name: Fixture pack. MRP: 10." };
  const similar = { id: "other", description: "Tally name: Fixture pack large. MRP: 20." };
  assert.equal(findExistingTallyProduct([legacy, similar], "tally-current", legacy.id, "Fixture pack"), legacy);
  assert.equal(findExistingTallyProduct([legacy, similar], "tally-current", "old", "Fixture pack"), legacy);
  assert.equal(findExistingTallyProduct([similar], "tally-current", "old", "Fixture pack"), undefined);
  assert.throws(() => findExistingTallyProduct([legacy, { id: "another", tallyGivenName: "Fixture pack" }], "tally-current", "old", "Fixture pack"), /more than one/);
});

test("category Goni controls preserve defaults and honour product overrides", () => {
  const original = defaultStoreControls();
  const controls = validateStoreControls({ ...original, goniCategories: { " Group A ": false } });
  assert.equal(goniAllowedByStoreControls({ category: "Group A" }, original), true);
  assert.equal(goniAllowedByStoreControls({ category: "Group A" }, controls), false);
  assert.equal(goniAllowedByStoreControls({ category: "Group A", goniVisibility: "show" }, controls), true);
  assert.equal(goniAllowedByStoreControls({ category: "Group B", goniVisibility: "hide" }, controls), false);
  assert.deepEqual(controls.featured, original.featured);
  assert.throws(() => validateStoreControls({ ...original, goniCategories: { " __proto__ ": true } }), /Invalid category/);
});

test("existing packet payment rates are kept separate", () => {
  const product = { unit: "packet", descriptionPaymentPrices: { source: "tally-description", card: 100, upi: 92 } };
  assert.deepEqual(packetPaymentPrices(product), { dualPaymentPricing: true, cashPrice: 100, upiPrice: 92 });
  assert.equal(packetPaymentPrices({ ...product, unit: "kg" }).dualPaymentPricing, false);
});

test("the storefront encodes product IDs and rejects an HTML fallback returned by the API", async context => {
  const mock = context.mock.method(globalThis, "fetch", async () => new Response("<html>Store</html>"));
  await assert.rejects(api.getProductForEditing("product/a"), /unexpected response/);
  assert.equal(mock.mock.calls[0].arguments[0], "/api/admin/products/product%2Fa");
});
