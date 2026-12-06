import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";

test("isolated checkout, product visibility, settings, staff roles and restart persistence", { timeout: 60000 }, async context => {
  const directory = await mkdtemp(join(tmpdir(), "amit-api-test-"));
  const stateFile = join(directory, "secure_db.json");
  const portProbe = createServer();
  portProbe.listen(0, "127.0.0.1");
  await once(portProbe, "listening");
  const port = portProbe.address().port;
  await new Promise((resolveClose, reject) => portProbe.close(error => error ? reject(error) : resolveClose()));

  const origin = `http://127.0.0.1:${port}`;
  const auth = {
    AMIT_ADMIN_EMAIL: "admin-fixture@example.test",
    AMIT_SUPREME_EMAIL: "supreme-fixture@example.test",
    AMIT_ADMIN_PASSWORD: randomUUID(),
    AMIT_SUPREME_PASSWORD: randomUUID(),
    COOKIE_SECRET: randomUUID().repeat(2),
  };
  let child;
  let exited;
  async function stop() {
    if (!child) return;
    child.kill();
    await exited;
    child = undefined;
  }
  context.after(async () => {
    await stop();
    await rm(stateFile, { force: true });
    await rm(join(directory, "master.key"), { force: true });
    await rmdir(directory);
  });
  async function start() {
    child = spawn(process.execPath, [resolve("dist/server.cjs")], {
      cwd: directory,
      env: {
        ...auth,
        SystemRoot: process.env.SystemRoot,
        TEMP: directory,
        TMP: directory,
        NODE_ENV: "production",
        AMIT_PORT: String(port),
        AMIT_BIND_HOST: "127.0.0.1",
        TALLY_URL: "http://127.0.0.1:9",
        PUBLIC_BASE_URL: origin,
      },
      stdio: "ignore",
      windowsHide: true,
    });
    exited = once(child, "exit");
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) break;
      try {
        const response = await fetch(origin + "/api/checkout-policy", { signal: AbortSignal.timeout(300) });
        if (response.ok) return;
      } catch {}
      await pause(75);
    }
    assert.fail("The isolated build did not become ready.");
  }
  async function request(path, { method = "GET", cookie, body, expected = 200, requestId } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (cookie) headers.Cookie = cookie;
    if (requestId) headers["X-Idempotency-Key"] = requestId;
    const res = await fetch(origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    assert.equal(res.status, expected, path);
    assert.match(res.headers.get("content-type"), /^application\/json/);
    return { payload: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
  }
  await start();

  await request("/api/missing-test-route", { expected: 404 });
  const previousAdmin = (await request("/api/auth/login", {
    method: "POST", body: { email: auth.AMIT_ADMIN_EMAIL, password: auth.AMIT_ADMIN_PASSWORD },
  })).cookie;
  const supreme = (await request("/api/auth/login", {
    method: "POST", body: { email: auth.AMIT_SUPREME_EMAIL, password: auth.AMIT_SUPREME_PASSWORD },
  })).cookie;
  const admin = (await request("/api/auth/login", {
    method: "POST", body: { email: auth.AMIT_ADMIN_EMAIL, password: auth.AMIT_ADMIN_PASSWORD, managementOnly: true },
  })).cookie;
  assert.notEqual(admin, previousAdmin);
  assert.equal((await request("/api/auth/me", { cookie: previousAdmin })).payload.user, null);
  assert.equal((await request("/api/auth/me", { cookie: supreme })).payload.user.role, "supreme");
  await request("/api/admin/product-placement", { method: "PUT", cookie: previousAdmin, body: { productOrder: [] }, expected: 401 });
  await request("/api/auth/login", {
    method: "POST", body: { email: auth.AMIT_ADMIN_EMAIL, password: randomUUID(), managementOnly: true }, expected: 401,
  });
  assert.equal((await request("/api/auth/me", { cookie: admin })).payload.user.role, "admin");

  const legacyPassword = randomUUID();
  const { cookie: customer, payload: originalCustomer } = await request("/api/auth/register", {
    method: "POST", body: {
      name: "Fixture customer", email: "customer-fixture@example.test",
      phone: "9999901234", password: legacyPassword,
    },
  });
  const { payload: privacy } = await request("/api/privacy/notice");
  const customerSignIn = {
    name: "Fixture customer", phone: "+91 99999 01234", pin: "0123",
    privacyAccepted: true, noticeVersion: privacy.version,
  };
  const needsPassword = await request("/api/auth/customer/pin", { method: "POST", body: customerSignIn, expected: 409 });
  assert.equal(needsPassword.payload.code, "CUSTOMER_PASSWORD_REQUIRED");
  const upgraded = await request("/api/auth/customer/pin", { method: "POST", body: { ...customerSignIn, legacyPassword } });
  assert.equal(upgraded.payload.user.id, originalCustomer.user.id);
  assert.equal((await request("/api/auth/customer/pin", { method: "POST", body: customerSignIn })).payload.user.id, originalCustomer.user.id);
  await request("/api/auth/customer/pin", { method: "POST", body: { ...customerSignIn, pin: "0124" }, expected: 401 });
  await request("/api/auth/login", {
    method: "POST", body: { phone: "9999901234", password: legacyPassword, managementOnly: true }, expected: 401,
  });
  const fresh = await request("/api/auth/customer/pin", {
    method: "POST", body: { ...customerSignIn, name: "Another fixture customer", phone: "9999901235" },
  });
  assert.equal(fresh.payload.user.name, "Another fixture customer");
  assert.equal(fresh.payload.status, "created");
  await request("/api/auth/whatsapp/start", { method: "POST", body: {}, expected: 410 });

  const postNotice = (message, audience = "all") => request("/api/supreme/notifications", {
    method: "POST", cookie: supreme, body: { title: "Fixture notice", channel: "website", audience, message },
  });
  await postNotice("Old notice");
  const latest = (await postNotice("Current notice")).payload.notification;
  const visibleNotices = (await request("/api/public-notifications")).payload.notifications;
  assert.deepEqual(visibleNotices.map(notice => notice.message), ["Current notice"]);
  assert.equal((await request("/api/notifications", { cookie: customer })).payload.notifications[0].id, latest.id);
  const storedNotices = JSON.parse(await readFile(stateFile, "utf8")).notifications;
  assert.deepEqual(storedNotices.filter(notice => notice.channel === "website").map(notice => notice.id), [latest.id]);
  await postNotice("Customer notice", "customers");
  assert.deepEqual((await request("/api/public-notifications")).payload.notifications, []);
  assert.equal((await request("/api/notifications", { cookie: customer })).payload.notifications[0].message, "Customer notice");

  const { payload: { product } } = await request("/api/products", {
    method: "POST", cookie: admin, body: {
      name: "Fixture weighted item", tallyItemCode: "FIXTURE-WEIGHT", category: "Rice Group",
      price: 74.38, baseMrp: 74.38, costPrice: 55, stock: 32.375, unit: "kg",
      goniEnabled: true, goniSizeKg: 26, goniDiscountPercent: 5,
      packOptionsGrams: [250, 500, 1000], packPrices: { 250: 19, 500: 38, 1000: 74.38 },
    },
  });
  const getPublicItem = async () => (await request("/api/products")).payload.products.find(p => p.id === product.id);
  const before = await getPublicItem();
  assert.equal(before.price, 74.38);
  assert.equal(before.goniSizeKg, 26);
  assert.equal(before.customerGoniEnabled, true);
  assert.ok(before.goniPrice > 0);
  assert.notEqual(before.goniPrice / before.goniSizeKg, before.price);
  assert.equal(before.costPrice, undefined);
  await request(`/api/admin/products/${product.id}`, { cookie: customer, expected: 403 });
  assert.equal((await request(`/api/admin/products/${product.id}`, { cookie: admin })).payload.product.costPrice, 55);

  const { payload: policy } = await request("/api/checkout-policy");
  const checkout = {
    paymentMethod: "Cash", customerPhone: "9999901234",
    deliveryAddress: "Fixture address for local testing", deliveryArea: "Silvassa",
    deliveryWithinFiveKmConfirmed: true, policyAccepted: true, policyVersion: policy.version,
  };
  const zeroPrice = (await request("/api/products", {
    method: "POST", cookie: admin, body: {
      name: "Fixture unavailable price", tallyItemCode: "FIXTURE-ZERO", category: "Fixture",
      price: 0, stock: 2, unit: "Pcs",
    },
  })).payload.product;
  await request("/api/checkout", {
    method: "POST", cookie: customer, body: { ...checkout, items: [{ productId: zeroPrice.id, quantity: 1 }] }, expected: 409,
  });
  const purchase = { ...checkout, items: [{ productId: product.id, quantity: 1, packGrams: 250 }] };
  await request("/api/checkout", {
    method: "POST", cookie: customer, body: { ...purchase, items: [...purchase.items, ...purchase.items] }, expected: 400,
  });
  await request("/api/checkout", {
    method: "POST", cookie: customer, body: { ...purchase, items: [{ productId: product.id, quantity: 100, packGrams: 500 }] }, expected: 400,
  });
  const requestId = randomUUID();
  const sale = (await request("/api/checkout", { method: "POST", cookie: customer, body: purchase, requestId })).payload;
  assert.equal(sale.totalAmount, 19);
  assert.equal(sale.tallyStatus, "pending");
  const replay = (await request("/api/checkout", { method: "POST", cookie: customer, body: purchase, requestId })).payload;
  assert.equal(replay.orderId, sale.orderId);
  assert.equal(replay.replayed, true);
  assert.equal((await getPublicItem()).stock, 32.125);

  const original = (await request("/api/store-controls")).payload;
  await request("/api/store-controls/categories", {
    method: "PUT", cookie: customer, body: { revision: original.revision, goniCategories: { "Rice Group": false } }, expected: 403,
  });
  const hidden = (await request("/api/store-controls/categories", {
    method: "PUT", cookie: admin, body: { revision: original.revision, goniCategories: { "Rice Group": false } },
  })).payload;
  assert.equal((await getPublicItem()).customerGoniEnabled, false);
  await request("/api/checkout", {
    method: "POST", cookie: customer, body: { ...checkout, items: [{ productId: product.id, quantity: 1, packGrams: 26000 }] }, expected: 409,
  });
  await request("/api/store-controls/categories", {
    method: "PUT", cookie: admin, body: { revision: original.revision, goniCategories: {} }, expected: 409,
  });
  const featured = { ...hidden.featured, managed: true, entries: [
    { id: "fixture-slide", productId: product.id, enabled: true, seconds: 8, speech: "name", text: "" },
  ] };
  await request("/api/store-controls/featured", { method: "PUT", cookie: admin, body: { revision: hidden.revision, featured }, expected: 403 });
  const saved = (await request("/api/store-controls/featured", {
    method: "PUT", cookie: supreme, body: { revision: hidden.revision, featured },
  })).payload;
  await request("/api/admin/product-placement", { method: "PUT", cookie: admin, body: { productOrder: [product.id] } });
  assert.equal((await getPublicItem()).storefrontSequence, 0);

  await stop();
  await start();
  assert.deepEqual((await request("/api/store-controls")).payload, saved);
  assert.equal((await getPublicItem()).storefrontSequence, 0);
  const state = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(state.orders.length, 1);
  assert.equal(state.orders[0].id, sale.orderId);
  assert.equal(state.products.find(p => p.id === zeroPrice.id).stock, 2);

  const subgroups = ["Fixture active", "Fixture temporarily inactive"];
  const selectGroups = groups => request("/api/tally/codes", {
    method: "PUT", cookie: supreme, body: { rootGroup: "Fixture root", subgroups: groups },
  });
  const { payload: { codes } } = await selectGroups(subgroups);
  const inactiveCode = codes[1];
  await request("/api/admin/category-pack-options", {
    method: "PUT", cookie: admin, body: { packOptionMap: { [inactiveCode]: [250, 1000] } },
  });
  await request("/api/admin/category-button-images", {
    method: "PUT", cookie: admin, body: { imageMap: { [inactiveCode]: { imageUrl: "/fixture.png" } } },
  });

  await stop();
  const fixture = JSON.parse(await readFile(stateFile, "utf8"));
  const tallyItem = fixture.products.find(item => item.id === product.id);
  tallyItem.websiteCodes = [inactiveCode];
  await writeFile(stateFile, JSON.stringify(fixture), "utf8");
  await start();

  assert.equal((await getPublicItem()).id, product.id);
  assert.equal((await selectGroups([subgroups[0]])).payload.removedProductsCount, 1);
  assert.equal(await getPublicItem(), undefined);
  await request("/api/checkout", { method: "POST", cookie: customer, body: purchase, expected: 400 });
  const retained = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(retained.products.find(item => item.id === product.id).stock, 32.125);
  const restored = (await selectGroups(subgroups)).payload;
  assert.deepEqual(restored.packOptionMap[inactiveCode], [250, 1000]);
  assert.equal(restored.imageMap[inactiveCode].imageUrl, "/fixture.png");
  assert.equal((await getPublicItem()).storefrontSequence, 0);
});
