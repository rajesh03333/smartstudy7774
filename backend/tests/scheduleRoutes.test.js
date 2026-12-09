const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const savedSchedules = [];
const StudyPlan = require("../models/StudyPlan");

StudyPlan.find = (query) => ({
  sort: async () => savedSchedules.filter((schedule) => String(schedule.user) === String(query.user)),
});
StudyPlan.findOne = (query) => ({
  populate: async () => savedSchedules.find((schedule) =>
    String(schedule._id) === String(query._id) &&
    String(schedule.user) === String(query.user)
  ) || null,
});
StudyPlan.create = async (data) => {
  const schedule = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  savedSchedules.push(schedule);
  return schedule;
};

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

const gptController = require("../controllers/gpt");
let returnIncompleteAiPlan = false;
gptController.generateStudyPlan = async ({ examDate, hoursPerDay, subjects, startDate }) => {
  if (returnIncompleteAiPlan) {
    return { [startDate]: [{ subject: subjects[0], hours: hoursPerDay }] };
  }
  const plan = {};
  for (const date of [startDate, examDate]) {
    plan[date] = subjects.map((subject) => ({ subject, hours: hoursPerDay }));
  }
  return plan;
};
const scheduleRoutes = require("../routes/scheduleRoutes");
const app = express();
app.use(express.json());
app.use("/api/schedules", scheduleRoutes);
const server = app.listen(0);

test("schedule list and detail endpoints scope records to the authenticated owner", async (t) => {
  if (!server.listening) {
    await new Promise((resolve) => server.once("listening", resolve));
  }
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/schedules`;
  const createdResponse = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-user": "a",
    },
    body: JSON.stringify({
      name: "Custom schedule",
      startDate: "2026-12-01",
      endDate: "2026-12-03",
      subjects: [{ name: "Astronomy", difficulty: 4 }],
      tasks: [{
        subject: "Astronomy",
        topic: "Planetary motion",
        scheduledDate: "2026-12-02",
        duration: 1.5,
      }],
    }),
  });
  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).schedule;

  const ownerList = await fetch(baseUrl, { headers: { "x-test-user": "a" } });
  assert.equal((await ownerList.json()).schedules.length, 1);
  const otherList = await fetch(baseUrl, { headers: { "x-test-user": "b" } });
  assert.equal((await otherList.json()).schedules.length, 0);

  const ownerDetail = await fetch(`${baseUrl}/${created._id}`, { headers: { "x-test-user": "a" } });
  assert.equal(ownerDetail.status, 200);
  const otherDetail = await fetch(`${baseUrl}/${created._id}`, { headers: { "x-test-user": "b" } });
  assert.equal(otherDetail.status, 404);

  const aiPayload = {
    name: "Generated schedule",
    startDate: "2026-12-04",
    durationDays: 2,
    dailyAvailableHours: 2,
    intensity: "moderate",
    subjects: [{ name: "Physics", difficulty: 3 }],
  };
  const generatedResponse = await fetch(`${baseUrl}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-user": "a",
    },
    body: JSON.stringify(aiPayload),
  });
  assert.equal(generatedResponse.status, 201);
  const generated = (await generatedResponse.json()).schedule;
  assert.equal(generated.planType, "ai");
  assert.equal(generated.tasks.length, 2);

  const savedCount = savedSchedules.length;
  returnIncompleteAiPlan = true;
  const invalidGeneratedResponse = await fetch(`${baseUrl}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-user": "a",
    },
    body: JSON.stringify(aiPayload),
  });
  assert.equal(invalidGeneratedResponse.status, 502);
  assert.equal(savedSchedules.length, savedCount);
});
