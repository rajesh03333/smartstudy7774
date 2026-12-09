const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeAiInput,
  validateGeneratedPlan,
  validateManualSchedule,
} = require("../services/scheduleValidation");

const aiInput = () => normalizeAiInput({
  name: "Study plan",
  startDate: "2026-12-01",
  durationDays: 2,
  dailyAvailableHours: 4,
  intensity: "moderate",
  subjects: [
    { name: "Biology", difficulty: 4 },
    { name: "History", difficulty: 2 },
  ],
});

test("AI input accepts custom subjects and numeric difficulty values from one to five", () => {
  assert.deepEqual(aiInput().subjects, [
    { name: "Biology", difficulty: 4 },
    { name: "History", difficulty: 2 },
  ]);
  assert.throws(() => normalizeAiInput({
    name: "Plan", startDate: "2026-12-01", durationDays: 2,
    dailyAvailableHours: 4, intensity: "moderate",
    subjects: [{ name: "Biology", difficulty: 6 }],
  }), /integer from 1 to 5/);
});

test("generated schedule must cover the period, use submitted subjects, and respect daily hours", () => {
  const input = aiInput();
  const validPlan = {
    "2026-12-01": [
      { subject: "Biology", hours: 2.5 },
      { subject: "History", hours: 1.5 },
    ],
    "2026-12-02": [
      { subject: "Biology", hours: 2 },
      { subject: "History", hours: 2 },
    ],
  };
  assert.deepEqual(validateGeneratedPlan(validPlan, input), validPlan);

  assert.throws(() => validateGeneratedPlan({
    "2026-12-01": [{ subject: "Biology", hours: 1 }],
  }, input), /requested preparation period/);
  assert.throws(() => validateGeneratedPlan({
    ...validPlan,
    "2026-12-02": [
      { subject: "Biology", hours: 2 },
      { subject: "Other", hours: 1 },
    ],
  }, input), /unsubmitted subject/);
  assert.throws(() => validateGeneratedPlan({
    ...validPlan,
    "2026-12-02": [
      { subject: "Biology", hours: 3 },
      { subject: "History", hours: 2 },
    ],
  }, input), /exceeds daily hours/);
  assert.throws(() => validateGeneratedPlan({
    ...validPlan,
    "2026-12-02": [
      { subject: "Biology", hours: 2 },
      { subject: "Biology", hours: 1 },
    ],
  }, input), /duplicate tasks/);
});

test("manual schedules validate dates, custom subjects, task duration, and duplicates", () => {
  const schedule = {
    name: "Manual plan",
    startDate: "2026-12-01",
    endDate: "2026-12-03",
    subjects: [{ name: "Chemistry", difficulty: 3 }],
    tasks: [{
      subject: "Chemistry",
      topic: "Atomic structure",
      scheduledDate: "2026-12-02",
      duration: 1.5,
    }],
  };
  assert.equal(validateManualSchedule(schedule).tasks[0].duration, 1.5);
  assert.throws(() => validateManualSchedule({
    ...schedule,
    tasks: [{ ...schedule.tasks[0], subject: "Unknown" }],
  }), /submitted subject/);
  assert.throws(() => validateManualSchedule({
    ...schedule,
    tasks: [{ ...schedule.tasks[0], duration: 0 }],
  }), /greater than 0/);
  assert.throws(() => validateManualSchedule({
    ...schedule,
    tasks: [schedule.tasks[0], schedule.tasks[0]],
  }), /Duplicate/);
  assert.throws(() => validateManualSchedule({
    ...schedule,
    endDate: "not-a-date",
  }), /YYYY-MM-DD/);
});
