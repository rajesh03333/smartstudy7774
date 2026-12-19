const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const scheduleId = new mongoose.Types.ObjectId();
const anotherScheduleId = new mongoose.Types.ObjectId();
const legacyScheduleId = new mongoose.Types.ObjectId();
const taskId = new mongoose.Types.ObjectId();
const otherTaskId = new mongoose.Types.ObjectId();
const anotherDayTaskId = new mongoose.Types.ObjectId();
const anotherScheduleTaskId = new mongoose.Types.ObjectId();
const sessions = [];
const task = {
  _id: taskId,
  subject: "Physics",
  topic: "Motion",
  scheduledDate: new Date("2026-12-09T00:00:00.000Z"),
  duration: 1.5,
};
const otherTask = {
  _id: otherTaskId,
  subject: "Physics",
  topic: "Energy",
  scheduledDate: new Date("2026-12-09T00:00:00.000Z"),
  duration: 1,
};
const anotherDayTask = {
  _id: anotherDayTaskId,
  subject: "Physics",
  topic: "Waves",
  scheduledDate: new Date("2026-12-10T00:00:00.000Z"),
  duration: 1,
};
const anotherScheduleTask = {
  _id: anotherScheduleTaskId,
  subject: "History",
  topic: "Ancient Rome",
  scheduledDate: new Date("2026-12-09T00:00:00.000Z"),
  duration: 1,
};
const StudyPlan = require("../models/StudyPlan");
StudyPlan.findOne = async (query) => {
  if (String(query.user) !== String(userA)) return null;
  if (String(query._id) === String(anotherScheduleId)) {
    return { _id: anotherScheduleId, user: userA, tasks: [anotherScheduleTask] };
  }
  if (String(query._id) === String(scheduleId)) {
    return { _id: scheduleId, user: userA, tasks: [task, otherTask, anotherDayTask] };
  }
  if (String(query._id) === String(legacyScheduleId)) {
    return {
      _id: legacyScheduleId,
      user: userA,
      startDate: new Date("2026-12-09T00:00:00.000Z"),
      endDate: new Date("2026-12-10T00:00:00.000Z"),
      manual: { subjectPlans: [{ subject: "Chemistry", hours: 1 }] },
      tasks: [],
    };
  }
  return null;
};

const StudySession = require("../models/StudySession");
const matchesQuery = (session, query) => Object.entries(query).every(([key, value]) => {
  if (value && typeof value === "object" && !Array.isArray(value) && "$in" in value) {
    return value.$in.includes(session[key]);
  }
  return String(session[key]) === String(value);
});
StudySession.findOne = async (query) =>
  sessions.find((session) => matchesQuery(session, query)) || null;
