const express = require("express");
const mongoose = require("mongoose");
const StudyPlan = require("../models/StudyPlan");
const authMiddleware = require("../middleware/authMiddleware");
const { generateStudyPlan } = require("../controllers/gpt");
const {
  dateList,
  normalizeAiInput,
  validateGeneratedPlan,
  validateManualSchedule,
} = require("../services/scheduleValidation");

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const schedules = await StudyPlan.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ schedules });
  } catch {
    res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

router.get("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid schedule ID" });
  }
  try {
    const schedule = await StudyPlan.findOne({
      _id: req.params.id,
      user: req.user._id,
    }).populate("user", "name");
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });
    return res.json({ schedule });
  } catch {
    return res.status(500).json({ error: "Failed to fetch schedule" });
  }
});

router.post("/", async (req, res) => {
  try {
    const input = validateManualSchedule(req.body);
    const schedule = await StudyPlan.create({
      user: req.user._id,
      name: input.name,
      examName: input.name,
      startDate: new Date(`${input.startDate}T00:00:00.000Z`),
      endDate: new Date(`${input.endDate}T00:00:00.000Z`),
      examDate: new Date(`${input.endDate}T00:00:00.000Z`),
      subjects: input.subjects.map(({ name }) => name),
      difficulty: Object.fromEntries(input.subjects.map(({ name, difficulty }) => [name, difficulty])),
      hoursPerDay: input.dailyAvailableHours,
      tasks: input.tasks.map((task) => ({
        ...task,
        scheduledDate: new Date(`${task.scheduledDate}T00:00:00.000Z`),
      })),
      planType: "manual",
      source: "manual",
      status: "active",
    });
    return res.status(201).json({ schedule });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Failed to create schedule",
    });
  }
});

router.post("/generate", async (req, res) => {
  try {
    const input = normalizeAiInput(req.body);
    const subjects = input.subjects.map(({ name }) => name);
    const difficulty = Object.fromEntries(
      input.subjects.map(({ name, difficulty: value }) => [name, value])
    );
    const aiPlan = await generateStudyPlan({
      examName: input.name,
      examDate: input.endDate,
      subjects,
      hoursPerDay: input.dailyAvailableHours,
      difficulty,
      startDate: input.startDate,
    });
    validateGeneratedPlan(aiPlan, input);
    const dates = dateList(input.startDate, input.endDate);
    const tasks = dates.flatMap((date) =>
      aiPlan[date].map((task) => ({
        subject: task.subject,
        topic: typeof task.topic === "string" ? task.topic : "",
        scheduledDate: new Date(`${date}T00:00:00.000Z`),
        duration: task.hours,
      }))
    );
    const schedule = await StudyPlan.create({
      user: req.user._id,
      name: input.name,
      examName: input.name,
      startDate: new Date(`${input.startDate}T00:00:00.000Z`),
      endDate: new Date(`${input.endDate}T00:00:00.000Z`),
      examDate: new Date(`${input.endDate}T00:00:00.000Z`),
      subjects,
      difficulty,
      hoursPerDay: input.dailyAvailableHours,
      intensity: input.intensity,
      preparationDuration: input.durationDays,
      aiPlan,
      tasks,
      planType: "ai",
      source: "ai",
      status: "active",
    });
    return res.status(201).json({ schedule });
  } catch (error) {
    console.log(error);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Failed to generate schedule",
    });
  }
});

module.exports = router;
