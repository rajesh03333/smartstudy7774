const mongoose = require("mongoose");
const { getAtlasConnection } = require("../config/atlasConnection");

let DocumentChunk;

async function getDocumentChunkModel() {
  if (DocumentChunk) return DocumentChunk;
  const connection = await getAtlasConnection();
  DocumentChunk = connection.models.DocumentChunk ||
    connection.model("DocumentChunk", new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      documentId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      chunkIndex: { type: Number, required: true, min: 0 },
      text: { type: String, required: true, maxlength: 50000 },
      embedding: { type: [Number], required: true },
      pageNumber: { type: Number, default: null },
      pageStart: { type: Number, default: null },
      pageEnd: { type: Number, default: null },
      heading: { type: String, default: "" },
      contentHash: { type: String, required: true, index: true },
      documentHash: { type: String, default: "", index: true },
    }, { timestamps: true }));
  DocumentChunk.schema.index({ userId: 1, documentId: 1, chunkIndex: 1 });
  return DocumentChunk;
}

module.exports = { getDocumentChunkModel };
