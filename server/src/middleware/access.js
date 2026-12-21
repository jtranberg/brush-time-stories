import requireUser from "./requireUser.js";
import requireStaff from "./requireAdmin.js";
export { requireStaff };

export function onlyAdmin(req, res, next) {
  if (req.admin?.role !== "ADMIN") return res.sendStatus(403);
  return next();
}

export function readStory(req, res, next) {
  // A client may request the staff view, but it must present a staff credential.
  return req.query.view === "staff"
    ? requireStaff(req, res, next)
    : requireUser(req, res, next);
}

export function visibility(req) {
  if (req.admin?.role === "ADMIN") return {};
  if (req.admin?.role === "PUBLISHER") return { owner: req.admin._id };
  if (req.user) return { status: "published" };
  throw new Error("Missing story identity");
}
