const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  originalName: { type: String, required: true, trim: true, maxlength: 255 },
  storedName: { type: String, required: true },
  mimeType: { type: String, required: true },
  fileSize: { type: Number, required: true, min: 0 },
  storagePath: { type: String, required: true },
  extractedText: { type: String, default: "" },
  extractionStatus: {
    type: String,
    enum: ["pending", "processing", "completed", "failed"],
    default: "pending",
  },
  extractionError: { type: String, default: "" },
  ragStatus: {
    type: String,
    enum: ["pending", "processing", "ready", "failed"],
    default: "pending",
  },
  ragError: { type: String, default: "" },
  summary: { type: String, default: "" },
  importantPoints: { type: mongoose.Schema.Types.Mixed, default: null },
  summaryUpdatedAt: { type: Date, default: null },
  importantPointsUpdatedAt: { type: Date, default: null },
}, { timestamps: true });

documentSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.Document ||
  mongoose.model("Document", documentSchema);
