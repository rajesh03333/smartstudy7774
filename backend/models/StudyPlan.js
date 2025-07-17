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
    of: String,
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
}, { timestamps: true });

module.exports = mongoose.model('StudyPlan', StudyPlanSchema);
