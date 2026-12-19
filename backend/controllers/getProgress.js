const Progress = require("../models/progress");

const getProgress = async (req, res) => {
  try {
    const userId = req.user?._id;
    const date = req.query.date;
    const studyPlanId = req.query.studyPlanId;

    console.log("This is Plannnn", studyPlanId);

    if (!userId || !date) {
      return res.status(400).json({ msg: "Missing user or date" });
    }

    const query = { user: userId, date };

    if (studyPlanId && studyPlanId !== "undefined") {
      query.studyPlanId = studyPlanId;
    }

    const progress = await Progress.findOne(query);

    if (progress) {
      res.status(200).json({
        percentageCompleted: progress.percent,
        completedTaskIndices: progress.completedTasks || [],
        completedTaskIds: progress.completedTaskIds || [],
      });
    } else {
      res.status(200).json({
        percentageCompleted: 0,
        completedTaskIndices: [],
        completedTaskIds: [],
      });
    }
  } catch (err) {
    console.error("❌ Error fetching progress:", err);
    res.status(500).json({ msg: "Server Error", error: err.message });
  }
};

module.exports = getProgress;
