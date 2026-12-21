import fs from "node:fs/promises";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

export function extractLines(items) {
  // PDF.js supplies spaces and explicit line endings. Adjacent runs
  // can be individual glyphs or style changes inside a word.
  return items.map(({ str, hasEOL }) => (str ?? "") + (hasEOL ? "\n" : ""))
    .join("").normalize("NFKC").split("\n")
    .map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export function preparePages(lines) {
  // Restrict repairs for this publisher's custom font to its own layout.
  const toothbrush = lines[1]?.some(line => /Published by Toothbrush Publications/i.test(line))
    && /^Toothbrush Stories$/i.test(lines[2]?.[0] ?? "");
  return lines.map((rows, index) => {
    const pageNumber = index + 1;
    if (!toothbrush) return { pageNumber, text: rows.join(" ") };
    if (pageNumber === 1 && rows.length >= 2) {
      const title = rows.slice(0, -1).join(" ");
      // The author credit is overprinted, sometimes one doubled glyph at a time.
      const author = rows.at(-1).replace(/\b(?:([A-Za-z])\1){2,}\b/g,
        word => word.replace(/(.)\1/g, "$1"));
      return { pageNumber, title, text: title + ". By " + author + "." };
    }
    const text = rows.join("\n")
      .replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1")
      .replace(/\n/g, " ")
      .replace(/(^|\s),(?=lappy\b|lapped\b|lapping\b|lying\b|luffy\b|ind\b)/g, "$1f");
    return { pageNumber, text };
  });
}

export async function extractPdfText(pdfPath) {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(await fs.readFile(pdfPath)) });
  try {
    const pdf = await task.promise;
    const lines = [];
    const original = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      lines.push(extractLines(items));
      original.push({ pageNumber: i, text: items.map(item => item.str).join(" ").replace(/\s+/g, " ").trim() });
      page.cleanup();
    }
    const pages = preparePages(lines);
    return pages[0]?.title ? pages : original;
  } finally {
    await task.destroy();
  }
}
