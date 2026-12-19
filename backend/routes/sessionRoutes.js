const express = require("express");
const mongoose = require("mongoose");
const StudyPlan = require("../models/StudyPlan");
const StudySession = require("../models/StudySession");
const Progress = require("../models/progress");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

function serializeSession(session, now = new Date()) {
  const durationSeconds = Number(session.durationSeconds) || 0;
  const runningSeconds = session.status === "running" && session.lastResumedAt
    ? Math.max(0, Math.floor((now.getTime() - new Date(session.lastResumedAt).getTime()) / 1000))
    : 0;

  return {
    id: String(session._id),
    scheduleId: String(session.scheduleId),
    taskId: String(session.taskId),
    subject: session.subject,
    topic: session.topic || "",
    scheduledDate: session.scheduledDate,
    plannedDurationSeconds: session.plannedDurationSeconds,
    durationSeconds,
    elapsedSeconds: durationSeconds + runningSeconds,
    startedAt: session.startedAt,
    lastResumedAt: session.lastResumedAt || null,
    pausedAt: session.pausedAt || null,
    endedAt: session.endedAt || null,
    status: session.status,
    serverNow: now.toISOString(),
  };
}

function invalidId(value) {
  return !mongoose.Types.ObjectId.isValid(value);
}

function validDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function storedDateKey(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function errorResponse(res, error, fallback) {
  if (error?.code === 11000) {
    return res.status(409).json({ error: "You already have an unfinished study session" });
  }
  console.error(fallback, error);
  return res.status(500).json({ error: fallback });
}

router.get("/history", async (req, res) => {
  const { from, to, scheduleId } = req.query;
  if (!validDateKey(from) || !validDateKey(to) || from > to) {
    return res.status(400).json({ error: "A valid from and to date range is required" });
  }
  if (scheduleId && invalidId(scheduleId)) {
    return res.status(400).json({ error: "Invalid scheduleId" });
  }

  try {
    const scheduleQuery = { user: req.user._id };
    if (scheduleId) scheduleQuery._id = scheduleId;
    const schedules = await StudyPlan.find(scheduleQuery);
    if (!schedules.length) return res.json({ sessions: [] });

    const scheduleIds = schedules.map((schedule) => schedule._id);
    const sessions = await StudySession.find({
      userId: req.user._id,
      scheduleId: { $in: scheduleIds },
      scheduledDate: { $gte: from, $lte: to },
    }).sort({ scheduledDate: 1, startedAt: 1 });

    return res.json({ sessions: sessions.map((session) => serializeSession(session)) });
  } catch (error) {
    return errorResponse(res, error, "Failed to fetch study history");
  }
});

router.get("/analytics", async (req, res) => {
  const { from, to, scheduleId } = req.query;
  if (!validDateKey(from) || !validDateKey(to) || from > to) {
    return res.status(400).json({ error: "A valid from and to date range is required" });
  }
  if (scheduleId && invalidId(scheduleId)) {
    return res.status(400).json({ error: "Invalid scheduleId" });
  }

  try {
    const scheduleQuery = { user: req.user._id };
    if (scheduleId) scheduleQuery._id = scheduleId;
    const schedules = await StudyPlan.find(scheduleQuery);
    if (!schedules.length) {
      return res.json({ daily: [], totalActualSeconds: 0, completedSessions: 0, plannedSeconds: 0 });
    }

    const scheduleIds = schedules.map((schedule) => schedule._id);
    const sessions = await StudySession.find({
      userId: req.user._id,
      scheduleId: { $in: scheduleIds },
      scheduledDate: { $gte: from, $lte: to },
    }).sort({ scheduledDate: 1, startedAt: 1 });

    const dailyMap = new Map();
    let cursor = new Date(`${from}T00:00:00.000Z`);
    const end = new Date(`${to}T00:00:00.000Z`);
    for (; cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      const date = cursor.toISOString().slice(0, 10);
      dailyMap.set(date, {
        date,
        actualSeconds: 0,
        plannedSeconds: 0,
        completedSeconds: 0,
        completedSessions: 0,
      });
    }

    const now = Date.now();
    for (const session of sessions) {
      const date = String(session.scheduledDate);
      if (!dailyMap.has(date)) continue;
      const daily = dailyMap.get(date);
      let activeSeconds = 0;
      if (session.status === "running" && session.lastResumedAt) {
        activeSeconds = Math.max(
          0,
          Math.floor((now - new Date(session.lastResumedAt).getTime()) / 1000)
        );
      }
      daily.actualSeconds += (Number(session.durationSeconds) || 0) + activeSeconds;
      if (session.status === "finished") daily.completedSessions += 1;
    }

    const progressEntries = await Progress.find({
      user: req.user._id,
      studyPlanId: { $in: scheduleIds },
      date: { $gte: from, $lte: to },
    });
    for (const progress of progressEntries) {
      if (!dailyMap.has(progress.date)) continue;
      const schedule = schedules.find((item) =>
        String(item._id) === String(progress.studyPlanId)
      );
      if (!schedule) continue;
      const completedIds = new Set((progress.completedTaskIds || []).map(String));
      const completedIndices = new Set(progress.completedTasks || []);
      let completedSeconds = 0;
      schedule.tasks.forEach((task, index) => {
        if (storedDateKey(task.scheduledDate) !== progress.date) return;
        if (!completedIds.has(String(task._id)) && !completedIndices.has(index)) return;
        completedSeconds += Math.round(Number(task.duration) * 3600);
      });
      dailyMap.get(progress.date).completedSeconds += completedSeconds;
    }

    let plannedSeconds = 0;
    for (const schedule of schedules) {
      for (const task of schedule.tasks || []) {
        const date = storedDateKey(task.scheduledDate);
        if (!date || date < from || date > to || !dailyMap.has(date)) continue;
        const seconds = Math.round(Number(task.duration) * 3600);
        if (!Number.isFinite(seconds) || seconds <= 0) continue;
        plannedSeconds += seconds;
        dailyMap.get(date).plannedSeconds += seconds;
      }
    }

    const daily = Array.from(dailyMap.values());
    const totalActualSeconds = daily.reduce((sum, item) => sum + item.actualSeconds, 0);
    const completedSessions = daily.reduce((sum, item) => sum + item.completedSessions, 0);
    const totalCompletedSeconds = daily.reduce((sum, item) => sum + item.completedSeconds, 0);
    return res.json({
      daily,
      totalActualSeconds,
      completedSessions,
      plannedSeconds,
      totalCompletedSeconds,
    });
  } catch (error) {
    return errorResponse(res, error, "Failed to fetch study analytics");
  }
});

router.get("/active", async (req, res) => {
  const { date, scheduleId } = req.query;
  if (!validDateKey(date) || invalidId(scheduleId)) {
    return res.status(400).json({ error: "A valid date and scheduleId are required" });
  }

  try {
    const schedule = await StudyPlan.findOne({
      _id: scheduleId,
      user: req.user._id,
    });
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    const session = await StudySession.findOne({
      userId: req.user._id,
      scheduleId,
      scheduledDate: date,
      status: { $in: ["running", "paused"] },
    });
    return res.json({ session: session ? serializeSession(session) : null });
  } catch (error) {
    return errorResponse(res, error, "Failed to fetch active study session");
  }
});

router.get("/", async (req, res) => {
  const { date, scheduleId } = req.query;
  if (!validDateKey(date) || invalidId(scheduleId)) {
    return res.status(400).json({ error: "A valid date and scheduleId are required" });
  }

  try {
    const schedule = await StudyPlan.findOne({
      _id: scheduleId,
      user: req.user._id,
    });
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    const sessions = await StudySession.find({
      userId: req.user._id,
      scheduleId,
      scheduledDate: date,
    }).sort({ startedAt: 1 });
    return res.json({ sessions: sessions.map((session) => serializeSession(session)) });
  } catch (error) {
    return errorResponse(res, error, "Failed to fetch study session history");
  }
});

router.post("/start", async (req, res) => {
  const { scheduleId, taskId } = req.body || {};
  if (invalidId(scheduleId) || typeof taskId !== "string" || !taskId) {
    return res.status(400).json({ error: "Valid scheduleId and taskId are required" });
  }

  try {
    const schedule = await StudyPlan.findOne({
      _id: scheduleId,
      user: req.user._id,
    });
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    let task;
    let scheduledDate;
    let durationHours;
    let sessionTaskId = taskId;
    if (mongoose.Types.ObjectId.isValid(taskId)) {
      task = schedule.tasks?.find((item) => String(item._id) === taskId);
      if (!task) return res.status(404).json({ error: "Task not found in this schedule" });
      scheduledDate = storedDateKey(task.scheduledDate);
      durationHours = Number(task.duration);
    } else {
      const legacyTaskMatch = /^legacy-(\d+)$/.exec(taskId);
      const legacyTask = legacyTaskMatch
        ? schedule.manual?.subjectPlans?.[Number(legacyTaskMatch[1])]
        : null;
      const requestedDate = req.body?.scheduledDate;
      const firstDate = storedDateKey(schedule.startDate);
      const lastDate = storedDateKey(schedule.endDate || schedule.examDate);
      if (!legacyTask || !validDateKey(requestedDate) || !firstDate || !lastDate ||
          requestedDate < firstDate || requestedDate > lastDate) {
        return res.status(404).json({ error: "Task not found in this schedule" });
      }
      task = {
        subject: legacyTask.subject,
        topic: "",
      };
      scheduledDate = requestedDate;
      durationHours = Number(legacyTask.hours);
    }
    if (!Number.isFinite(durationHours) || durationHours <= 0) {
      return res.status(400).json({ error: "Task has an invalid planned duration" });
    }
    if (!scheduledDate) {
      return res.status(400).json({ error: "Task has an invalid scheduled date" });
    }

    const existing = await StudySession.findOne({
      userId: req.user._id,
      scheduleId: schedule._id,
      scheduledDate,
      status: { $in: ["running", "paused"] },
    });
    if (existing) {
      return res.status(409).json({
        error: "Finish or resume your existing study session for this day before starting another",
        session: serializeSession(existing),
      });
    }

    const now = new Date();
    const session = await StudySession.create({
      userId: req.user._id,
      activeKey: `${req.user._id}:${schedule._id}:${scheduledDate}`,
      scheduleId: schedule._id,
      taskId: sessionTaskId,
      subject: task.subject,
      topic: task.topic || "",
      scheduledDate,
      plannedDurationSeconds: Math.round(durationHours * 3600),
      durationSeconds: 0,
      startedAt: now,
      lastResumedAt: now,
      status: "running",
    });
    return res.status(201).json({ session: serializeSession(session) });
  } catch (error) {
    return errorResponse(res, error, "Failed to start study session");
  }
});

async function findOwnedSession(req, res) {
  if (invalidId(req.params.id)) {
    res.status(400).json({ error: "Invalid session ID" });
    return null;
  }
  const session = await StudySession.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!session) {
    res.status(404).json({ error: "Study session not found" });
    return null;
  }
  return session;
}

