import MarkdownIt from "markdown-it";
import { transformOutsideCode } from "../../../core/markdown";
import type { Frontmatter, ParsedBlock } from "./types";

export interface ParsedMarkdown {
  frontmatter: Frontmatter;
  blocks: ParsedBlock[];
}

type MdToken = {
  type: string;
  tag: string;
  nesting: number;
  content: string;
  attrs: [string, string][] | null;
  children: MdToken[] | null;
  markup?: string;
  info?: string;
  attrGet?: (name: string) => string | null;
};

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  breaks: false
});

const CALLOUT_ATTR_KEYS = new Set([
  "title",
  "subtitle",
  "kicker",
  "number",
  "step",
  "command",
  "label",
  "src",
  "alt",
  "caption"
]);

export function parseMarkdown(input: string): ParsedMarkdown {
  const { frontmatter, body } = extractFrontmatter(input.replace(/\r\n?/g, "\n"));
  const preprocessed = preprocessMarkdown(body);
  const normalizedBody = normalizeObsidianSyntax(preprocessed);
  const tokens = md.parse(normalizedBody, {}) as MdToken[];
  return { frontmatter, blocks: tokensToBlocks(tokens) };
}

function tokensToBlocks(tokens: MdToken[]): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index];

    if (token.type === "heading_open") {
      const inlineToken = tokens[index + 1];
      blocks.push({
        type: "heading",
        level: Number(token.tag.replace("h", "")) || 2,
        text: inlineToken?.content?.trim() || ""
      });
      index += 3;
      continue;
    }

    if (token.type === "paragraph_open") {
      const inlineToken = tokens[index + 1];
      const image = singleImageFromInline(inlineToken);
      if (image) {
        blocks.push(image);
      } else if (inlineToken?.content?.trim()) {
        blocks.push({ type: "paragraph", text: inlineToken.content.trim() });
      }
      index = skipUntil(tokens, index, "paragraph_close") + 1;
      continue;
    }

    if (token.type === "bullet_list_open" || token.type === "ordered_list_open") {
      const end = findMatchingClose(tokens, index);
      blocks.push(parseList(tokens.slice(index, end + 1), token.type === "ordered_list_open"));
      index = end + 1;
      continue;
    }

    if (token.type === "blockquote_open") {
      const end = findMatchingClose(tokens, index);
      blocks.push(parseQuoteOrCallout(tokens.slice(index + 1, end)));
      index = end + 1;
      continue;
    }

    if (token.type === "fence" || token.type === "code_block") {
      blocks.push({
        type: "code",
        language: (token.info || "").trim().split(/\s+/)[0] || "",
        code: token.content.replace(/\n$/, "")
      });
      index++;
      continue;
    }

    if (token.type === "table_open") {
      const end = findMatchingClose(tokens, index);
      blocks.push(parseTable(tokens.slice(index, end + 1)));
      index = end + 1;
      continue;
    }

    if (token.type === "hr") {
      blocks.push({ type: "rule" });
      index++;
      continue;
    }

    index++;
  }

  return blocks;
}

