const { GoogleGenAI } = require("@google/genai");

function createTextGenerator(client, getModel = () =>
  process.env.GEMINI_GENERATION_MODEL || process.env.GEMINI_MODEL
) {
  return async function generateText(prompt) {
    const model = getModel();
    if (!model) {
      const error = new Error("Gemini is not configured");
      error.statusCode = 500;
      throw error;
    }

    try {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
      });
      if (typeof response?.text !== "string" || !response.text.trim()) {
        throw new Error("Gemini returned no text");
      }
      return response.text;
    } catch(err) {
      console.log("Gemini failed:", err);
      const error = new Error("Gemini request failed");
      error.statusCode = 502;
      throw error;
    }
  };
}

async function generateText(prompt) {
  if (!process.env.GEMINI_API_KEY ||
    !(process.env.GEMINI_GENERATION_MODEL || process.env.GEMINI_MODEL)) {
    const error = new Error("Gemini is not configured");
    error.statusCode = 500;
    throw error;
  }

  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return createTextGenerator(client)(prompt);
}

module.exports = { createTextGenerator, generateText };
