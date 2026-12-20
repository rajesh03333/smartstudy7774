const mongoose = require("mongoose");

const sourceSchema = new mongoose.Schema({
  pageNumber: { type: Number, default: null },
  pageStart: { type: Number, default: null },
  pageEnd: { type: Number, default: null },
  chunkIndex: { type: Number, default: null },
}, { _id: false });

const questionSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true, maxlength: 2000 },
  options: {
    type: [String],
    required: true,
    validate: [(value) => value.length === 4, "A question must have exactly four options"],
  },
  correctAnswer: { type: Number, required: true, min: 0, max: 3 },
  explanation: { type: String, required: true, trim: true, maxlength: 3000 },
  source: { type: sourceSchema, default: () => ({}) },
}, { _id: false });

const quizSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", required: true, index: true },
  documentName: { type: String, required: true, trim: true, maxlength: 255 },
  title: { type: String, required: true, trim: true, maxlength: 255 },
  difficulty: { type: String, enum: ["easy", "medium", "hard"], required: true, index: true },
  questions: {
    type: [questionSchema],
    required: true,
    validate: [(value) => value.length > 0 && value.length <= 20, "Invalid quiz question count"],
  },
  totalQuestions: { type: Number, required: true, min: 1, max: 20 },
}, { timestamps: true });

quizSchema.index({ userId: 1, documentId: 1, createdAt: -1 });

module.exports = mongoose.models.Quiz || mongoose.model("Quiz", quizSchema);