function parseList(tokens: MdToken[], ordered: boolean): ParsedBlock {
  const items: Array<{ text: string; checked?: boolean }> = [];
  let itemDepth = 0;
  let currentLines: string[] = [];
  const listStack: Array<{ ordered: boolean; count: number }> = [];

  const flush = (): void => {
    const text = currentLines.join("\n").trim();
    currentLines = [];
    if (!text) return;
    const task = text.match(/^\[([ xX])]\s+([\s\S]+)$/);
    items.push(task
      ? { text: task[2].trim(), checked: task[1].toLowerCase() === "x" }
      : { text });
  };

  for (const token of tokens) {
    if (token.type === "bullet_list_open" || token.type === "ordered_list_open") {
      listStack.push({ ordered: token.type === "ordered_list_open", count: 0 });
      continue;
    }
    if (token.type === "bullet_list_close" || token.type === "ordered_list_close") {
      listStack.pop();
      continue;
    }
    if (token.type === "list_item_open") {
      if (itemDepth === 0) flush();
      const topList = listStack[listStack.length - 1];
      if (topList) topList.count += 1;
      itemDepth++;
      continue;
    }
    if (token.type === "list_item_close") {
      itemDepth--;
      if (itemDepth === 0) flush();
      continue;
    }
    if (itemDepth > 0 && token.type === "inline") {
      const clean = token.content.replace(/\s+/g, " ").trim();
      if (!clean) continue;
      if (listStack.length > 1) {
        const topList = listStack[listStack.length - 1];
        const indent = "\u00a0\u00a0".repeat(listStack.length - 1);
        const subMarker = topList?.ordered ? `${topList.count}. ` : "• ";
        currentLines.push(`${indent}${subMarker}${clean}`);
      } else {
        currentLines.push(clean);
      }
      continue;
    }
    if (itemDepth > 0 && (token.type === "fence" || token.type === "code_block")) {
      const codeLines = token.content.replace(/\n$/, "").split("\n");
      for (const codeLine of codeLines) {
        const trimmed = codeLine.trimEnd();
        if (trimmed) currentLines.push(wrapInlineCodeLiteral(trimmed));
      }
    }
  }

  flush();
  return { type: "list", ordered, items };
}

function wrapInlineCodeLiteral(value: string): string {
  const runs: string[] = value.match(/`+/g) ?? [];
  const maxRun = runs.reduce((max, run) => Math.max(max, run.length), 0);
  const ticks = "`".repeat(maxRun + 1);
  const pad = value.startsWith("`") || value.endsWith("`") ? " " : "";
  return `${ticks}${pad}${value}${pad}${ticks}`;
}

function parseQuoteOrCallout(tokens: MdToken[]): ParsedBlock {
  const lines: string[] = [];
  for (const token of tokens) {
    if (token.type === "inline") {
      for (const line of token.content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed) lines.push(trimmed);
      }
    } else if (token.type === "fence" || token.type === "code_block") {
      for (const line of token.content.replace(/\n$/, "").split("\n")) {
        if (line.trim()) lines.push(wrapInlineCodeLiteral(line.trimEnd()));
      }
    }
  }
  const first = lines[0] ?? "";
  const callout = first.match(/^\[!([\w-]+)]\s*([+-])?\s*(.*)$/);
  if (!callout) {
    return { type: "quote", text: lines.join("\n") };
  }

  const kind = callout[1].toLowerCase();
  const title = callout[3]?.trim() || undefined;
  const attrs: Record<string, string> = {};
  const bodyLines: string[] = [];
  let parsingAttrs = true;
  for (const line of lines.slice(1)) {
    const attr = parsingAttrs ? line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/) : null;
    const key = attr?.[1]?.toLowerCase();
    if (attr && key && CALLOUT_ATTR_KEYS.has(key)) {
      attrs[key] = stripQuotes(attr[2].trim());
    } else {
      parsingAttrs = false;
      bodyLines.push(line);
    }
  }
  return { type: "callout", kind, title, attrs, body: bodyLines.join("\n").trim() };
}

function parseTable(tokens: MdToken[]): ParsedBlock {
  const headers: string[] = [];
  const rows: string[][] = [];
  let inHead = false;
  let inBody = false;
  let currentRow: string[] = [];

  for (const token of tokens) {
    if (token.type === "thead_open") inHead = true;
    if (token.type === "thead_close") inHead = false;
    if (token.type === "tbody_open") inBody = true;
    if (token.type === "tbody_close") inBody = false;
    if (token.type === "tr_open") {
      currentRow = [];
    }
    if (token.type === "inline") {
      if (inHead) {
        headers.push(token.content);
      } else if (inBody) {
        currentRow.push(token.content);
      }
    }
    if (token.type === "tr_close" && currentRow.length) {
      rows.push(currentRow);
    }
  }

  return { type: "table", headers, rows };
}

