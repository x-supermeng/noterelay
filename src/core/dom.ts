import { sanitizeHTMLToDom } from "obsidian";

export function setSanitizedHtml(element: HTMLElement, html: string): void {
  element.empty();
  element.append(sanitizeHTMLToDom(html));
}

export function createSanitizedHost(html: string, tag: keyof HTMLElementTagNameMap = "div"): HTMLElement {
  const element = createEl(tag);
  element.append(sanitizeHTMLToDom(html));
  return element;
}
