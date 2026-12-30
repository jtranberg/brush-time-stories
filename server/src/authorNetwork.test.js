import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-for-author-network-only";
const { app } = await import("./server.js");
const { default: Author } = await import("./models/Author.js");
const { default: User } = await import("./models/User.js");
const { default: Story } = await import("./models/Story.js");
const { default: Admin } = await import("./models/Admin.js");
const { createAdminToken, createUserToken } = await import("./utils/auth.js");

test("author network: private and idempotent favourites, published visibility, staff permissions", async t => {
  const oid = () => new mongoose.Types.ObjectId().toString();
  const author = { _id: oid(), name: "Robert Haugen" };
  const unpublished = { _id: oid(), name: "Unpublished Author" };
  const reader = { _id: oid(), likedAuthors: [] };
  const second = { _id: oid(), likedAuthors: [] };
  const admin = { _id: oid(), role: "ADMIN" };
  const publisher = { _id: oid(), role: "PUBLISHER" };
  const users = [reader, second];
  const authors = [author, unpublished];
  const story = { storyId: "book", owner: publisher._id, status: "published", author: author._id };
  t.mock.method(User, "findById", async id => users.find(u => u._id === id));
  t.mock.method(Admin, "findById", async id => [admin, publisher].find(u => u._id === id));
  t.mock.method(Author, "find", query => ({ sort: () => ({ lean: async () => authors.filter(a => !query || query._id.$in.includes(a._id)) }) }));
  t.mock.method(Author, "exists", async query => authors.some(a => a._id === query._id));
  t.mock.method(Author, "create", async data => {
    const row = { _id: oid(), ...data };
    authors.push(row);
    return row;
  });
  t.mock.method(Story, "distinct", async (field, q) => {
    assert.equal(field, "author");
    assert.equal(q.status, "published");
    return story.status === "published" && story.author ? [story.author] : [];
  });
  t.mock.method(Story, "exists", async q => story.author === q.author && story.status === q.status);
  t.mock.method(Story, "updateOne", async (q, update) => {
    if (q.storyId !== story.storyId) return { matchedCount: 0 };
    Object.assign(story, update.$set);
    return { matchedCount: 1 };
  });
  t.mock.method(User, "updateOne", async (q, update) => {
    const target = users.find(u => u._id === q._id);
    if (!target) return { matchedCount: 0 };
    if (update.$addToSet) target.likedAuthors = [...new Set([...target.likedAuthors, update.$addToSet.likedAuthors])];
    if (update.$pull) target.likedAuthors = target.likedAuthors.filter(x => x !== update.$pull.likedAuthors);
    return { matchedCount: 1 };
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const call = (route, token, method = "GET", data) => fetch("http://127.0.0.1:" + server.address().port + "/api/network/" + route, {
    method, headers: { Authorization: token ? "Bearer " + token : "", "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const rt = createUserToken(reader);
  const st = createUserToken(second);
  const at = createAdminToken(admin);
  const pt = createAdminToken(publisher);
  const like = "authors/" + author._id + "/like";
  assert.equal((await call("authors")).status, 401);
  assert.equal((await call(like, null, "PUT", { liked: true })).status, 401);
  assert.equal((await call("admin/authors", pt)).status, 403);
  assert.equal((await call("admin/authors", rt)).status, 401);
  assert.equal((await call("admin/authors", pt, "POST", { name: "Other" })).status, 403);
  assert.equal((await call("admin/stories/book/author", pt, "PUT", { authorId: author._id })).status, 403);
  assert.deepEqual((await (await call("authors", rt)).json()).authors, [{ id: author._id, name: author.name, liked: false }]);
  assert.equal((await call("authors/" + unpublished._id + "/like", rt, "PUT", { liked: true })).status, 404);
  assert.equal((await call("authors/not-an-id/like", rt, "PUT", { liked: true })).status, 400);
  assert.equal((await call(like, rt, "PUT", { liked: "true" })).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await call(like, rt, "PUT", { liked: true, userId: second._id })).status, 200);
  assert.deepEqual(reader.likedAuthors, [author._id]);
  assert.deepEqual(second.likedAuthors, []);
  assert.equal((await (await call("authors", rt)).json()).authors[0].liked, true);
  assert.equal((await (await call("authors", st)).json()).authors[0].liked, false);
  story.status = "draft";
  assert.equal((await (await call("authors", st)).json()).authors.length, 0);
  assert.equal((await (await call("authors", rt)).json()).authors[0].liked, true);
  assert.equal((await call(like, rt, "PUT", { liked: false })).status, 200);
  assert.equal((await (await call("authors", rt)).json()).authors.length, 0);
  assert.equal((await call("admin/authors", at, "POST", { name: "   " })).status, 400);
  const newAuthor = (await (await call("admin/authors", at, "POST", { name: "  Another   Author " })).json()).author;
  assert.equal(newAuthor.name, "Another Author");
  assert.equal((await call("admin/stories/book/author", at, "PUT", { authorId: newAuthor.id })).status, 200);
  assert.equal(story.author, newAuthor.id);
  assert.equal(story.status, "draft");
  assert.equal(story.owner, publisher._id);
  assert.equal((await call("admin/stories/book/author", at, "PUT", { authorId: null })).status, 200);
  assert.equal(story.author, null);
});
