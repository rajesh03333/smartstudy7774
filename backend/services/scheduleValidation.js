function requestError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseDate(value, fieldName) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw requestError(`${fieldName} must be a date in YYYY-MM-DD format`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw requestError(`${fieldName} is invalid`);
  }
  return value;
}

function dateList(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (start > end) throw requestError("Start date must be on or before end date");

  const dates = [];
  for (let cursor = start; cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    dates.push(cursor.toISOString().slice(0, 10));
  }
  return dates;
}

function normalizeSubjects(subjects) {
  if (!Array.isArray(subjects) || subjects.length === 0) {
    throw requestError("At least one subject is required");
  }

  const normalized = subjects.map((subject) => {
    const name = typeof subject === "string"
      ? subject.trim()
      : typeof subject?.name === "string"
        ? subject.name.trim()
        : "";
    const difficulty = Number(typeof subject === "string" ? NaN : subject?.difficulty);
    if (!name) throw requestError("Every subject must have a name");
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
      throw requestError(`Difficulty for ${name} must be an integer from 1 to 5`);
    }
    return { name, difficulty };
  });

  const names = normalized.map(({ name }) => name);
  if (new Set(names).size !== names.length) {
    throw requestError("Subject names must be unique");
  }
  return normalized;
}

function normalizeAiInput(body) {
  if (!body || typeof body !== "object") throw requestError("Schedule details are required");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw requestError("Schedule name is required");

  const startDate = parseDate(body.startDate, "Start date");
  const durationDays = Number(body.durationDays);
  if (!Number.isInteger(durationDays) || durationDays < 1) {
    throw requestError("Preparation duration must be a positive number of days");
  }
  const dailyAvailableHours = Number(body.dailyAvailableHours);
  if (!Number.isFinite(dailyAvailableHours) || dailyAvailableHours <= 0 || dailyAvailableHours > 24) {
    throw requestError("Daily available hours must be greater than 0 and no more than 24");
  }
  const intensity = typeof body.intensity === "string" ? body.intensity.trim() : "";
  if (!intensity) throw requestError("Learning intensity is required");

  const normalizedSubjects = normalizeSubjects(body.subjects);
  const end = new Date(`${startDate}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + durationDays - 1);
  if (Number.isNaN(end.getTime())) {
    throw requestError("Preparation duration is too large");
  }
  const endDate = end.toISOString().slice(0, 10);

  return {
    name,
    startDate,
    endDate,
    durationDays,
    dailyAvailableHours,
    intensity,
    subjects: normalizedSubjects,
  };
}

function validateManualSchedule(body) {
  if (!body || typeof body !== "object") throw requestError("Schedule details are required");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw requestError("Schedule name is required");

  const startDate = parseDate(body.startDate, "Start date");
  const endDate = parseDate(body.endDate, "End date");
  const dailyAvailableHours = body.dailyAvailableHours === undefined
    ? null
    : Number(body.dailyAvailableHours);
  if (dailyAvailableHours !== null &&
      (!Number.isFinite(dailyAvailableHours) || dailyAvailableHours <= 0 || dailyAvailableHours > 24)) {
    throw requestError("Daily available hours must be greater than 0 and no more than 24");
  }
  const dates = new Set(dateList(startDate, endDate));
  const subjects = normalizeSubjects(body.subjects);
  const subjectNames = new Set(subjects.map(({ name: subjectName }) => subjectName));

  if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
    throw requestError("At least one study task is required");
  }
  const tasks = body.tasks.map((task) => {
    const subject = typeof task?.subject === "string" ? task.subject.trim() : "";
    const topic = typeof task?.topic === "string" ? task.topic.trim() : "";
    const scheduledDate = parseDate(task.scheduledDate, "Task date");
    const duration = Number(task.duration);
    if (!subjectNames.has(subject)) throw requestError("Every task must use a submitted subject");
    if (!topic) throw requestError("Every task must have a topic");
    if (!dates.has(scheduledDate)) throw requestError("Task dates must fall within the schedule period");
    if (!Number.isFinite(duration) || duration <= 0 || duration > 24) {
      throw requestError("Task duration must be greater than 0 and no more than 24 hours");
    }
    return { subject, topic, scheduledDate, duration };
  });

  const seen = new Set();
  for (const task of tasks) {
    const key = `${task.subject}\u0000${task.topic}\u0000${task.scheduledDate}`;
    if (seen.has(key)) throw requestError("Duplicate subject, topic, and date tasks are not allowed");
    seen.add(key);
  }

  return { name, startDate, endDate, subjects, tasks, dailyAvailableHours };
}

function validateGeneratedPlan(plan, input) {
  const dates = dateList(input.startDate, input.endDate);
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw requestError("Gemini returned an invalid schedule structure", 502);
  }

  const actualDates = Object.keys(plan);
  if (actualDates.length !== dates.length || dates.some((date) => !Object.prototype.hasOwnProperty.call(plan, date))) {
    throw requestError("Generated schedule does not cover the requested preparation period", 502);
  }

  const allowedSubjects = new Set(input.subjects.map(({ name }) => name));
  const duplicateTasks = new Set();
  for (const date of dates) {
    const tasks = plan[date];
    if (!Array.isArray(tasks) || tasks.length === 0) {
      throw requestError("Generated schedule contains an invalid day", 502);
    }
    const daySubjects = new Set();
    let dailyHours = 0;
    for (const task of tasks) {
      const subject = task?.subject;
      const hours = task?.hours;
      if (typeof subject !== "string" || !allowedSubjects.has(subject)) {
        throw requestError("Generated schedule contains an unsubmitted subject", 502);
      }
      if (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0) {
        throw requestError("Generated task durations must be positive numbers", 502);
      }
      const topic = typeof task.topic === "string" ? task.topic.trim() : "";
      const key = `${subject}\u0000${topic}\u0000${date}`;
      if (duplicateTasks.has(key) || daySubjects.has(subject)) {
        throw requestError("Generated schedule contains duplicate tasks", 502);
      }
      duplicateTasks.add(key);
      daySubjects.add(subject);
      dailyHours += hours;
    }
    if (daySubjects.size !== allowedSubjects.size || dailyHours !== input.dailyAvailableHours) {
      throw requestError("Generated schedule exceeds daily hours or omits a submitted subject", 502);
    }
  }
  return plan;
}

module.exports = {
  dateList,
  normalizeAiInput,
  parseDate,
  validateGeneratedPlan,
  validateManualSchedule,
};
