const express = require("express");
const mongoose = require("mongoose");
const StudyPlan = require("../models/StudyPlan");
const StudySession = require("../models/StudySession");
const Progress = require("../models/progress");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

function dateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function validDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.patch("/:id/reschedule", async (req, res) => {
  const { id } = req.params;
  const { newDate } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: "Invalid task ID" });
  }
  if (!validDateKey(newDate)) {
    return res.status(400).json({ error: "New date must be a valid date in YYYY-MM-DD format" });
  }
  try {
    const schedule = await StudyPlan.findOne({
      user: req.user._id,
      "tasks._id": id,
    });
    if (!schedule) return res.status(404).json({ error: "Task not found" });

    const task = schedule.tasks.find((item) => String(item._id) === id);
    if (!task) return res.status(404).json({ error: "Task not found" });

    const originalDate = dateKey(task.scheduledDate);
    const scheduleStart = dateKey(schedule.startDate);
    const scheduleEnd = dateKey(schedule.endDate || schedule.examDate);
    if (!originalDate) return res.status(400).json({ error: "Task has an invalid original date" });
    if (newDate === originalDate) {
      return res.status(409).json({ error: "The task is already scheduled for that date" });
    }
    if (!scheduleStart || !scheduleEnd || newDate < scheduleStart || newDate > scheduleEnd) {
      return res.status(400).json({ error: "New date must fall within the schedule period" });
    }

    const progress = await Progress.findOne({
      user: req.user._id,
      studyPlanId: schedule._id,
      date: originalDate,
    });
    const taskIndex = schedule.tasks.findIndex((item) => String(item._id) === id);
    const completedTaskIds = progress?.completedTaskIds || [];
    const completedIndices = progress?.completedTasks || [];
    if (completedTaskIds.map(String).includes(String(task._id)) || completedIndices.includes(taskIndex)) {
      return res.status(409).json({ error: "Completed tasks cannot be rescheduled" });
    }

    const activeSession = await StudySession.findOne({
      userId: req.user._id,
      scheduleId: schedule._id,
      taskId: id,
      status: { $in: ["running", "paused"] },
    });
    if (activeSession) {
      return res.status(409).json({ error: "Finish or pause-and-finish the active session before rescheduling this task" });
    }

    const plannedOtherHours = schedule.tasks.reduce((sum, item) => {
      if (String(item._id) === id) return sum;
      return dateKey(item.scheduledDate) === newDate
        ? sum + Number(item.duration)
        : sum;
    }, 0);
    const requiredCapacity = plannedOtherHours + Number(task.duration);
    schedule.hoursPerDay = Math.max(Number(schedule.hoursPerDay) || 0, requiredCapacity);
    task.scheduledDate = new Date(`${newDate}T00:00:00.000Z`);
    task.rescheduleHistory = task.rescheduleHistory || [];
    task.rescheduleHistory.push({
      originalDate,
      newDate,
      rescheduledAt: new Date(),
    });

    if (schedule.aiPlan && typeof schedule.aiPlan === "object") {
      const aiPlan = schedule.aiPlan;
      if (Array.isArray(aiPlan[originalDate])) {
        aiPlan[originalDate] = aiPlan[originalDate].filter((item) =>
          !(String(item.subject) === String(task.subject) &&
            String(item.topic || "") === String(task.topic || ""))
        );
      }
      if (!Array.isArray(aiPlan[newDate])) aiPlan[newDate] = [];
      aiPlan[newDate].push({
        subject: task.subject,
        topic: task.topic || "",
        hours: Number(task.duration),
      });
      schedule.aiPlan = aiPlan;
      if (typeof schedule.markModified === "function") schedule.markModified("aiPlan");
    }

    await schedule.save();
    return res.json({
      task: {
        id: String(task._id),
        subject: task.subject,
        topic: task.topic || "",
        originalDate,
        scheduledDate: newDate,
        duration: Number(task.duration),
        dailyAvailableHours: schedule.hoursPerDay,
        rescheduleHistory: task.rescheduleHistory,
      },
    });
  } catch (error) {
    console.error("Failed to reschedule task:", error);
    return res.status(500).json({ error: "Failed to reschedule task" });
  }
});

module.exports = router;
