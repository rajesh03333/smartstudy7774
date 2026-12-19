const mongoose = require('mongoose');

const StudyPlanSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  examName: {
    type: String,
    required: true,
    trim: true,
  },
  examDate: {
    type: Date,
    required: true,
  },
  name: {
    type: String,
    trim: true,
  },
  endDate: {
    type: Date,
  },
  subjects: {
    type: [String], 
    required: false,
  },
  source: {
    type:String,
    require:true,
  },
  hoursPerDay: {
    type: Number,
    required: false,
  },
   subjectHours: { 
    type: Map,
    of: Number,
    required: false,
  },
  difficulty: {     
    type: Map,
    of: Number,
    required: false,
  },
  startDate: {
    type: Date,
    default: Date.now,
    required: true
  },
  aiPlan: {
    type: Object, 
    required: false,
  },
  manual: {
    type:Object,
    required: false,
  },
  tasks: [{
    subject: { type: String, required: true },
    topic: { type: String, default: "" },
    scheduledDate: { type: Date, required: true },
    duration: { type: Number, required: true, min: 0.000001 },
    rescheduleHistory: [{
      originalDate: { type: String, required: true },
      newDate: { type: String, required: true },
      rescheduledAt: { type: Date, required: true, default: Date.now },
    }],
  }],
  planType: {
    type: String,
    enum: ["manual", "ai"],
  },
  status: {
    type: String,
    default: "active",
  },
  intensity: {
    type: String,
  },
  preparationDuration: {
    type: Number,
  },
}, { timestamps: true });

module.exports = mongoose.model('StudyPlan', StudyPlanSchema);
