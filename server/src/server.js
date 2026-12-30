/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */
import "dotenv/config";
import cors from "cors";
import express from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

import { processPdf } from "./services/pdfProcessor.js";
import { extractPdfText } from "./services/textExtractor.js";
import { isEnabled, withPublisher } from "./services/publisherAccess.js";
import { recordActivity } from "./services/publishers.js";
import Admin from "./models/Admin.js";
import Story from "./models/Story.js";

import {
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

import { r2, R2_BUCKET_NAME } from "./services/r2Client.js";

import { randomUUID } from "node:crypto";
import { requireStaff, onlyAdmin, readStory, visibility } from "./middleware/access.js";
import accounts, { throttle } from "./routes/accounts.js";
import adminAuthRoutes from "./routes/adminAuthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import authorRoutes from "./routes/authors.js";

const app = express();
const PORT = process.env.PORT || 5050;

const MONGODB_URI = process.env.MONGODB_URI;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* =========================================================
   DIRECTORIES
   ========================================================= */

const uploadDirectory = path.join(__dirname, "..", "uploads");

const processedDirectory = path.join(__dirname, "..", "processed");

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, {
    recursive: true,
  });
}

if (!fs.existsSync(processedDirectory)) {
  fs.mkdirSync(processedDirectory, {
    recursive: true,
  });
}

/* =========================================================
   MIDDLEWARE
   ========================================================= */

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "https://brush-time-stories.netlify.app",
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
  }),
);

app.use(express.json());

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
app.use(["/api/auth/login", "/api/admin/auth/login", "/api/auth/register"], throttle);
app.use("/api/accounts", accounts);
app.use("/api/admin/auth", adminAuthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/network", authorRoutes);

/* =========================================================
   MULTER STORAGE
   ========================================================= */

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (req, file, callback) => {
    const timestamp = randomUUID();

    const safeName = file.originalname
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9.-]/g, "")
      .toLowerCase();

    callback(null, `${timestamp}-${safeName}`);
  },
});

const upload = multer({
  storage,

  limits: {
    fileSize: 100 * 1024 * 1024,
  },

  fileFilter: (req, file, callback) => {
    if (file.mimetype !== "application/pdf") {
      return callback(new Error("Only PDF files are allowed."));
    }

    callback(null, true);
  },
});

/* =========================================================
   HEALTH
   ========================================================= */

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "BrushTime Stories Upload Service",
  });
});

