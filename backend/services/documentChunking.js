const crypto = require("crypto");

const targetChars = Number(process.env.CHUNK_SIZE_CHARS) || 2400;
const overlapChars = Number(process.env.CHUNK_OVERLAP_CHARS) || 400;

function normalizeText(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function headingForChunk(text) {
  const firstLine = text.split("\n").find((line) => line.trim())?.trim() || "";
  return firstLine.length <= 120 &&
    (/^#{1,6}\s/.test(firstLine) || /^[A-Z][A-Z0-9 &/-]{3,80}:?$/.test(firstLine))
    ? firstLine.replace(/^#{1,6}\s*/, "")
    : "";
}

function splitText(text) {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const separators = ["\n\n", "\n", ". ", "? ", "! ", " "];
  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + targetChars, normalized.length);
    if (end < normalized.length) {
      let found = -1;
      for (const separator of separators) {
        const candidate = normalized.lastIndexOf(separator, end);
        if (candidate > start + Math.floor(targetChars * 0.6)) {
          found = candidate + separator.length;
          break;
        }
      }
      if (found > 0) end = found;
    }

    const chunkText = normalized.slice(start, end).trim();
    if (chunkText) chunks.push(chunkText);
    if (end >= normalized.length) break;

    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}

function chunkDocument(text) {
  return splitText(text).map((textValue, chunkIndex) => ({
    chunkIndex,
    text: textValue,
    heading: headingForChunk(textValue),
    contentHash: crypto.createHash("sha256").update(textValue).digest("hex"),
  }));
}

module.exports = { chunkDocument, normalizeText, splitText };
