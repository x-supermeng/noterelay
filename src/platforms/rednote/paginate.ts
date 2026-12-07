export function splitByHeading(markdown: string, level: 1 | 2): string[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const pages: string[] = [];
  let current: string[] = [];
  let fenceChar: "`" | "~" | undefined;
  let fenceLength = 0;
  const heading = new RegExp(`^ {0,3}#{${level}}(?!#)[ \\t]+.+?(?:[ \\t]+#+)?[ \\t]*$`);
  for (const line of lines) {
    const openMatch = !fenceChar ? line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) : null;
    if (openMatch && !(openMatch[1][0] === "`" && (openMatch[2] ?? "").includes("`"))) {
      fenceChar = openMatch[1][0] as "`" | "~";
      fenceLength = openMatch[1].length;
      current.push(line);
      continue;
    }
    if (fenceChar) {
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = undefined;
        fenceLength = 0;
      }
      current.push(line);
      continue;
    }
    const isPageHeading = heading.test(line);
    const keepWithLeadingTitle = level === 2 && isPageHeading && containsOnlyLeadingH1(current);
    if (isPageHeading && current.some((item) => item.trim()) && !keepWithLeadingTitle) {
      pages.push(current.join("\n").trim());
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.some((item) => item.trim())) pages.push(current.join("\n").trim());
  return (pages.length ? pages : [markdown]).flatMap(splitByHorizontalRule);
}

function containsOnlyLeadingH1(lines: string[]): boolean {
  const content = lines.filter((line) => line.trim());
  return content.length === 1 && /^ {0,3}#(?!#)[ \t]+.+?(?:[ \t]+#+)?[ \t]*$/.test(content[0] ?? "");
}

function findLeadingSectionHeading(lines: string[]): string | undefined {
  let fenceChar: "`" | "~" | undefined;
  let fenceLength = 0;
  for (const line of lines) {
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
    if (/^ {0,3}#{1,2}(?!#)[ \t]+/.test(line)) return line;
  }
  return undefined;
}

function splitByHorizontalRule(page: string): string[] {
  const lines = page.split("\n");
  const heading = findLeadingSectionHeading(lines);
  const result: string[] = [];
  let current: string[] = [];
  let fenceChar: "`" | "~" | undefined;
  let fenceLength = 0;
  for (const line of lines) {
    const openMatch = !fenceChar ? line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) : null;
    if (openMatch && !(openMatch[1][0] === "`" && (openMatch[2] ?? "").includes("`"))) {
      fenceChar = openMatch[1][0] as "`" | "~";
      fenceLength = openMatch[1].length;
      current.push(line);
      continue;
    }
    if (fenceChar) {
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = undefined;
        fenceLength = 0;
      }
      current.push(line);
      continue;
    }
    const isRule = /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line);
    if (isRule && current.some((item) => item.trim())) {
      result.push(current.join("\n").trim());
      current = heading ? [heading] : [];
    } else {
      current.push(line);
    }
  }
  if (current.some((item) => item.trim()) && !(current.length === 1 && current[0] === heading)) result.push(current.join("\n").trim());
  return result.length ? result : [page];
}
