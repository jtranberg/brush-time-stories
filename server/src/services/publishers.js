import Admin from "../models/Admin.js";
import Story from "../models/Story.js";

// A short display history, not a security audit trail. Never store request bodies.
export async function recordActivity(id, action, actor, title) {
  if (!id) return;
  try {
    await Admin.updateOne({ _id: id, role: "PUBLISHER" }, {
      $push: { activity: { $each: [{ action, actor, title, at: new Date() }], $slice: -15 } },
    });
  } catch {
    console.warn("Publisher activity could not be recorded");
  }
}

export async function publishers(req, res) {
  const accounts = await Admin.find({ role: "PUBLISHER" })
    .select("email pendingInvite accessState accessVersion +linkExpiry +activity").sort({ email: 1 }).lean();
  const books = await Story.find({ owner: { $in: accounts.map(a => a._id) } })
    .select("owner title status").sort({ title: 1 }).lean();
  const grouped = new Map();
  for (const book of books) {
    const key = String(book.owner);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({ title: book.title, status: book.status });
  }
  res.json({ publishers: accounts.map(account => ({
    email: account.email,
    version: account.accessVersion ?? 0,
    status: ({ suspended: "Suspended", revoked: "Revoked", cancelled: "Cancelled" })[account.accessState] ||
      (!account.pendingInvite ? "Active" : account.linkExpiry > new Date() ? "Pending" : "Expired"),
    books: grouped.get(String(account._id)) || [],
    activity: (account.activity || []).slice().reverse().map(({ action, actor, title, at }) =>
      ({ action, actor, title, at })),
  })) });
}
