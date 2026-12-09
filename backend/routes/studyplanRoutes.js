const express = require("express");
const StudyPlan = require("../models/StudyPlan");
const generateStudyPlan = require("../controllers/gpt");
const authMiddleware = require("../middleware/authMiddleware");
const {
  dateList,
  normalizeAiInput,
  parseDate,
  validateGeneratedPlan,
} = require("../services/scheduleValidation");

const router = express.Router();

function legacyScheduleFields(input, aiPlan) {
  const dates = dateList(input.startDate, input.endDate);
  return {
    name: input.name,
    examName: input.name,
    examDate: new Date(`${input.endDate}T00:00:00.000Z`),
    startDate: new Date(`${input.startDate}T00:00:00.000Z`),
    endDate: new Date(`${input.endDate}T00:00:00.000Z`),
    subjects: input.subjects.map(({ name }) => name),
    difficulty: Object.fromEntries(input.subjects.map(({ name, difficulty }) => [name, difficulty])),
    hoursPerDay: input.dailyAvailableHours,
    source: "ai",
    planType: "ai",
    status: "active",
    aiPlan,
    tasks: dates.flatMap((date) =>
      aiPlan[date].map((task) => ({
        subject: task.subject,
        topic: typeof task.topic === "string" ? task.topic : "",
        scheduledDate: new Date(`${date}T00:00:00.000Z`),
        duration: task.hours,
      }))
    ),
  };
}

router.get("/", (req, res) => {
  res.send("Study Plan Routes Working");
});

router.post("/generate/ai", authMiddleware, async (req, res) => {
  try {
    const body = req.body;
    const startDate = parseDate(body.startDate || new Date().toISOString().slice(0, 10), "Start date");
    const endDate = parseDate(body.examDate, "Exam date");
    const durationDays = dateList(startDate, endDate).length;
    const subjects = Array.isArray(body.subjects)
      ? body.subjects.map((name) => ({ name, difficulty: body.difficulty?.[name] }))
      : body.subjects;
    const input = normalizeAiInput({
      name: body.examName,
      startDate,
      durationDays,
      dailyAvailableHours: body.hoursPerDay,
      intensity: body.intensity || "moderate",
      subjects,
    });
    const aiPlan = await generateStudyPlan({
      examName: input.name,
      examDate: input.endDate,
      subjects: input.subjects.map(({ name }) => name),
      hoursPerDay: input.dailyAvailableHours,
      difficulty: Object.fromEntries(input.subjects.map(({ name, difficulty }) => [name, difficulty])),
      startDate: input.startDate,
    });
    validateGeneratedPlan(aiPlan, input);
    const schedule = await StudyPlan.create({
      user: req.user._id,
      ...legacyScheduleFields(input, aiPlan),
    });
    return res.status(201).json({ plan: schedule });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Failed to generate study plan",
    });
  }
});

router.post("/create/ai", authMiddleware, async (req, res) => {
  try {
    const body = req.body;
    const startDate = parseDate(body.startDate || new Date().toISOString().slice(0, 10), "Start date");
    const endDate = parseDate(body.examDate, "Exam date");
    const subjects = Array.isArray(body.subjects)
      ? body.subjects.map((name) => ({ name, difficulty: body.difficulty?.[name] }))
      : body.subjects;
    const input = normalizeAiInput({
      name: body.examName,
      startDate,
      durationDays: dateList(startDate, endDate).length,
      dailyAvailableHours: body.hoursPerDay,
      intensity: body.intensity || "moderate",
      subjects,
    });
    validateGeneratedPlan(body.aiPlan, input);
    const schedule = await StudyPlan.create({
      user: req.user._id,
      ...legacyScheduleFields(input, body.aiPlan),
    });
    return res.status(201).json(schedule);
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Failed to save AI plan",
    });
  }
});

router.post("/create/manual", authMiddleware, async (req, res) => {
  try {
    const { examName, examDate, subjectPlans, startDate } = req.body;
    const planStart = parseDate(startDate || new Date().toISOString().slice(0, 10), "Start date");
    const planEnd = parseDate(examDate, "Exam date");
    dateList(planStart, planEnd);
    if (typeof examName !== "string" || !examName.trim() || !Array.isArray(subjectPlans) || !subjectPlans.length) {
      return res.status(400).json({ error: "Schedule name and at least one subject are required" });
    }
    const validSubjectPlans = subjectPlans.map((subject) => {
      const name = typeof subject.subject === "string" ? subject.subject.trim() : "";
      const hours = Number(subject.hours);
      if (!name || !Number.isFinite(hours) || hours <= 0) {
        throw Object.assign(new Error("Each subject requires a name and positive study hours"), { statusCode: 400 });
      }
      return { subject: name, hours };
    });
    const schedule = await StudyPlan.create({
      user: req.user._id,
      name: examName.trim(),
      examName: examName.trim(),
      examDate: new Date(`${planEnd}T00:00:00.000Z`),
      startDate: new Date(`${planStart}T00:00:00.000Z`),
      endDate: new Date(`${planEnd}T00:00:00.000Z`),
      subjects: validSubjectPlans.map(({ subject }) => subject),
      source: "manual",
      planType: "manual",
      status: "active",
      manual: { subjectPlans: validSubjectPlans },
    });
    return res.status(201).json(schedule);
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Failed to save manual plan",
    });
  }
});

module.exports = router;