app.post(
  "/api/stories/upload",
  requireStaff,
  upload.single("story"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No PDF was uploaded.",
        });
      }

      const storyId = path
        .parse(req.file.filename)
        .name.replace(/[^a-zA-Z0-9-_]/g, "-");

      const storyOutputDirectory = path.join(processedDirectory, storyId);

      console.log(`Uploaded story: ${req.file.originalname}`);

      console.log(`Story ID: ${storyId}`);

      /* -----------------------------------------------------
         CONVERT PDF PAGES TO IMAGES
         ----------------------------------------------------- */

      const processedStory = await processPdf({
        pdfPath: req.file.path,
        outputDirectory: storyOutputDirectory,
        storyId,
      });

      /* -----------------------------------------------------
         EXTRACT TEXT FROM PDF PAGES
         ----------------------------------------------------- */

      console.log("Extracting story text...");

      const extractedPages = await extractPdfText(req.file.path);

      console.log(`Extracted text from ${extractedPages.length} pages`);

      /* -----------------------------------------------------
         MERGE IMAGE + TEXT DATA
         ----------------------------------------------------- */

      const storyPages = processedStory.pages.map((page, index) => ({
        ...page,
        text: extractedPages[index]?.text || "",
      }));

      /* -----------------------------------------------------
   UPLOAD STORY PAGE IMAGES TO R2
   ----------------------------------------------------- */

      for (const page of storyPages) {
        const localImagePath = path.join(
          storyOutputDirectory,
          path.basename(page.image),
        );

        const r2Key = `stories/${storyId}/pages/${path.basename(page.image)}`;

        const imageBuffer = fs.readFileSync(localImagePath);

        await r2.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: r2Key,
            Body: imageBuffer,
            ContentType: "image/png",
          }),
        );

        page.r2Key = r2Key;

        console.log(`Uploaded page to R2: ${r2Key}`);
      }

      /* -----------------------------------------------------
         BUILD STORY MANIFEST
         ----------------------------------------------------- */

      const storyManifest = {
        id: storyId,

        title: extractedPages[0]?.title || path.parse(req.file.originalname).name.replace(/[_-]+/g, " "),

        originalName: req.file.originalname,

        pageCount: processedStory.pageCount,

        pages: storyPages,

        createdAt: new Date().toISOString(),
      };

      /* -----------------------------------------------------
         SAVE STORY DATA
         ----------------------------------------------------- */

      fs.writeFileSync(
        path.join(storyOutputDirectory, "story.json"),
        JSON.stringify(storyManifest, null, 2),
      );

      console.log(`Processed ${processedStory.pageCount} pages`);

      /* -----------------------------------------------------
   SAVE STORY TO MONGODB
   ----------------------------------------------------- */

      const storyData = {
        storyId: storyManifest.id,
        title: storyManifest.title,
        originalName: storyManifest.originalName,
        pageCount: storyManifest.pageCount,
        pages: storyManifest.pages,
        createdAt: storyManifest.createdAt,
        owner: req.admin._id,
        status: "draft",
      };
      const mongoStory = await withPublisher(req.admin, session =>
        new Story(storyData).save({ session }));
      if (!mongoStory) return res.status(403).json({ message: "Publisher access changed during upload." });

      if (req.admin.role === "PUBLISHER") await recordActivity(req.admin._id, "Uploaded", "Publisher", mongoStory.title);
      console.log(`Story saved to MongoDB: ${mongoStory.storyId}`);

      /* -----------------------------------------------------
         RESPONSE
         ----------------------------------------------------- */

      return res.status(201).json({
        success: true,
        message: "Story uploaded and processed successfully.",
        story: storyManifest,
      });
    } catch (error) {
      next(error);
    }
  },
);

/* =========================================================
   GET STORY LIBRARY
   ========================================================= */

app.get("/api/stories/:storyId/pages/:pageId/image", readStory, async (req, res, next) => {
  try {
    const { storyId, pageId } = req.params;

    const story = await Story.findOne({
      ...visibility(req),
      storyId,
    }).lean();

    if (!story) {
      return res.status(404).json({
        success: false,
        message: "Story not found.",
      });
    }

    const page = story.pages.find((item) => String(item.id) === String(pageId));

    if (!page) {
      return res.status(404).json({
        success: false,
        message: "Story page not found.",
      });
    }

    if (!page.r2Key) {
      return res.status(404).json({
        success: false,
        message: "R2 image key is missing for this page.",
      });
    }

    const result = await r2.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: page.r2Key,
      }),
    );

    res.setHeader("Content-Type", result.ContentType || "image/png");

    res.setHeader("Cache-Control", "private, no-store");

    result.Body.pipe(res);
  } catch (error) {
    next(error);
  }
});

app.post("/api/stories/:storyId/assign", requireStaff, onlyAdmin, async (req, res) => {
  const email = req.body?.email;
  if (typeof email !== "string" || !email.trim()) return res.sendStatus(400);
  const publisher = await Admin.findOne({
    email: email.trim().toLowerCase(), role: "PUBLISHER",
  });
  if (!publisher) return res.status(404).json({ message: "No publisher found. Invite this email in the Publishers panel first." });
  if (!isEnabled(publisher)) return res.status(409).json({ message: "Publisher access is disabled." });
  if (publisher.pendingInvite) return res.status(409).json({ message: "Invitation not accepted. Wait for activation or resend from Publishers." });
  // Only legacy or personally uploaded titles may be handed over.
  const updated = await withPublisher(publisher, session => Story.findOneAndUpdate({
    storyId: req.params.storyId, $or: [{ owner: null }, { owner: req.admin._id }],
  }, { $set: { owner: publisher._id } }, { session }));
  if (!updated) return res.status(409).json({ message: "Book is missing or already assigned." });
  await recordActivity(publisher._id, "Book assigned", "Admin", updated.title);
  return res.sendStatus(204);
});

