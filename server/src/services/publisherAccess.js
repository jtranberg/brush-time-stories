import Admin from "../models/Admin.js";
import Story from "../models/Story.js";

// Existing accounts predate these fields. Never infer permission from a billing plan.
export const enabled = { accessState: { $in: [null, "enabled"] } };
export const isEnabled = account => (account.accessState ?? "enabled") === "enabled";
export const revision = version => version ? version : { $in: [null, 0] };

const transitions = new Map([
  ["suspend", ["enabled", false, "suspended", "Access suspended"]],
  ["reinstate", ["suspended", false, "enabled", "Access reinstated"]],
  ["cancel", ["enabled", true, "cancelled", "Invitation cancelled"]],
  ["revoke", [["enabled", "suspended"], false, "revoked", "Access revoked"]],
]);

export async function changeAccess(req, res) {
  const { action, email, version, confirm } = req.body || {};
  const transition = transitions.get(action);
  if (!transition || typeof email !== "string" || !email.trim() ||
      !Number.isSafeInteger(version) || version < 0 ||
      (action === "revoke" && confirm !== email)) {
    return res.status(400).json({ message: "Check the publisher, action and confirmation." });
  }
  const [from, pending, to, label] = transition;
  const states = [from].flat();
  if (states.includes("enabled")) states.push(null);
  const result = await Admin.db.transaction(async session => {
    const publisher = await Admin.findOneAndUpdate({
      email: email.trim().toLowerCase(), role: "PUBLISHER",
      accessVersion: revision(version), accessState: { $in: states },
      pendingInvite: pending ? true : { $ne: true },
    }, {
      $set: { accessState: to, pendingInvite: false },
      $inc: { accessVersion: 1 },
      $unset: { linkDigest: 1, linkExpiry: 1 },
      $push: { activity: { $each: [{ action: label, actor: "Admin", at: new Date() }], $slice: -15 } },
    }, { session, returnDocument: "after" });
    if (!publisher) return null;
    if (action !== "revoke") return { message: label + "." };
    // An ownerless book is managed by admins and can be assigned again.
    const { modifiedCount } = await Story.updateMany({ owner: publisher._id },
      { $unset: { owner: 1 } }, { session });
    return { message: label + ". Books returned to administration: " + modifiedCount + "." };
  });
  if (!result) return res.status(409).json({ message: "Publisher status changed. Refresh and check again." });
  return res.json(result);
}

// Serialize new ownership with access changes, including long-running PDF imports.
export async function withPublisher(account, write) {
  if (account.role === "ADMIN") return write(null);
  return Admin.db.transaction(async session => {
    const lock = await Admin.updateOne({
      _id: account._id, role: "PUBLISHER", ...enabled, pendingInvite: { $ne: true },
      accessVersion: revision(account.accessVersion),
    }, { $inc: { ownershipVersion: 1 } }, { session });
    if (!lock.matchedCount) return null;
    return write(session);
  });
}
