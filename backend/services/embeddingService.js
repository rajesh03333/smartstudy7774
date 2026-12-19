const { GoogleGenAI } = require("@google/genai");

function getEmbeddingModel() {
  return process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
}

function getDimensions() {
  const dimensions = Number(process.env.GEMINI_EMBEDDING_DIMENSIONS) || 3072;
  if (![768, 1536, 3072].includes(dimensions)) {
    throw new Error("GEMINI_EMBEDDING_DIMENSIONS must be 768, 1536, or 3072");
  }
  return dimensions;
}

async function requestEmbeddings(client, texts, taskType, dimensions) {
  let response;
  try {
    response = await client.models.embedContent({
      model: getEmbeddingModel(),
      contents: texts,
      config: {
        taskType,
        outputDimensionality: dimensions,
        title: taskType === "RETRIEVAL_DOCUMENT" ? "Smart Study Planner note" : undefined,
      },
    });
  } catch (cause) {
    const error = new Error("Gemini embedding request failed");
    error.statusCode = cause?.status === 429 ? 429 : 502;
    error.cause = cause;
    throw error;
  }

  const embeddings = Array.isArray(response?.embeddings)
    ? response.embeddings
    : [];
  if (embeddings.length !== texts.length) {
    throw new Error("Gemini returned an incomplete embedding result");
  }

  return embeddings.map((item, index) => {
    if (!Array.isArray(item?.values) || item.values.length === 0) {
      throw new Error(`Gemini returned an empty embedding for input ${index}`);
    }
    if (item.values.length !== dimensions) {
      throw new Error(
        `Gemini returned an incompatible embedding dimension (${item.values.length})`
      );
    }
    return item.values;
  });
}

async function embedTexts(texts, taskType = "RETRIEVAL_DOCUMENT") {
  if (!process.env.GEMINI_API_KEY) {
    const error = new Error(
      "Gemini is not configured. Set GEMINI_API_KEY on the backend."
    );
    error.statusCode = 503;
    throw error;
  }
  if (!Array.isArray(texts) || !texts.length) return [];

  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const dimensions = getDimensions();
  return requestEmbeddings(client, texts, taskType, dimensions);
}

async function embedDocument(text) {
  return (await embedTexts([text], "RETRIEVAL_DOCUMENT"))[0];
}

async function embedQuestion(question) {
  return (await embedTexts([question], "RETRIEVAL_QUERY"))[0];
}

module.exports = {
  embedTexts,
  embedDocument,
  embedQuestion,
  getEmbeddingModel,
  getDimensions,
  requestEmbeddings,
};
