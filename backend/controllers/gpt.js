const axios = require("axios");
const dayjs = require("dayjs");
require("dotenv").config();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

async function generateAndSaveStudyPlan(data) {
  console.log("📬 Generating study plan...");

  const { examName, examDate, subjects, hoursPerDay, difficulty } = data;
  console.log("Request payload:", data);

  const subjectList = Object.keys(subjects);

  const difficultyStr = Object.entries(difficulty)
    .map(([sub, diff]) => `${sub}: ${diff}`)
    .join(", ");

  const todayStr = dayjs().format("YYYY-MM-DD");

  const prompt = `
You are an AI assistant that only outputs valid JSON.

Generate a personalized study plan for the following:

- Exam: ${examName}
- Exam Date: ${examDate}
- Subjects (use EXACTLY as given, no changes in name or additions): ${subjects.join(
    ", "
  )}
- Exactly ${hoursPerDay} hours per day
- Subject difficulty (1 = easiest, 5 = hardest): ${difficultyStr}

Rules:
1. Use ONLY the subjects listed above. DO NOT ADD or guess any new subjects (e.g., Physics, Language) that are not present in the input list.
2. Use the subject names **EXACTLY as provided** — do not reformat, rename, or change casing. For example, if it's "maths", do not output "Math" or "Mathematics".
3. Every day (from today to the exam date) must include **all listed subjects**, with hours proportionally distributed based on difficulty.
4. Each day's total study time must be **exactly ${hoursPerDay} hours**.
5. Allocate time so harder subjects (difficulty 5) get more time, and easier ones (difficulty 1) get less.
6. Output STRICTLY valid JSON. No markdown, no pre-text, no explanation.
7. Use **actual date strings in YYYY-MM-DD format** as keys. For example:

{
  "2025-07-06": [
    { "subject": "maths", "hours": 3.00 }
  ]
}

8. Start from today's date (${todayStr}) and continue up to and including the exam date (${examDate}).
9. Output must include a separate entry for each date.
10. Use only 2 decimal formats (.00 or .50) for hours.
11. Again, do not add, rename, or omit any subject. Follow the input list exactly.
`;

  try {
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: "mistralai/mistral-7b-instruct",
        messages: [{ role: "user", content: prompt }],
      },
      {
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
      }
    );

    const generatedText = response.data.choices[0].message.content;
    console.log("📦 Raw AI response: ", generatedText);

    const cleanedText = generatedText.replace(/,\s*([}\]])/g, "$1");

    let parsedPlan;
    try {
      parsedPlan = JSON.parse(cleanedText);
      console.log("✅ Parsed study plan:", JSON.stringify(parsedPlan, null, 2));
    } catch (error) {
      console.error(
        "❌ Invalid JSON from AI:",
        error.message,
        "\n",
        cleanedText
      );
      throw new Error("Failed to parse JSON");
    }

    try {
      const token = data.token;
      const saveResponse = await axios.post(
        "http://localhost:5000/studyplans/create/ai",
        {
          ...data,
          startDate: new Date(),
          aiPlan: parsedPlan,
        },
        {
          headers: {
            Authorization: `Bearer ${data.token}`, // ✅ Send token here!
            "Content-Type": "application/json",
          },
        }
      );

      console.log("✅ Study plan saved successfully:", saveResponse.data);
    } catch (err) {
      console.error(
        "❌ POST to backend failed:",
        err.response?.data || err.message
      );
    }
  } catch (error) {
    if (error.response) {
      console.error("❌ OpenRouter Response Error:", {
        status: error.response.status,
        data: error.response.data,
      });
    } else {
      console.error("❌ OpenRouter General Error:", error.message);
    }
  }
}

module.exports = generateAndSaveStudyPlan;