function singleImageFromInline(token: MdToken | undefined): ParsedBlock | undefined {
  const children = token?.children ?? [];
  const meaningful = children.filter((child) => child.type !== "softbreak" && child.type !== "hardbreak" && child.content.trim());
  const images = children.filter((child) => child.type === "image");
  if (images.length !== 1) return undefined;
  const image = images[0];
  const nonImageText = meaningful.filter((child) => child.type !== "image").map((child) => child.content).join(" ").trim();
  if (meaningful.length > 1 && !nonImageText) return undefined;
  const src = image.attrGet?.("src") || attrGet(image, "src") || "";
  let decodedSrc = src;
  try { decodedSrc = decodeURIComponent(src); } catch { /* Keep encoded src as fallback. */ }
  if (meaningful.length > 1 && nonImageText && !token?.content.includes(src) && !token?.content.includes(decodedSrc)) return undefined;
  return {
    type: "image",
    src,
    alt: image.content || attrGet(image, "alt") || "image",
    caption: nonImageText || undefined
  };
}

function skipUntil(tokens: MdToken[], start: number, closeType: string): number {
  for (let index = start + 1; index < tokens.length; index++) {
    if (tokens[index].type === closeType) return index;
  }
  return start;
}

function findMatchingClose(tokens: MdToken[], start: number): number {
  const open = tokens[start];
  const closeType = open.type.replace(/_open$/, "_close");
  let depth = 0;
  for (let index = start; index < tokens.length; index++) {
    if (tokens[index].type === open.type) depth++;
    if (tokens[index].type === closeType) {
      depth--;
      if (depth === 0) return index;
    }
  }
  return start;
}

function attrGet(token: MdToken, name: string): string | undefined {
  return token.attrs?.find(([key]) => key === name)?.[1];
}

function preprocessMarkdown(input: string): string {
  return transformOutsideCode(input, (segment) =>
    segment
      .replace(/^[ ]{0,3}(\*[ ]*\*[ ]*\*[* ]*)[ \t]*$/gm, "***")
      .replace(/^[ ]{0,3}(-[ ]*-[ ]*-[- ]*)[ \t]*$/gm, "---")
      .replace(/^[ ]{0,3}(_[ ]*_[ ]*_[_ ]*)[ \t]*$/gm, "___")
      .replace(/\*\*[ \t]+\*\*/g, " ")
      .replace(/\*{4,}/g, "")
  );
}

function normalizeObsidianSyntax(input: string): string {
  return transformOutsideCode(input, (segment) =>
    segment
      .replace(/!\[\[([^|\]]+)\|([^\]]+)\]\]/g, (_all, src: string, alt: string) => `![${alt.trim()}](${markdownImageDestination(src)})`)
      .replace(/!\[\[([^\]]+)\]\]/g, (_all, src: string) => `![${src.trim()}](${markdownImageDestination(src)})`)
      .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (_all, _target: string, label: string) => label.trim())
      .replace(/\[\[([^\]]+)\]\]/g, (_all, label: string) => label.trim())
  );
}

function markdownImageDestination(src: string): string {
  const clean = src.trim();
  if (!/[\s()<>]/.test(clean)) return clean;
  return `<${clean.replace(/>/g, "%3E")}>`;
}

function extractFrontmatter(input: string): { frontmatter: Frontmatter; body: string } {
  const match = input.match(/^---[ \t]*\n([\s\S]*?\n)?---[ \t]*(?:\n|$)/);
  if (!match) return { frontmatter: {}, body: input };

  const frontmatter: Frontmatter = {};
  const rawContent = match[1] ?? "";
  for (const line of rawContent.split("\n")) {
    const entry = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!entry) continue;
    frontmatter[entry[1]] = stripQuotes(entry[2].trim());
  }
  return { frontmatter, body: input.slice(match[0].length).replace(/^\n/, "") };
}

function stripQuotes(value: string): string {
  return value.replace(/^["']|["']$/g, "");
}
