import mongoose from "mongoose";

const authorSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  nameKey: { type: String, required: true, unique: true, select: false },
}, { timestamps: true });

export default mongoose.model("Author", authorSchema);
