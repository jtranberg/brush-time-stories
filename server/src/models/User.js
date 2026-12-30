import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    likedAuthors: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Author" }], default: [] },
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

    subscriptionStatus: {
      type: String,
      enum: [
        "none",
        "trialing",
        "active",
        "past_due",
        "canceled",
      ],
      default: "none",
    },

    subscriptionPlan: {
      type: String,
      default: null,
    },

    stripeCustomerId: {
      type: String,
      default: null,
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

const User = mongoose.model("User", userSchema);

export default User;