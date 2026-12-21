// Optional integration suite. Only use a temporary local replica set.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";

const uri = process.env.BRUSH_TEST_REPLICA;
test("publisher lifecycle using a disposable MongoDB database", { skip: !uri }, async t => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[\w-]+$/);
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.PUBLIC_APP_URL = "https://example.test";
  process.env.MAIL_FROM = "test@example.test";
  process.env.RESEND_API_KEY = "test";
  const { app } = await import("./server.js");
  const { default: Admin } = await import("./models/Admin.js");
  const { default: User } = await import("./models/User.js");
  const { default: Story } = await import("./models/Story.js");
  const { createAdminToken, createUserToken, hashPassword } = await import("./utils/auth.js");
  const dbName = "brush_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([Admin.init(), Story.init(), User.init()]);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const request = globalThis.fetch;
  process.env.ADMIN_NOTIFY_EMAIL = "owner@example.test";
  const notices = [];
  const mail = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    const message = JSON.parse(options.body);
    if (message.to[0] === "owner@example.test") {
      notices.push(message);
      throw new Error("Simulated provider outage");
    }
    mail.push(Object.fromEntries(new URLSearchParams(new URL(JSON.parse(options.body).text.split("\n")[2]).hash.slice(1))));
    return { ok: true };
  });
  const call = (route, token, data) => request("http://127.0.0.1:" + server.address().port + "/api/" + route, {
    method: data ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(data),
  });
  const email = "publisher@example.test";
  const password = randomUUID();
  const passwordHash = await hashPassword(password);
  const root = await Admin.create({ email: "admin@example.test", passwordHash });
  const admin = createAdminToken(root);
  // Simulate an account created before access fields existed.
  const { insertedId } = await Admin.collection.insertOne({ email, passwordHash, role: "PUBLISHER" });
  const staff = createAdminToken(await Admin.findById(insertedId));
  const user = createUserToken(await User.create({ email, passwordHash, subscriptionStatus: "active" }));
  const create = (storyId, status, owner) => Story.create({
    storyId, title: storyId, originalName: "x.pdf", pageCount: 1, owner, status,
  });
  await create("example", "published", insertedId);
  await create("private", "draft", insertedId);
  await create("other", "draft", root._id);
  const change = (action, version, target = email, confirm) =>
    call("accounts/publisher-access", admin, { email: target, action, version, confirm });
  const signIn = () => call("admin/auth/login", "", { email, password });
  const panel = async () => (await (await call("accounts/publishers", admin)).json()).publishers;
  const redeem = data => call("accounts/reset-password", "", { ...data, password });
  await t.test("suspension blocks login, recovery and allocation without changing reader access", async () => {
    assert.equal((await change("suspend", 0, root.email)).status, 409);
    assert.equal((await call("admin/auth/me", staff)).status, 200);
    await call("accounts/forgot-password", "", { kind: "staff", email });
    for (let n = 0; n < 40 && !mail.length; n++) await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(mail.length, 1);
    assert.equal((await change("suspend", 0)).status, 200);
    assert.equal((await redeem(mail[0])).status, 400);
    assert.equal((await signIn()).status, 401);
    assert.equal((await call("admin/auth/me", staff)).status, 401);
    assert.equal((await call("stories/other/assign", admin, { email })).status, 409);
    assert.equal((await call("stories", user)).status, 200);
    const row = (await panel())[0];
    assert.equal(row.status, "Suspended");
    assert.equal(row.books.length, 2);
    assert.equal(row.activity[0].action, "Access suspended");
  });
  await t.test("reinstatement requires fresh login and rejects stale actions", async () => {
    assert.equal((await change("reinstate", 1)).status, 200);
    assert.equal((await change("suspend", 0)).status, 409);
    assert.equal((await call("admin/auth/me", staff)).status, 401);
    assert.equal((await signIn()).status, 200);
  });
  await t.test("revocation rolls back on failure and preserves titles and visibility on success", async () => {
    assert.equal((await change("revoke", 2)).status, 400);
    const injected = t.mock.method(Story, "updateMany", async () => { throw new Error("Simulated transfer failure"); });
    const quiet = t.mock.method(console, "error", () => {});
    assert.equal((await change("revoke", 2, email, email)).status, 500);
    injected.mock.restore();
    quiet.mock.restore();
    assert.equal((await panel())[0].status, "Active");
    assert.equal((await change("revoke", 2, email, email)).status, 200);
    assert.equal((await change("reinstate", 3)).status, 409);
    assert.equal((await signIn()).status, 401);
    assert.equal((await panel())[0].books.length, 0);
    assert.equal(await Story.countDocuments({ owner: null }), 2);
    assert.equal(await Story.countDocuments({ owner: root._id }), 1);
    assert.equal((await (await call("stories", user)).json()).stories.length, 1);
    assert.equal((await User.findOne({ email })).subscriptionStatus, "active");
  });
  await t.test("cancelled links stay dead after an explicit new invitation", async () => {
    const target = "pending@example.test";
    const invite = reinvite => call("accounts/invite", admin, { email: target, reinvite });
    assert.equal((await invite(false)).status, 200);
    const old = mail.at(-1);
    assert.equal((await change("cancel", 0, target)).status, 200);
    assert.equal((await redeem(old)).status, 400);
    assert.equal((await invite(false)).status, 409);
    assert.equal((await invite(true)).status, 200);
    assert.equal((await redeem(old)).status, 400);
    assert.equal(notices.length, 0);
    const warnings = t.mock.method(console, "warn", () => {});
    assert.equal((await redeem(mail.at(-1))).status, 200);
    assert.equal(notices.length, 1);
    assert.ok(notices[0].text.includes(target));
    assert.ok(warnings.mock.callCount() > 0);
    warnings.mock.restore();
    assert.equal((await call("stories/other/assign", admin, { email: target })).status, 204);
  });
});
