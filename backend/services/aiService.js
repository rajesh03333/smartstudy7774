const { GoogleGenAI } = require("@google/genai");

function createTextGeneratorWithMetadata(client, getModel = () =>
  process.env.GEMINI_GENERATION_MODEL || process.env.GEMINI_MODEL
) {
  return async function generateTextWithMetadata(prompt) {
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
      const usage = response.usageMetadata || {};
      return {
        text: response.text,
        usage: {
          inputTokens: Number.isFinite(usage.promptTokenCount)
            ? usage.promptTokenCount
            : null,
          outputTokens: Number.isFinite(usage.candidatesTokenCount)
            ? usage.candidatesTokenCount
            : null,
          totalTokens: Number.isFinite(usage.totalTokenCount)
            ? usage.totalTokenCount
            : null,
        },
      };
    } catch (cause) {
      const error = new Error("Gemini request failed");
      error.statusCode = cause?.status === 429 || cause?.statusCode === 429
        ? 429
        : 502;
      error.cause = cause;
      throw error;
    }
  };
}

function createTextGenerator(client, getModel) {
  const generateTextWithMetadata = createTextGeneratorWithMetadata(client, getModel);
  return async function generateText(prompt) {
    return (await generateTextWithMetadata(prompt)).text;
  };
}

async function generateTextWithMetadata(prompt) {
  if (!process.env.GEMINI_API_KEY ||
    !(process.env.GEMINI_GENERATION_MODEL || process.env.GEMINI_MODEL)) {
    const error = new Error("Gemini is not configured");
    error.statusCode = 500;
    throw error;
  }

  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return createTextGeneratorWithMetadata(client)(prompt);
}

async function generateText(prompt) {
  return (await generateTextWithMetadata(prompt)).text;
}

module.exports = {
  createTextGenerator,
  createTextGeneratorWithMetadata,
  generateText,
  generateTextWithMetadata,
};
