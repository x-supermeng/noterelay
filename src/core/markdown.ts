import MarkdownIt from "markdown-it";
import type { ParsedNote } from "../types";

const parser = new MarkdownIt({ html: false, linkify: true, typographer: true });

export function transformOutsideCode(markdown: string, transform: (segment: string) => string): string {
  const lines = markdown.split("\n");
  const output: string[] = [];
  let buffer: string[] = [];
  let fenceChar: "`" | "~" | undefined;
  let fenceLength = 0;

  const flushBuffer = (): void => {
    if (!buffer.length) return;
    output.push(transformOutsideInlineCode(buffer.join("\n"), transform));
    buffer = [];
  };

  for (const line of lines) {
    const openMatch = !fenceChar ? line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) : null;
    if (openMatch) {
      const marker = openMatch[1];
      const info = openMatch[2] ?? "";
      if (marker[0] === "`" && info.includes("`")) {
        buffer.push(line);
        continue;
      }
      flushBuffer();
      fenceChar = marker[0] as "`" | "~";
      fenceLength = marker.length;
      output.push(line);
      continue;
    }

    if (fenceChar) {
      output.push(line);
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = undefined;
        fenceLength = 0;
      }
      continue;
    }

    buffer.push(line);
  }

  flushBuffer();
  return output.join("\n");
}

function transformOutsideInlineCode(segment: string, transform: (text: string) => string): string {
  let result = "";
  let cursor = 0;
  let plainStart = 0;

  while (cursor < segment.length) {
    if (segment[cursor] !== "`") {
      cursor += 1;
      continue;
    }
    let runEnd = cursor;
    while (runEnd < segment.length && segment[runEnd] === "`") runEnd += 1;
    const tickCount = runEnd - cursor;
    const closeIndex = findClosingBackticks(segment, runEnd, tickCount);
    if (closeIndex === -1) {
      cursor = runEnd;
      continue;
    }
    if (cursor > plainStart) result += transform(segment.slice(plainStart, cursor));
    result += segment.slice(cursor, closeIndex + tickCount);
    cursor = closeIndex + tickCount;
    plainStart = cursor;
  }

  if (plainStart < segment.length) result += transform(segment.slice(plainStart));
  return result;
}

function findClosingBackticks(text: string, from: number, tickCount: number): number {
  let index = from;
  while (index < text.length) {
    if (text[index] === "\n" && text[index + 1] === "\n") return -1;
    if (text[index] !== "`") {
      index += 1;
      continue;
    }
    let end = index;
    while (end < text.length && text[end] === "`") end += 1;
    if (end - index === tickCount) return index;
    index = end;
  }
  return -1;
}

export function normalizeObsidianMarkdown(markdown: string): string {
  const normalized = markdown
    .replace(/\r\n?/g, "\n")
    .replace(/^---[ \t]*\n(?:[\s\S]*?\n)?---[ \t]*(?:\n|$)/, "");
  return transformOutsideCode(normalized, (segment) =>
    segment
      .replace(/!\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_all, path: string, alt?: string) => {
        const cleanPath = path.trim();
        const label = alt?.trim() || cleanPath;
        return `![${label}](${markdownImageDestination(cleanPath)})`;
      })
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_all, target: string, label: string) => {
        const cleanTarget = target.trim();
        return `[${label}](${markdownImageDestination(cleanTarget)})`;
      })
      .replace(/\[\[([^\]]+)\]\]/g, (_all, target: string) => {
        const cleanTarget = target.trim();
        return `[${cleanTarget}](${markdownImageDestination(cleanTarget)})`;
      })
  );
}

function markdownImageDestination(src: string): string {
  if (!/[\s()<>]/.test(src)) return src;
  return `<${src.replace(/>/g, "%3E")}>`;
}

function extractFirstH1(markdown: string): string | undefined {
  let fenceChar: "`" | "~" | undefined;
  let fenceLength = 0;

  for (const line of markdown.split("\n")) {
    const openMatch = !fenceChar ? line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) : null;
    if (openMatch && !(openMatch[1][0] === "`" && (openMatch[2] ?? "").includes("`"))) {
      fenceChar = openMatch[1][0] as "`" | "~";
      fenceLength = openMatch[1].length;
      continue;
    }
    if (fenceChar) {
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = undefined;
        fenceLength = 0;
      }
      continue;
    }
    const heading = line.match(/^ {0,3}#(?!#)[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
    if (heading?.[1]?.trim()) return heading[1].trim();
  }
  return undefined;
}

function stripMarkdown(markdown: string): string {
  const parsed = new DOMParser().parseFromString(parser.render(markdown), "text/html");
  return (parsed.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

export function parseNote(source: string, fallbackTitle: string): ParsedNote {
  const markdown = normalizeObsidianMarkdown(source);
  const heading = extractFirstH1(markdown);
  return {
    title: heading ?? fallbackTitle,
    source,
    markdown,
    html: parser.render(markdown),
    plainText: stripMarkdown(markdown)
  };
}
