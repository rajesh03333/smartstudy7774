const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const scheduleId = new mongoose.Types.ObjectId();
const taskId = new mongoose.Types.ObjectId();
const otherTaskId = new mongoose.Types.ObjectId();

const schedule = {
  _id: scheduleId,
  user: userA,
  startDate: new Date("2026-12-01T00:00:00.000Z"),
  endDate: new Date("2026-12-31T00:00:00.000Z"),
  examDate: new Date("2026-12-31T00:00:00.000Z"),
  hoursPerDay: 3,
  aiPlan: {},
  tasks: [
    {
      _id: taskId,
      subject: "Physics",
      topic: "Motion",
      scheduledDate: new Date("2026-12-09T00:00:00.000Z"),
      duration: 1,
      rescheduleHistory: [],
    },
    {
      _id: otherTaskId,
      subject: "Math",
      topic: "Algebra",
      scheduledDate: new Date("2026-12-10T00:00:00.000Z"),
      duration: 2.5,
      rescheduleHistory: [],
    },
  ],
  async save() { return this; },
};

const StudyPlan = require("../models/StudyPlan");
StudyPlan.findOne = async (query) => {
  if (String(query.user) !== String(userA)) return null;
  if (query["tasks._id"] && String(query["tasks._id"]) !== String(taskId)) return null;
  return schedule;
};

const Progress = require("../models/progress");
let progress = null;
Progress.findOne = async () => progress;

const StudySession = require("../models/StudySession");
StudySession.findOne = async () => null;

const authPath = require.resolve("../middleware/authMiddleware");
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: (req, res, next) => {
    req.user = { _id: req.headers["x-test-user"] === "b" ? userB : userA };
    next();
  },
};

const taskRoutes = require("../routes/taskRoutes");
const app = express();
app.use(express.json());
app.use("/api/tasks", taskRoutes);
const server = app.listen(0);

test("rescheduling automatically increases capacity and validates ownership, completion, and audit history", async (t) => {
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/tasks`;
  const headers = { "Content-Type": "application/json", "x-test-user": "a" };

  const rescheduledOnFullDay = await fetch(`${baseUrl}/${taskId}/reschedule`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ newDate: "2026-12-10" }),
  });
  assert.equal(rescheduledOnFullDay.status, 200);
  assert.equal(schedule.hoursPerDay, 3.5);
  schedule.tasks[0].scheduledDate = new Date("2026-12-09T00:00:00.000Z");
  schedule.tasks[0].rescheduleHistory = [];
  schedule.hoursPerDay = 3;

  progress = { completedTaskIds: [String(taskId)], completedTasks: [] };
  const completed = await fetch(`${baseUrl}/${taskId}/reschedule`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ newDate: "2026-12-11" }),
  });
  assert.equal(completed.status, 409);

  progress = null;
  const ownerResult = await fetch(`${baseUrl}/${taskId}/reschedule`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ newDate: "2026-12-11" }),
  });
  assert.equal(ownerResult.status, 200);
  const result = await ownerResult.json();
  assert.equal(result.task.scheduledDate, "2026-12-11");
  assert.equal(result.task.rescheduleHistory[0].originalDate, "2026-12-09");
  assert.equal(result.task.rescheduleHistory[0].newDate, "2026-12-11");

  const otherUserResult = await fetch(`${baseUrl}/${taskId}/reschedule`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-test-user": "b" },
    body: JSON.stringify({ newDate: "2026-12-12" }),
  });
  assert.equal(otherUserResult.status, 404);

  const duplicate = await fetch(`${baseUrl}/${taskId}/reschedule`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ newDate: "2026-12-11" }),
  });
  assert.equal(duplicate.status, 409);
});
