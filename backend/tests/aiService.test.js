const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createTextGenerator,
  createTextGeneratorWithMetadata,
} = require("../services/aiService");
const { buildStudyPlanPrompt, generateStudyPlan } = require("../controllers/gpt");

test("Gemini text service sends the prompt to the configured model", async () => {
  let request;
  const generateText = createTextGenerator({
    models: {
      generateContent: async (value) => {
        request = value;
        return { text: '{"ok":true}' };
      },
    },
  }, () => "configured-model");

  assert.equal(await generateText("original prompt"), '{"ok":true}');
  assert.deepEqual(request, { model: "configured-model", contents: "original prompt" });
});

test("Gemini generation returns provider token usage without estimating missing values", async () => {
  const withUsage = createTextGeneratorWithMetadata({
    models: {
      generateContent: async () => ({
        text: "answer",
        usageMetadata: {
          promptTokenCount: 12,
          candidatesTokenCount: 7,
          totalTokenCount: 19,
        },
      }),
    },
  }, () => "configured-model");
  assert.deepEqual(await withUsage("prompt"), {
    text: "answer",
    usage: { inputTokens: 12, outputTokens: 7, totalTokens: 19 },
  });

  const withoutUsage = createTextGeneratorWithMetadata({
    models: { generateContent: async () => ({ text: "answer" }) },
  }, () => "configured-model");
  assert.deepEqual(await withoutUsage("prompt"), {
    text: "answer",
    usage: { inputTokens: null, outputTokens: null, totalTokens: null },
  });

  const generateText = createTextGenerator({
    models: { generateContent: async () => ({ text: "legacy text" }) },
  }, () => "configured-model");
  assert.equal(await generateText("prompt"), "legacy text");
});

test("Gemini service wraps provider errors while retaining the cause and rejects empty responses", async () => {
  const failingGenerator = createTextGenerator({
    models: { generateContent: async () => { throw new Error("secret provider details"); } },
  }, () => "configured-model");
  await assert.rejects(failingGenerator("prompt"), (error) => {
    assert.equal(error.message, "Gemini request failed");
    assert.equal(error.statusCode, 502);
    assert.equal(error.message.includes("secret"), false);
    assert.equal(error.cause.message, "secret provider details");
    return true;
  });

  const quotaCause = new Error("daily request quota exceeded");
  quotaCause.status = 429;
  const quotaGenerator = createTextGenerator({
    models: { generateContent: async () => { throw quotaCause; } },
  }, () => "configured-model");
  await assert.rejects(quotaGenerator("prompt"), (error) => {
    assert.equal(error.message, "Gemini request failed");
    assert.equal(error.statusCode, 429);
    assert.equal(error.cause, quotaCause);
    return true;
  });

  const emptyGenerator = createTextGenerator({
    models: { generateContent: async () => ({}) },
  }, () => "configured-model");
  await assert.rejects(emptyGenerator("prompt"), { message: "Gemini request failed" });
});

test("the schedule prompt keeps its existing instructions and passes through unchanged", async () => {
  const data = {
    examName: "Final exams",
    examDate: "2026-12-10",
    subjects: ["Algebra", "History"],
    hoursPerDay: 4,
    difficulty: { Algebra: 5, History: 2 },
    startDate: "2026-12-01",
  };
  const prompt = buildStudyPlanPrompt(data);
  assert.match(prompt, /Start from today's date \(2026-12-01\) and include every date up to and including 2026-12-10\./);
  assert.match(prompt, /Each day must include ALL subjects\./);
  assert.match(prompt, /Total study time per day MUST equal exactly 4 hours\./);
  assert.doesNotMatch(prompt, /multiple plans|alternative schedules|plan comparisons/i);

  let receivedPrompt;
  const result = await generateStudyPlan(data, async (value) => {
    receivedPrompt = value;
    return '{"2026-12-01":[]}';
  });
  assert.equal(receivedPrompt, prompt);
  assert.deepEqual(result, { "2026-12-01": [] });
});

test("invalid Gemini JSON is rejected with a controlled error", async () => {
  await assert.rejects(
    generateStudyPlan({ examName: "Test", examDate: "2026-01-02", subjects: [], hoursPerDay: 1, difficulty: {} }, async () => "not json"),
    { message: "Gemini returned invalid JSON", statusCode: 502 }
  );
});
