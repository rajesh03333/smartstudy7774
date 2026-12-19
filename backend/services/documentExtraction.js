const fs = require("fs/promises");
const path = require("path");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

function normalizeText(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractText(filePath, extension) {
  if (extension === ".pdf") {
    const buffer = await fs.readFile(filePath);
    if (buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("The file is not a valid PDF");
    }
    const parsed = await pdfParse(buffer);
    const text = normalizeText(parsed.text);
    if (!text) throw new Error("No readable text could be extracted from this PDF");
    return text;
  }

  if (extension === ".docx") {
    const buffer = await fs.readFile(filePath);
    if (buffer.subarray(0, 2).toString("hex") !== "504b") {
      throw new Error("The file is not a valid DOCX document");
    }
    const result = await mammoth.extractRawText({ path: filePath });
    const text = normalizeText(result.value);
    if (!text) throw new Error("No readable text could be extracted from this DOCX");
    return text;
  }

  if (extension === ".txt") {
    const buffer = await fs.readFile(filePath);
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      text = new TextDecoder("windows-1252").decode(buffer);
    }
    text = normalizeText(text);
    if (!text) throw new Error("The text file is empty");
    return text;
  }

  throw new Error(`Unsupported document type: ${path.extname(filePath)}`);
}

module.exports = { extractText, normalizeText };
