const Progress = require('../models/progress');
module.exports = async (req, res) => {
  try {
    const { dateKey, percentageCompleted, completedTaskIndices, completedTaskIds, studyPlanId } = req.body;
    const user = req.user?._id;

    if (!studyPlanId || !dateKey) {
      return res.status(400).json({ msg: "Missing studyPlanId or dateKey in request body" });
    }

    let progress = await Progress.findOne({
      user,
      date: dateKey,
      studyPlanId,
    });

    if (progress) {
    
      progress.percent = percentageCompleted;
      progress.completedTasks = completedTaskIndices;
      progress.completedTaskIds = Array.isArray(completedTaskIds) ? completedTaskIds : [];
      await progress.save();
    } else {
      progress = new Progress({
        user,
        studyPlanId,
        date: dateKey,
        percent: percentageCompleted,
        completedTasks: completedTaskIndices,
        completedTaskIds: Array.isArray(completedTaskIds) ? completedTaskIds : [],
      });
      await progress.save();
    }

    res.status(200).json({ msg: "Progress saved successfully" });
  } catch (err) {
    console.error("❌ POST /progress error:", err);
    res.status(500).json({ msg: "Server error", error: err.message });
  }
};