router.patch("/:id/pause", async (req, res) => {
  try {
    const session = await findOwnedSession(req, res);
    if (!session) return;
    if (session.status !== "running") {
      return res.status(409).json({ error: "Only a running session can be paused" });
    }

    const now = new Date();
    const elapsed = Math.max(
      0,
      Math.floor((now.getTime() - new Date(session.lastResumedAt).getTime()) / 1000)
    );
    const updated = await StudySession.findOneAndUpdate(
      {
        _id: session._id,
        userId: req.user._id,
        status: "running",
        revision: session.revision || 0,
      },
      {
        $set: {
          status: "paused",
          pausedAt: now,
          durationSeconds: (Number(session.durationSeconds) || 0) + elapsed,
        },
        $unset: { lastResumedAt: 1 },
        $inc: { revision: 1 },
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "Study session changed; refresh and try again" });
    return res.json({ session: serializeSession(updated, now) });
  } catch (error) {
    return errorResponse(res, error, "Failed to pause study session");
  }
});

router.patch("/:id/resume", async (req, res) => {
  try {
    const session = await findOwnedSession(req, res);
    if (!session) return;
    if (session.status !== "paused") {
      return res.status(409).json({ error: "Only a paused session can be resumed" });
    }

    const now = new Date();
    const updated = await StudySession.findOneAndUpdate(
      {
        _id: session._id,
        userId: req.user._id,
        status: "paused",
        revision: session.revision || 0,
      },
      {
        $set: { status: "running", lastResumedAt: now },
        $unset: { pausedAt: 1 },
        $inc: { revision: 1 },
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "Study session changed; refresh and try again" });
    return res.json({ session: serializeSession(updated, now) });
  } catch (error) {
    return errorResponse(res, error, "Failed to resume study session");
  }
});

router.post("/:id/finish", async (req, res) => {
  try {
    const session = await findOwnedSession(req, res);
    if (!session) return;
    if (!["running", "paused"].includes(session.status)) {
      return res.status(409).json({ error: "This study session is already finished" });
    }

    const now = new Date();
    const runningSeconds = session.status === "running" && session.lastResumedAt
      ? Math.max(0, Math.floor((now.getTime() - new Date(session.lastResumedAt).getTime()) / 1000))
      : 0;
    const updated = await StudySession.findOneAndUpdate(
      {
        _id: session._id,
        userId: req.user._id,
        status: session.status,
        revision: session.revision || 0,
      },
      {
        $set: {
          status: "finished",
          endedAt: now,
          durationSeconds: (Number(session.durationSeconds) || 0) + runningSeconds,
        },
        $unset: { activeUserId: 1, activeKey: 1, lastResumedAt: 1 },
        $inc: { revision: 1 },
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "Study session changed; refresh and try again" });
    return res.json({ session: serializeSession(updated, now) });
  } catch (error) {
    return errorResponse(res, error, "Failed to finish study session");
  }
});

module.exports = router;
