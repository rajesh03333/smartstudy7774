const crypto = require("crypto");
const { chunkDocument } = require("./documentChunking");
const { embedTexts } = require("./embeddingService");
const { getDocumentChunkModel } = require("../models/DocumentChunk");

function documentHash(text) {
  return crypto.createHash("sha256").update(String(text || "")).digest("hex");
}

async function processDocument(document) {
  if (!document?.extractedText?.trim()) {
    document.ragStatus = "failed";
    document.ragError = "No usable extracted text is available";
    await document.save();
    return document;
  }

  document.ragStatus = "processing";
  document.ragError = "";
  await document.save();

  let fullHash = documentHash(document.extractedText);
  let DocumentChunk;

  try {
    const chunks = chunkDocument(document.extractedText);
    if (!chunks.length) throw new Error("No usable chunks could be created");

    DocumentChunk = await getDocumentChunkModel();
    const existing = await DocumentChunk.find({
      userId: document.userId,
      documentId: document._id,
    }).select("text contentHash chunkIndex embedding").lean();

    const unchanged = existing.length === chunks.length &&
      existing.every((item) => chunks[item.chunkIndex]?.contentHash === item.contentHash) &&
      existing.every((item) => item.text === chunks[item.chunkIndex]?.text);

    if (unchanged) {
      document.ragStatus = "ready";
      document.ragError = "";
      await document.save();
      return document;
    }

    const existingByHash = new Map(
      existing.map((item) => [item.contentHash, item.embedding])
    );
    const missingChunks = chunks.filter((chunk) => !existingByHash.has(chunk.contentHash));
    const missingEmbeddings = await embedTexts(
      missingChunks.map((chunk) => chunk.text),
      "RETRIEVAL_DOCUMENT"
    );
    const missingByHash = new Map(
      missingChunks.map((chunk, index) => [chunk.contentHash, missingEmbeddings[index]])
    );
    const embeddings = chunks.map((chunk) =>
      existingByHash.get(chunk.contentHash) || missingByHash.get(chunk.contentHash)
    );
    if (embeddings.some((embedding) => !embedding?.length)) {
      throw new Error("One or more chunk embeddings could not be generated");
    }

    const records = chunks.map((chunk, index) => ({
      userId: document.userId,
      documentId: document._id,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      embedding: embeddings[index],
      pageNumber: chunk.pageNumber ?? null,
      pageStart: chunk.pageStart ?? null,
      pageEnd: chunk.pageEnd ?? null,
      heading: chunk.heading || "",
      contentHash: chunk.contentHash,
      documentHash: fullHash,
    }));

    await DocumentChunk.insertMany(records);
    if (existing.length) {
      await DocumentChunk.deleteMany({
        _id: { $in: existing.map((item) => item._id) },
        userId: document.userId,
        documentId: document._id,
      });
    }

    document.ragStatus = "ready";
    document.ragError = "";
    await document.save();
  } catch (error) {
    if (DocumentChunk) {
      await DocumentChunk.deleteMany({
        userId: document.userId,
        documentId: document._id,
        documentHash: fullHash,
      }).catch(() => {});
    }
    document.ragStatus = "failed";
    document.ragError = error.statusCode === 503
      ? error.message
      : "Document chunking or embedding failed";
    await document.save();
  }

  return document;
}

async function deleteDocumentChunks(userId, documentId) {
  if (!process.env.ATLAS_URI) return;
  const DocumentChunk = await getDocumentChunkModel();
  await DocumentChunk.deleteMany({ userId, documentId });
}

module.exports = { processDocument, deleteDocumentChunks, documentHash };
