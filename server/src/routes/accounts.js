import { notifyActivation } from "../services/activationNotice.js";
import { randomBytes, createHash } from "node:crypto";
import { enabled, changeAccess, isEnabled, revision } from "../services/publisherAccess.js";
import { publishers, recordActivity } from "../services/publishers.js";
import express from "express";
import User from "../models/User.js";
import Admin from "../models/Admin.js";
import { requireStaff, onlyAdmin } from "../middleware/access.js";
import { hashPassword } from "../utils/auth.js";

const router = express.Router();
const digest = value => createHash("sha256").update(value).digest("hex");
const normalize = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const valid = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const counts = new Map();
function limited(key, max) {
  const count = (counts.get(key) || 0) + 1;
  if (count === 1) setTimeout(() => counts.delete(key), 900000).unref();
  counts.set(key, count);
  return count > max;
}

export function throttle(req, res, next) {
  const group = req.baseUrl + req.path;
  if (limited(group + ":ip:" + req.ip, 100) ||
      limited(group + ":key:" + digest(normalize(req.body?.email) || String(req.body?.token || "")), 10)) {
    return res.status(429).json({ message: "Please wait 15 minutes before trying again." });
  }
  next();
}

function configured() {
  return process.env.RESEND_API_KEY && process.env.MAIL_FROM &&
    /^https:\/\/[a-z0-9.-]+$/i.test(process.env.PUBLIC_APP_URL || "");
}

async function issue(Model, account, invite) {
  const token = randomBytes(32).toString("hex");
  const minutes = invite ? 1440 : 20;
  const staff = Model === Admin;
  const link = process.env.PUBLIC_APP_URL + "/reset-password#" +
    new URLSearchParams({ token, kind: staff ? "staff" : "reader", mode: invite ? "invite" : "reset" });
  const linkDigest = digest(token);
  const result = await Model.updateOne({
    ...(Model === Admin ? { ...enabled, accessVersion: revision(account.accessVersion) } : {}),
    _id: account._id, passwordHash: account.passwordHash,
    pendingInvite: invite ? true : { $ne: true },
  }, { $set: { linkDigest, linkExpiry: new Date(Date.now() + minutes * 60000) } });
  if (!result.matchedCount) throw new Error("Account state changed");
  const subject = invite ? "Set up your BrushTime publisher account" :
    "Reset your BrushTime " + (staff ? "publisher or administrator" : "reader") + " password";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [account.email], subject,
        text: subject + "\n\n" + link + "\n\nThis private link works once and expires in " +
          (invite ? "24 hours." : "20 minutes.") + " If unexpected, ignore this email. Do not forward the link." }),
    });
    if (!response.ok) throw new Error("Mail rejected");
  } catch {
    await Model.updateOne({ _id: account._id, linkDigest }, { $unset: { linkDigest: 1, linkExpiry: 1 } });
    throw new Error("Mail delivery failed");
  }
}

router.post("/publisher-access", requireStaff, onlyAdmin, changeAccess);
router.get("/publishers", requireStaff, onlyAdmin, publishers);

router.post("/invite", requireStaff, onlyAdmin, throttle, async (req, res) => {
  if (!configured()) return res.status(503).json({ message: "Configure email delivery first." });
  const email = normalize(req.body?.email);
  if (!valid(email)) return res.sendStatus(400);
  let account = await Admin.findOne({ email });
  if (account?.accessState === "cancelled" && account.role === "PUBLISHER" && req.body.reinvite === true) {
    const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
    account = await Admin.findOneAndUpdate({ _id: account._id, role: "PUBLISHER", accessState: "cancelled" },
      { $set: { accessState: "enabled", pendingInvite: true, passwordHash }, $inc: { accessVersion: 1 } }, { returnDocument: "after" });
    if (!account) return res.status(409).json({ message: "Refresh publisher status." });
  }
  if (account && !isEnabled(account)) return res.status(409).json({ message: "Access disabled. Check the Publishers panel." });
  if (account && (!account.pendingInvite || account.role !== "PUBLISHER")) {
    return res.status(409).json({ message: "Staff account already active. Use password recovery." });
  }
  const resend = Boolean(account);
  if (!account) account = await Admin.create({ email, role: "PUBLISHER", pendingInvite: true,
    passwordHash: await hashPassword(randomBytes(32).toString("hex")) });
  await issue(Admin, account, true);
  await recordActivity(account._id, resend ? "Invitation resent" : "Invitation sent", "Admin");
  res.json({ message: "Publisher invitation sent. It expires in 24 hours." });
});

router.post("/forgot-password", throttle, (req, res) => {
  if (!configured()) return res.status(503).json({ message: "Email recovery is not configured." });
  const email = normalize(req.body?.email);
  const Model = req.body?.kind === "staff" ? Admin : User;
  res.status(202).json({ message: "If an active account matches, check your email for a 20-minute link." });
  if (!valid(email) || limited("mail:" + Model.modelName + digest(email), 3)) return;
  Model.findOne({ email, ...(Model === Admin ? enabled : {}), pendingInvite: { $ne: true } })
    .then(account => account && issue(Model, account, false))
    .catch(() => console.error("Password recovery delivery failed"));
});

router.post("/reset-password", throttle, async (req, res) => {
  const { token, password, kind, mode } = req.body || {};
  const Model = kind === "staff" ? Admin : User;
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ message: "Choose at least 12 characters and at most 72 UTF-8 bytes." });
  const invalid = () => res.status(400).json({ message: "Invalid or expired link. Request a new one." });
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return invalid();
  const match = { ...(Model === Admin ? enabled : {}), linkDigest: digest(token), pendingInvite: mode === "invite" ? true : { $ne: true } };
  if (!await Model.exists({ ...match, linkExpiry: { $gt: new Date() } })) return invalid();
  const passwordHash = await hashPassword(password);
  const acceptedAt = new Date();
  const updated = await Model.findOneAndUpdate({ ...match, linkExpiry: { $gt: new Date() } },
    { $set: { passwordHash, passwordChangedAt: acceptedAt, pendingInvite: false },
      $unset: { linkDigest: 1, linkExpiry: 1 } });
  if (!updated) return invalid();
  if (mode === "invite" && Model === Admin && updated.role === "PUBLISHER") {
    await recordActivity(updated._id, "Invitation accepted", "Publisher");
    void notifyActivation(updated.email, acceptedAt);
  }
  res.json({ message: "Password saved. Sign in with your new password." });
});
export default router;
