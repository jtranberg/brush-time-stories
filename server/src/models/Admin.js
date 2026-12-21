import mongoose from "mongoose";

const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    passwordHash: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      default: "ADMIN",
      enum: ["ADMIN", "PUBLISHER"],
    },

    accessState: { type: String, enum: ["enabled", "suspended", "revoked", "cancelled"], default: "enabled" },
    accessVersion: { type: Number, default: 0 },
    ownershipVersion: { type: Number, default: 0 },
    activity: {
      type: [{ _id: false, action: String, actor: String, title: String, at: Date }],
      default: undefined,
      select: false,
    },
    linkDigest: { type: String, select: false },
    linkExpiry: { type: Date, select: false },
    pendingInvite: { type: Boolean, default: false },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const Admin = mongoose.model("Admin", adminSchema);

export default Admin;