import type { ParsedPage } from "./parse";

export interface TextChunk {
  page: number;
  content: string;
  isTable: boolean;
}

// ~300 tokens: small enough to be specific, big enough to carry context.
const TARGET_CHARS = 1200;
// Tables up to this size stay whole; bigger ones are split by rows with the header repeated.
const MAX_TABLE_CHARS = 3000;

interface Block {
  text: string;
  isTable: boolean;
}

/** Split page markdown into paragraphs and tables (consecutive lines starting with "|"). */
function toBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let table: string[] = [];
  const flushPara = () => {
    if (para.join("").trim()) blocks.push({ text: para.join("\n").trim(), isTable: false });
    para = [];
  };
  const flushTable = () => {
    if (table.length) blocks.push({ text: table.join("\n"), isTable: true });
    table = [];
  };
  for (const line of markdown.split(/\r?\n/)) {
    if (line.trim().startsWith("|")) {
      flushPara();
      table.push(line.trim());
    } else {
      flushTable();
      if (line.trim() === "") flushPara();
      else para.push(line);
    }
  }
  flushPara();
  flushTable();
  return blocks;
}

/** Split a large Markdown table into row groups, repeating the header (+ separator) in each. */
function splitTable(table: string): string[] {
  const lines = table.split("\n");
  const hasSeparator = lines.length > 1 && /^\|[\s:|-]+\|$/.test(lines[1]);
  const header = hasSeparator ? lines.slice(0, 2) : lines.slice(0, 1);
  const rows = lines.slice(header.length);
  const parts: string[] = [];
  let current: string[] = [];
  for (const row of rows) {
    if (current.length && [...header, ...current, row].join("\n").length > MAX_TABLE_CHARS) {
      parts.push([...header, ...current].join("\n"));
      current = [];
    }
    current.push(row);
  }
  if (current.length) parts.push([...header, ...current].join("\n"));
  return parts;
}

/**
 * Chunk each page separately so every chunk has exactly one page number (needed for citations).
 * Paragraphs are packed up to TARGET_CHARS; tables are their own chunks so rows stay with their header.
 */
export function chunkPages(pages: ParsedPage[]): TextChunk[] {
  const chunks: TextChunk[] = [];
  for (const { page, markdown } of pages) {
    let buffer: string[] = [];
    const flush = () => {
      const content = buffer.join("\n\n").trim();
      if (content) chunks.push({ page, content, isTable: false });
      buffer = [];
    };
    for (const block of toBlocks(markdown)) {
      if (block.isTable) {
        flush();
        const parts = block.text.length > MAX_TABLE_CHARS ? splitTable(block.text) : [block.text];
        // Keep the heading/sentence just before a table with it: it usually says what the table is.
        const caption = chunks.length && !chunks[chunks.length - 1].isTable && chunks[chunks.length - 1].page === page
          ? lastLine(chunks[chunks.length - 1].content)
          : "";
        for (const part of parts) chunks.push({ page, content: caption ? `${caption}\n\n${part}` : part, isTable: true });
        continue;
      }
      if (buffer.length && [...buffer, block.text].join("\n\n").length > TARGET_CHARS) flush();
      // A single paragraph longer than the target is split on sentence boundaries.
      if (block.text.length > TARGET_CHARS) {
        for (const piece of splitLong(block.text)) {
          buffer.push(piece);
          flush();
        }
      } else {
        buffer.push(block.text);
      }
    }
    flush();
  }
  return chunks;
}

function lastLine(text: string): string {
  const line = text.split("\n").filter((l) => l.trim()).pop() ?? "";
  return line.length <= 200 ? line : "";
}

function splitLong(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let current = "";
  for (const s of sentences) {
    if (current && (current + s).length > TARGET_CHARS) {
      out.push(current.trim());
      current = "";
    }
    // A "sentence" with no punctuation longer than the target: hard split.
    if (s.length > TARGET_CHARS) {
      for (let i = 0; i < s.length; i += TARGET_CHARS) out.push(s.slice(i, i + TARGET_CHARS).trim());
      continue;
    }
    current += s;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/** What gets embedded: the chunk plus its document name and page, which improves retrieval. */
export function embeddingText(documentName: string, chunk: TextChunk): string {
  return `Document: ${documentName}\nPage: ${chunk.page}\n\n${chunk.content}`;
}
