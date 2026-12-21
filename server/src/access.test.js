import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PUBLIC_APP_URL = "https://example.test";
process.env.MAIL_FROM = "test@example.test";
process.env.RESEND_API_KEY = "test";
const { app } = await import("./server.js");
const { default: Admin } = await import("./models/Admin.js");
const { default: User } = await import("./models/User.js");
const { default: Story } = await import("./models/Story.js");
const { createAdminToken, createUserToken } = await import("./utils/auth.js");
const { r2 } = await import("./services/r2Client.js");

test("local role, ownership and recovery flows with simulated storage and email", async t => {
  t.mock.method(Admin.db, "transaction", async callback => callback(null));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const local = "http://127.0.0.1:" + server.address().port + "/api/";
  const request = globalThis.fetch;
  const call = async (route, token, method = "GET", body) => request(local + route, {
    method, headers: { Authorization: token ? "Bearer " + token : "", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const staff = [{ _id: "a", role: "ADMIN" }, { _id: "b", role: "PUBLISHER" }];
  const user = { _id: "r", email: "reader@example.test" };
  const [admin, other] = staff.map(createAdminToken);
  const reader = createUserToken(user);
  const book = { storyId: "fixture-" + randomBytes(16).toString("hex"), pages: [{ id: 1, text: "Hello" }], status: "draft" };
  const path = "stories/" + book.storyId;
  process.env.ADMIN_NOTIFY_EMAIL = "owner@example.test";
  const notices = [];
  const mail = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    const message = JSON.parse(options.body);
    if (message.to[0] === "owner@example.test") {
      notices.push(message);
      return { ok: true };
    }
    mail.push(new URL(JSON.parse(options.body).text.split("\n")[2]));
    return { ok: true };
  });
  t.mock.method(Admin, "findById", async id => staff.find(x => x._id === id));
  t.mock.method(User, "findById", async () => user);
  t.mock.method(Admin, "create", async data => {
    const entry = { ...data, _id: "p" };
    staff.push(entry);
    return entry;
  });
  for (const [Model, rows] of [[Admin, staff], [User, [user]]]) {
    const link = q => rows.find(x => x.linkDigest === q.linkDigest && x.linkExpiry > q.linkExpiry.$gt);
    t.mock.method(Model, "findOne", async q => rows.find(x => x.email === q.email && (!q.pendingInvite || !x.pendingInvite)));
    t.mock.method(Model, "updateOne", async (q, change) => {
      if (change.$push) {
        const target = rows.find(x => x._id === q._id);
        target.activity = [...(target.activity || []), ...change.$push.activity.$each].slice(-15);
      }
      Object.assign(rows.find(x => x._id === q._id), change.$set);
      return { matchedCount: 1 };
    });
    t.mock.method(Model, "exists", async q => Boolean(link(q)));
    t.mock.method(Model, "findOneAndUpdate", async (q, change) => {
      const item = link(q);
      if (!item) return null;
      delete item.linkDigest;
      return Object.assign(item, change.$set);
    });
  }
  const matches = q => (!q.owner || q.owner === book.owner) && (!q.status || q.status === book.status) &&
    (!q.$or || q.$or.some(x => x.owner == book.owner));
  const query = values => ({ select: () => ({ sort: () => ({ lean: async () => values }) }) });
  t.mock.method(Admin, "find", q => query(staff.filter(x => x.role === q.role)));
  t.mock.method(Story, "find", q => q.owner?.$in ? query(q.owner.$in.includes(book.owner) ? [book] : []) : ({ sort: () => ({ lean: async () => matches(q) ? [book] : [] }) }));
  t.mock.method(Story, "findOne", q => ({ lean: async () => matches(q) ? book : null }));
  t.mock.method(Story, "findOneAndUpdate", async (q, change) => matches(q) ? Object.assign(book, change.$set) : null);
  t.mock.method(Story, "deleteOne", async q => assert.ok(matches(q)));
  const storage = t.mock.method(r2, "send", async () => ({ Contents: [] }));
  const email = "author@example.test";
  const list = async (token, view = "") => (await (await call("stories" + view, token)).json()).stories;
  const reset = data => call("accounts/reset-password", null, "POST", data);
  const password = "test-only-passphrase";
  await t.test("anonymous and reader restrictions", async () => {
    assert.equal((await call("stories")).status, 401);
    assert.equal((await call(path + "/pages/1/image")).status, 401);
    assert.equal((await call("stories/upload", reader, "POST")).status, 401);
    assert.equal((await call(path, reader, "DELETE")).status, 401);
    assert.deepEqual(await list(reader), []);
  });
  const directory = async () => (await (await call("accounts/publishers", admin)).json()).publishers;
  await t.test("publisher panel is administrator only", async () => {
    for (const token of [null, reader, other]) {
      assert.ok([401, 403].includes((await call("accounts/publishers", token)).status));
      assert.ok([401, 403].includes((await call("accounts/publisher-access", token, "POST",
        { email, action: "suspend", version: 0 })).status));
    }
    assert.equal((await directory()).length, 1);
  });
  await t.test("only admin invites and invitation works once", async () => {
    const invite = token => call("accounts/invite", token, "POST", { email });
    assert.equal((await invite(other)).status, 403);
    assert.equal((await invite(admin)).status, 200);
    const pending = (await directory()).find(x => x.email === email);
    assert.equal(pending.status, "Pending");
    assert.deepEqual(Object.keys(pending).sort(), ["activity", "books", "email", "status", "version"]);
    assert.equal((await call(path + "/assign", admin, "POST", { email })).status, 409);
    assert.equal((await call(path + "/assign", admin, "POST", { email: "unknown@example.test" })).status, 404);
    const first = { ...Object.fromEntries(new URLSearchParams(mail[0].hash.slice(1))), password };
    assert.equal((await invite(admin)).status, 200);
    assert.equal((await reset(first)).status, 400);
    const data = { ...Object.fromEntries(new URLSearchParams(mail[1].hash.slice(1))), password };
    assert.equal((await reset({ ...data, kind: "reader" })).status, 400);
    assert.equal(notices.length, 0);
    assert.equal((await reset(data)).status, 200);
    assert.equal((await reset(data)).status, 400);
    assert.equal(notices.length, 1);
    assert.deepEqual(notices[0].to, ["owner@example.test"]);
    assert.ok(notices[0].text.includes(email));
    assert.match(notices[0].text, /Status: Active/);
    assert.ok(!JSON.stringify(notices).includes(data.token));
    assert.ok(!JSON.stringify(notices).includes(password));
  });
  const login = await call("admin/auth/login", null, "POST", { email, password });
  assert.equal(login.status, 200);
  const publisher = (await login.json()).token;
  await t.test("assign once, isolate drafts, publish and unpublish", async () => {
    const assign = token => call(path + "/assign", token, "POST", { email });
    assert.equal((await assign(other)).status, 403);
    assert.equal((await assign(admin)).status, 204);
    assert.equal((await assign(admin)).status, 409);
    const row = (await directory()).find(x => x.email === email);
    assert.equal(row.status, "Active");
    assert.equal(row.books.length, 1);
    assert.deepEqual(row.activity.map(x => x.action), ["Book assigned", "Signed in", "Invitation accepted", "Invitation resent", "Invitation sent"]);
    assert.equal((await list(publisher, "?view=staff")).length, 1);
    assert.deepEqual(await list(other, "?view=staff"), []);
    assert.equal((await call(path + "/pages/1/image?view=staff", other)).status, 404);
    assert.equal((await call(path, other, "PATCH", { status: "published" })).status, 404);
    assert.equal((await call(path, other, "DELETE")).status, 404);
    assert.equal(storage.mock.callCount(), 0);
    assert.equal((await call(path, publisher, "PATCH", { status: "published" })).status, 204);
    assert.equal((await list(reader)).length, 1);
    assert.equal((await call(path, publisher, "PATCH", { status: "draft" })).status, 204);
    assert.deepEqual(await list(reader), []);
    assert.equal((await call(path, publisher, "DELETE")).status, 200);
  });
  await t.test("publisher recovery expires and revokes the old login", async () => {
    const recover = () => call("accounts/forgot-password", null, "POST", { email, kind: "staff" });
    const data = () => ({ ...Object.fromEntries(new URLSearchParams(mail.at(-1).hash.slice(1))), password });
    await recover();
    staff.at(-1).linkExpiry = new Date(0);
    assert.equal((await reset(data())).status, 400);
    await recover();
    assert.equal((await reset(data())).status, 200);
    assert.equal((await call("stories?view=staff", publisher)).status, 401);
    assert.equal((await call("admin/auth/login", null, "POST", { email, password })).status, 200);
  });
  await t.test("reader reset hides account presence and invalidates previous sessions", async () => {
    const forgot = email => call("accounts/forgot-password", null, "POST", { email });
    assert.equal(await (await forgot("missing@example.test")).text(), await (await forgot(user.email)).text());
    const data = { ...Object.fromEntries(new URLSearchParams(mail.at(-1).hash.slice(1))), password };
    assert.equal((await reset({ ...data, kind: "staff" })).status, 400);
    assert.equal((await reset(data)).status, 200);
    assert.equal(notices.length, 1);
    assert.equal((await call("stories", reader)).status, 401);
    assert.equal((await reset(data)).status, 400);
  });
});
