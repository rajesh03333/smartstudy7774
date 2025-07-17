const express = require('express');
const router = express.Router();
const Progress = require('../models/progress');
const authMiddleware = require('../middleware/authMiddleware');

// POST /progress — Save or update progress
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { dateKey, percentageCompleted, completedTaskIndices, studyPlanId } = req.body;
    const user = req.user?._id;

    if (!studyPlanId || !dateKey) {
      return res.status(400).json({ msg: "Missing studyPlanId or dateKey in request body" });
    }

    // Try to find existing progress
    let progress = await Progress.findOne({
      user,
      date: dateKey,
      studyPlanId,
    });

    if (progress) {
      // Update existing
      progress.percent = percentageCompleted;
      progress.completedTasks = completedTaskIndices;
      await progress.save();
    } else {
      // Create new
      progress = new Progress({
        user,
        studyPlanId,
        date: dateKey,
        percent: percentageCompleted,
        completedTasks: completedTaskIndices,
      });
      await progress.save();
    }

    res.status(200).json({ msg: "Progress saved successfully" });
  } catch (err) {
    console.error("❌ POST /progress error:", err);
    res.status(500).json({ msg: "Server error", error: err.message });
  }
});

// GET /progress — Get progress for a specific date & study plan
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = req.user._id;
    const dateKey = req.query.date;
    const studyPlanId = req.query.studyPlanId;

    console.log("📦 GET /progress studyPlanId:", studyPlanId);

    if (!dateKey || !studyPlanId || studyPlanId === "undefined" || studyPlanId === "null") {
      return res.status(400).json({ msg: "Missing or invalid date or studyPlanId in query" });
    }

    const progress = await Progress.findOne({
      user,
      date: dateKey,
      studyPlanId,
    });

    if (!progress) {
      return res.status(200).json({
        completedTaskIndices: [],
        percentageCompleted: 0,
      });
    }

    res.status(200).json({
      completedTaskIndices: progress.completedTasks || [],
      percentageCompleted: progress.percent || 0,
    });
  } catch (err) {
    console.error("❌ GET /progress error:", err);
    res.status(500).json({ msg: "Server error", error: err.message });
  }
});

module.exports = router;
