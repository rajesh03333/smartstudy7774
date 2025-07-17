const User = require("../models/User");
const StudyPlan = require("../models/StudyPlan");
const Progress = require("../models/progress");

exports.getDashboardData = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get user basic info
    const user = await User.findById(userId).select("name email");
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    // Get the most recent study plan (sorted by creation time)
    const plan = await StudyPlan.findOne({ user: userId }).sort({ createdAt: -1 });
    if (!plan) {
      return res.status(404).json({ msg: "No study plan found" });
    }

    const todayStr = new Date().toISOString().split("T")[0];

    // Get today's tasks based on plan source
    let todayTasks = [];
    if (plan.source === "manual") {
      todayTasks = plan.manual?.subjectPlans?.map((subj) => ({
        task: `Study ${subj.subject}`,
        subject: subj.subject,
        hours: subj.hours,
      })) || [];
    } else {
      todayTasks = plan.aiPlan?.[todayStr] || [];
    }

    // Get progress for calendar & today's tasks
    const allProgress = await Progress.find({ user: userId });
    const progressMap = {};
    const completedTaskIndicesMap = {};

    allProgress.forEach((entry) => {
      progressMap[entry.date] = entry.percent || 0;
      completedTaskIndicesMap[entry.date] = entry.completedTasks || [];
    });

    // Respond with all dashboard data
    res.json({
      name: user.name,
      email: user.email,
      examName: plan.examName,
      examDate: plan.examDate,
      startDate: plan.startDate,
      subjects: plan.subjects,
      todayTasks,
      completionMap: progressMap,
      taskProgressMap: completedTaskIndicesMap,
      studyPlanId: plan._id,
    });

  } catch (err) {
    console.error("Dashboard fetch error:", err.message);
    res.status(500).json({ msg: "Server error", error: err.message });
  }
};
