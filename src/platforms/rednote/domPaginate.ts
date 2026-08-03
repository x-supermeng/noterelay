export function contentOverflows(content: HTMLElement): boolean {
  if (content.scrollHeight > content.clientHeight + 1) return true;
  const boundary = content.getBoundingClientRect().bottom;
  return Array.from(content.children).some((child) => child.getBoundingClientRect().bottom > boundary + 0.5);
}

export function movableContentNodes(content: HTMLElement): HTMLElement[] {
  const children = Array.from(content.children) as HTMLElement[];
  return children.filter((child, index) => !(index === 0 && /H[12]/.test(child.tagName)));
}

export function firstBodyNode(content: HTMLElement): ChildNode | null {
  const first = content.firstElementChild;
  return first && /H[12]/.test(first.tagName) ? first.nextSibling : first;
}

export function splitElementToFit(content: HTMLElement, element: HTMLElement): HTMLElement | undefined {
  const original = element.cloneNode(true) as HTMLElement;
  const textLength = textNodes(original).reduce((total, node) => total + (node.textContent?.length ?? 0), 0);
  if (textLength < 2) return undefined;

  let candidate = element;
  let low = 1;
  let high = textLength - 1;
  let best = 0;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const prefix = cloneTextRange(original, 0, middle);
    candidate.replaceWith(prefix);
    candidate = prefix;
    if (contentOverflows(content)) {
      high = middle - 1;
    } else {
      best = middle;
      low = middle + 1;
    }
  }
  if (!best) {
    candidate.replaceWith(element);
    return undefined;
  }

  const safeBoundary = findSafeTextBoundary(original.textContent || "", best);
  const prefix = cloneTextRange(original, 0, safeBoundary);
  const suffix = cloneTextRange(original, safeBoundary, textLength);
  candidate.replaceWith(prefix);
  if (contentOverflows(content) || !(prefix.textContent || "").trim() || !(suffix.textContent || "").trim()) {
    prefix.replaceWith(element);
    return undefined;
  }
  return suffix;
}

function findSafeTextBoundary(text: string, maximum: number): number {
  const floor = Math.max(1, maximum - 48);
  for (let index = maximum; index >= floor; index -= 1) {
    if (/[\s，。！？；、,.!?;：:）)\]}]/.test(text[index - 1] || "")) return index;
  }
  return maximum;
}

function cloneTextRange(source: HTMLElement, start: number, end: number): HTMLElement {
  const clone = source.cloneNode(false) as HTMLElement;
  const nodes = textNodes(source);
  if (!nodes.length || start >= end) return clone;
  const range = document.createRange();
  const startPoint = textOffsetPoint(nodes, start);
  const endPoint = textOffsetPoint(nodes, end);
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);
  clone.appendChild(range.cloneContents());
  return clone;
}

function textNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    nodes.push(node as Text);
    node = walker.nextNode();
  }
  return nodes;
}

function textOffsetPoint(nodes: Text[], offset: number): { node: Text; offset: number } {
  let remaining = offset;
  for (const node of nodes) {
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
  }
  const last = nodes[nodes.length - 1];
  return { node: last, offset: last.textContent?.length ?? 0 };
}
