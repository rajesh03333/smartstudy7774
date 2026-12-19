const mongoose = require("mongoose");

const studySessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  activeUserId: {
    type: mongoose.Schema.Types.ObjectId,
  },
  activeKey: {
    type: String,
  },
  scheduleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "StudyPlan",
    required: true,
  },
  taskId: {
    type: String,
    required: true,
  },
  subject: { type: String, required: true },
  topic: { type: String, default: "" },
  scheduledDate: { type: String, required: true },
  plannedDurationSeconds: { type: Number, required: true, min: 1 },
  durationSeconds: { type: Number, default: 0, min: 0 },
  startedAt: { type: Date, required: true },
  lastResumedAt: { type: Date },
  pausedAt: { type: Date },
  endedAt: { type: Date },
  status: {
    type: String,
    enum: ["running", "paused", "finished"],
    required: true,
  },
  revision: { type: Number, default: 0 },
}, { timestamps: true });

studySessionSchema.index({ activeKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.models.StudySession ||
  mongoose.model("StudySession", studySessionSchema);