StudySession.find = (query) => ({
  sort: async () => sessions
    .filter((session) => matchesQuery(session, query))
    .sort((left, right) => left.startedAt - right.startedAt),
});
StudySession.create = async (data) => {
  const session = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
    revision: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  sessions.push(session);
  return session;
};
StudySession.findOneAndUpdate = async (query, update) => {
  const session = sessions.find((candidate) =>
    Object.entries(query).every(([key, value]) => String(candidate[key]) === String(value))
  );
  if (!session) return null;
  Object.assign(session, update.$set || {});
  for (const key of Object.keys(update.$unset || {})) delete session[key];
  for (const [key, increment] of Object.entries(update.$inc || {})) {
    session[key] = (Number(session[key]) || 0) + increment;
  }
  return session;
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

const sessionRoutes = require("../routes/sessionRoutes");
const app = express();
app.use(express.json());
app.use("/api/sessions", sessionRoutes);
const server = app.listen(0);

test("study sessions persist, exclude paused time, and enforce ownership and transitions", async (t) => {
  if (!server.listening) {
    await new Promise((resolve) => server.once("listening", resolve));
  }
  t.after(() => server.close());

  const activeUserIndex = StudySession.schema.indexes().find(
    ([keys]) => keys.activeKey === 1
  );
  assert.equal(activeUserIndex?.[1].unique, true);
  assert.equal(activeUserIndex?.[1].sparse, true);

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/sessions`;
  const headers = { "Content-Type": "application/json", "x-test-user": "a" };
  const startedResponse = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({ scheduleId, taskId }),
  });
  assert.equal(startedResponse.status, 201);
  const started = (await startedResponse.json()).session;
  assert.equal(started.status, "running");
  assert.equal(started.plannedDurationSeconds, 5400);
  assert.equal(sessions.length, 1);
  assert.equal(String(sessions[0].userId), String(userA));
  sessions[0].lastResumedAt = new Date(Date.now() - 1300);
  const activeWhileRunning = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  const runningRestored = (await activeWhileRunning.json()).session;
  assert.equal(runningRestored.status, "running");
  assert.ok(runningRestored.elapsedSeconds >= 1);

  const dayHistory = await fetch(
    `${baseUrl}?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await dayHistory.json()).sessions.length, 1);
  const otherDayHistory = await fetch(
    `${baseUrl}?date=2026-12-10&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await otherDayHistory.json()).sessions.length, 0);

  const sameDateOtherScheduleStart = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      scheduleId: anotherScheduleId,
      taskId: anotherScheduleTaskId,
    }),
  });
  assert.equal(sameDateOtherScheduleStart.status, 201);
  const otherScheduleSession = (await sameDateOtherScheduleStart.json()).session;
  const activeOtherSchedule = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${anotherScheduleId}`,
    { headers }
  );
  assert.equal((await activeOtherSchedule.json()).session.id, otherScheduleSession.id);
  const sameDateDifferentScheduleHistory = await fetch(
    `${baseUrl}?date=2026-12-09&scheduleId=${anotherScheduleId}`,
    { headers }
  );
  assert.equal((await sameDateDifferentScheduleHistory.json()).sessions.length, 1);
  const activeFirstSchedule = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await activeFirstSchedule.json()).session.id, started.id);
  const finishOtherSchedule = await fetch(`${baseUrl}/${otherScheduleSession.id}/finish`, {
    method: "POST",
    headers,
  });
  assert.equal(finishOtherSchedule.status, 200);

  const competingStart = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({ scheduleId, taskId: otherTaskId }),
  });
  assert.equal(competingStart.status, 409);

  const nextDayStart = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({ scheduleId, taskId: anotherDayTaskId }),
  });
  assert.equal(nextDayStart.status, 201);
  const nextDaySession = (await nextDayStart.json()).session;
  assert.equal(nextDaySession.scheduledDate, "2026-12-10");
  const activeNextDay = await fetch(
    `${baseUrl}/active?date=2026-12-10&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await activeNextDay.json()).session.id, nextDaySession.id);
  const stillActiveFirstDay = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await stillActiveFirstDay.json()).session.id, started.id);
  const nextDayHistory = await fetch(
    `${baseUrl}?date=2026-12-10&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await nextDayHistory.json()).sessions.length, 1);

  const finishNextDay = await fetch(`${baseUrl}/${nextDaySession.id}/finish`, {
    method: "POST",
    headers,
  });
  assert.equal(finishNextDay.status, 200);

  const otherOwnerHistory = await fetch(
    `${baseUrl}?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers: { ...headers, "x-test-user": "b" } }
  );
  assert.equal(otherOwnerHistory.status, 404);

  const otherOwnerStart = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers: { ...headers, "x-test-user": "b" },
    body: JSON.stringify({ scheduleId, taskId }),
  });
  assert.equal(otherOwnerStart.status, 404);

  const pauseSession = sessions[0];
  pauseSession.lastResumedAt = new Date(Date.now() - 2300);
  const pauseResponse = await fetch(`${baseUrl}/${started.id}/pause`, {
    method: "PATCH",
    headers,
  });
  assert.equal(pauseResponse.status, 200);
  const paused = (await pauseResponse.json()).session;
  assert.equal(paused.status, "paused");
  assert.ok(paused.durationSeconds >= 2);
  const sameDayWhilePaused = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({ scheduleId, taskId: otherTaskId }),
  });
  assert.equal(sameDayWhilePaused.status, 409);

  const otherOwnerRead = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    {
    headers: { "x-test-user": "b" },
    }
  );
  assert.equal(otherOwnerRead.status, 404);
  const otherOwnerPause = await fetch(`${baseUrl}/${started.id}/pause`, {
    method: "PATCH",
    headers: { ...headers, "x-test-user": "b" },
  });
  assert.equal(otherOwnerPause.status, 404);

  const repeatedPause = await fetch(`${baseUrl}/${started.id}/pause`, {
    method: "PATCH",
    headers,
  });
  assert.equal(repeatedPause.status, 409);

  pauseSession.pausedAt = new Date(Date.now() - 2500);
  const restoredResponse = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  const restored = (await restoredResponse.json()).session;
  assert.equal(restored.status, "paused");
  assert.equal(restored.elapsedSeconds, paused.durationSeconds);

  const resumeResponse = await fetch(`${baseUrl}/${started.id}/resume`, {
    method: "PATCH",
    headers,
  });
  assert.equal(resumeResponse.status, 200);
  assert.equal((await resumeResponse.json()).session.status, "running");

  pauseSession.lastResumedAt = new Date(Date.now() - 2300);
  const finishResponse = await fetch(`${baseUrl}/${started.id}/finish`, {
    method: "POST",
    headers,
  });
  assert.equal(finishResponse.status, 200);
  const finished = (await finishResponse.json()).session;
  assert.equal(finished.status, "finished");
  assert.ok(finished.durationSeconds >= paused.durationSeconds + 2);

  const noActiveSession = await fetch(
    `${baseUrl}/active?date=2026-12-09&scheduleId=${scheduleId}`,
    { headers }
  );
  assert.equal((await noActiveSession.json()).session, null);
  const resumeFinished = await fetch(`${baseUrl}/${started.id}/resume`, {
    method: "PATCH",
    headers,
  });
  assert.equal(resumeFinished.status, 409);

  const legacyStart = await fetch(`${baseUrl}/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      scheduleId: legacyScheduleId,
      taskId: "legacy-0",
      scheduledDate: "2026-12-10",
    }),
  });
  assert.equal(legacyStart.status, 201);
  assert.equal((await legacyStart.json()).session.plannedDurationSeconds, 3600);
});
