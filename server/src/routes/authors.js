import express from "express";
import mongoose from "mongoose";
import Author from "../models/Author.js";
import Story from "../models/Story.js";
import User from "../models/User.js";
import requireUser from "../middleware/requireUser.js";
import { onlyAdmin, requireStaff } from "../middleware/access.js";

const router = express.Router();
const validId = id => typeof id === "string" && mongoose.isObjectIdOrHexString(id);
const publicAuthor = author => ({ id: String(author._id), name: author.name });
const cleanName = name => typeof name === "string" ? name.normalize("NFKC").trim().replace(/\s+/g, " ") : "";

router.get("/authors", requireUser, async (req, res) => {
  const ids = await Story.distinct("author", { status: "published", author: { $ne: null } });
  const liked = new Set((req.user.likedAuthors || []).map(String));
  const authors = await Author.find({ _id: { $in: [...new Set([...ids.map(String), ...liked])] } }).sort({ name: 1 }).lean();
  res.json({ authors: authors.map(author => ({ ...publicAuthor(author), liked: liked.has(String(author._id)) })) });
});

router.put("/authors/:id/like", requireUser, async (req, res) => {
  const { id } = req.params;
  const { liked } = req.body || {};
  if (!validId(id) || typeof liked !== "boolean") return res.status(400).json({ message: "Invalid author or like." });
  // Unliking is allowed even if all of the author's books have been unpublished.
  if (liked && (!await Author.exists({ _id: id }) || !await Story.exists({ author: id, status: "published" }))) {
    return res.status(404).json({ message: "Author is not available." });
  }
  const result = await User.updateOne({ _id: req.user._id }, liked
    ? { $addToSet: { likedAuthors: id } }
    : { $pull: { likedAuthors: id } });
  if (!result.matchedCount) return res.sendStatus(401);
  res.json({ liked });
});

// Author identity is independent of publisher ownership. Only administrators
// can create or assign authors; existing story and publisher controls are unchanged.
router.get("/admin/authors", requireStaff, onlyAdmin, async (req, res) => {
  const authors = await Author.find().sort({ name: 1 }).lean();
  res.json({ authors: authors.map(publicAuthor) });
});

router.post("/admin/authors", requireStaff, onlyAdmin, async (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name || name.length > 120 || /[\p{Cc}\p{Cf}]/u.test(name)) {
    return res.status(400).json({ message: "Enter an author name of 1–120 characters." });
  }
  try {
    const author = await Author.create({ name, nameKey: name.toLowerCase() });
    res.status(201).json({ author: publicAuthor(author) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "That author already exists. Select the existing record." });
    throw error;
  }
});

router.put("/admin/stories/:storyId/author", requireStaff, onlyAdmin, async (req, res) => {
  const { authorId } = req.body || {};
  if (authorId !== null && !validId(authorId)) return res.status(400).json({ message: "Invalid author." });
  if (authorId !== null && !await Author.exists({ _id: authorId })) return res.status(404).json({ message: "Author not found." });
  const result = await Story.updateOne({ storyId: req.params.storyId }, { $set: { author: authorId } });
  if (!result.matchedCount) return res.status(404).json({ message: "Story not found." });
  res.json({ authorId });
});

export default router;
