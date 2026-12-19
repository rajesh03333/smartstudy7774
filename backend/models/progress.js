const mongoose=require('mongoose');

const progressSchema=new mongoose.Schema({
    user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  studyPlanId: { type: mongoose.Schema.Types.ObjectId, ref: "StudyPlan", required: true },
    percent:
    {
        type:Number,
        required:true,
    },
    date:{
        type:String,
        required:true,
    },
     completedTasks: { 
        type: [Number], 
        default: [] 
    },
    completedTaskIds: {
      type: [String],
      default: [],
    },
},
    {
        timestamps:true
    }
);

progressSchema.index({ user: 1, date: 1, studyPlanId: 1 }, { unique: true });

module.exports = mongoose.models.Progress || mongoose.model('Progress', progressSchema);
