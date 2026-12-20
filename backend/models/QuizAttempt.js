const mongoose = require("mongoose");

const quizAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", required: true, index: true },
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", required: true, index: true },
  documentName: { type: String, required: true, trim: true, maxlength: 255 },
  quizTitle: { type: String, required: true, trim: true, maxlength: 255 },
  score: { type: Number, required: true, min: 0 },
  totalQuestions: { type: Number, required: true, min: 1 },
  correctAnswers: { type: Number, required: true, min: 0 },
  incorrectAnswers: { type: Number, required: true, min: 0 },
  unansweredQuestions: { type: Number, required: true, min: 0 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  answers: { type: [mongoose.Schema.Types.Mixed], default: [] },
  timeTaken: { type: Number, default: null, min: 0 },
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true });

quizAttemptSchema.index({ userId: 1, submittedAt: -1 });
quizAttemptSchema.index({ userId: 1, quizId: 1, submittedAt: -1 });

module.exports = mongoose.models.QuizAttempt ||
  mongoose.model("QuizAttempt", quizAttemptSchema);
