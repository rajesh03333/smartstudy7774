const dayjs = require("dayjs");
const { generateText } = require("../services/aiService");

function buildStudyPlanPrompt(data) {
  const { examName, examDate, subjects, hoursPerDay, difficulty } = data;
  const difficultyStr = Object.entries(difficulty)
    .map(([sub, diff]) => `${sub}: ${diff}`)
    .join(", ");
  const todayStr = data.startDate
    ? dayjs(data.startDate).format("YYYY-MM-DD")
    : dayjs().format("YYYY-MM-DD");

  return `
SYSTEM INSTRUCTION:
You are a strict JSON generator.
You MUST return raw JSON only.
DO NOT wrap the output in \`\`\`json or \`\`\`.
DO NOT add explanations, comments, or text.

TASK:
Generate a personalized study plan using ONLY the data below.

INPUT:
Exam name: ${examName}
Exam date: ${examDate}
Subjects (use EXACT spelling and casing): ${subjects.join(", ")}
Daily study hours: ${hoursPerDay}
Subject difficulty (1 = easiest, 5 = hardest):
${difficultyStr}

RULES (MUST FOLLOW ALL):
1. Use ONLY the subjects listed above. Do NOT add, remove, rename, or modify subjects.
2. Subject names must match EXACTLY as provided.
3. Each day must include ALL subjects.
4. Total study time per day MUST equal exactly ${hoursPerDay} hours.
5. Harder subjects (difficulty 5) must get more time than easier ones (difficulty 1).
6. Start from today's date (${todayStr}) and include every date up to and including ${examDate}.
7. Use date keys in YYYY-MM-DD format.
8. Use only numeric hour values with .00 or .50 decimals.
9. Output ONLY valid JSON — no markdown, no backticks, no extra text.

OUTPUT FORMAT (EXAMPLE ONLY — DO NOT COPY VALUES):
{
  "2025-07-06": [
    { "subject": "maths", "hours": 3.00 },
    { "subject": "physics", "hours": 2.00 }
  ]
}

FINAL REMINDER:
Return RAW JSON only.
Do NOT use \`\`\`json or \`\`\`.
`;
}

async function generateStudyPlan(data, textGenerator = generateText) {
  const prompt = buildStudyPlanPrompt(data);
  const text = await textGenerator(prompt);
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error("Gemini returned invalid JSON");
    error.statusCode = 502;
    throw error;
  }
}

module.exports = { buildStudyPlanPrompt, generateStudyPlan };