app.patch("/api/stories/:storyId", requireStaff, async (req, res) => {
  const status = req.body?.status;
  if (!["published", "draft"].includes(status)) return res.sendStatus(400);
  const story = await Story.findOneAndUpdate({ storyId: req.params.storyId, ...visibility(req) }, { $set: { status } });
  if (!story) return res.sendStatus(404);
  await recordActivity(story.owner, status === "published" ? "Published" : "Unpublished",
    req.admin.role === "ADMIN" ? "Admin" : "Publisher", story.title);
  return res.sendStatus(204);
});

app.delete("/api/stories/:storyId", requireStaff, async (req, res, next) => {
  try {
    const { storyId } = req.params;

    const story = await Story.findOne({
      ...visibility(req),
      storyId,
    }).lean();

    if (!story) {
      return res.status(404).json({
        success: false,
        message: "Story not found.",
      });
    }

    const prefix = `stories/${storyId}/`;

    let deletedCount = 0;
    let continuation;
    do {
      const page = await r2.send(new ListObjectsV2Command({
        Bucket: R2_BUCKET_NAME, Prefix: prefix, ContinuationToken: continuation,
      }));
      const objects = (page.Contents || []).map(({ Key }) => ({ Key }));
      if (objects.length) {
        const result = await r2.send(new DeleteObjectsCommand({
          Bucket: R2_BUCKET_NAME, Delete: { Objects: objects, Quiet: true },
        }));
        if (result.Errors?.length) throw new Error("Storage deletion incomplete");
        deletedCount += objects.length;
      }
      continuation = page.NextContinuationToken;
    } while (continuation);

    await Story.deleteOne({
      ...visibility(req),
      storyId,
    });

    const localProcessedDirectory = path.join(processedDirectory, storyId);

    if (fs.existsSync(localProcessedDirectory)) {
      fs.rmSync(localProcessedDirectory, {
        recursive: true,
        force: true,
      });
    }

    const uploadedFiles = fs.readdirSync(uploadDirectory);

    for (const fileName of uploadedFiles) {
      if (path.parse(fileName).name.replace(/[^a-zA-Z0-9-_]/g, "-") === storyId) {
        fs.rmSync(path.join(uploadDirectory, fileName), {
          force: true,
        });
      }
    }

    await recordActivity(story.owner, "Deleted", req.admin.role === "ADMIN" ? "Admin" : "Publisher", story.title);
    return res.json({
      success: true,
      message: "Story deleted.",
      storyId,
      deletedR2Objects: deletedCount,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/stories", readStory, async (req, res, next) => {
  try {
    const stories = await Story.find(visibility(req)).sort({ createdAt: -1 }).lean();

    const normalizedStories = stories.map((story) => ({
      ...(req.admin?.role === "ADMIN" ? {
        assignable: !story.owner || String(story.owner) === String(req.admin._id),
      } : {}),
      authorId: story.author ? String(story.author) : null,
      title: story.title, pageCount: story.pageCount, status: story.status,
      id: story.storyId,

      pages: story.pages.map((page) => ({
        id: page.id, text: page.text,
        image: `/api/stories/${story.storyId}/pages/${page.id}/image`,
      })),
    }));

    return res.json({
      success: true,
      stories: normalizedStories,
    });
  } catch (error) {
    next(error);
  }
});
/* =========================================================
   ERROR HANDLING
   ========================================================= */

app.use((error, req, res, next) => {
  console.error("BrushTime server error:", error);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: "Request could not be completed.",
  });
});

/* =========================================================
   SERVER
   ========================================================= */

export { app };

if (process.env.NODE_ENV !== "test") {
  if (!MONGODB_URI) throw new Error("Missing MONGODB_URI");
  await mongoose.connect(MONGODB_URI);
  app.listen(PORT, () => console.log("BrushTime API listening on port", PORT));
}
