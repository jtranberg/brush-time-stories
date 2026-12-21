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