import { appendStyle, makeHtmlWeChatCompatible, makeWenoteWeChatCompatible, stripElementAttrs, stripWenoteAttributesFallback, type WeChatCompatOptions } from "./wechatCompat";

const INLINE_PROPERTIES = [
  "display",
  "box-sizing",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "background",
  "background-color",
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-align",
  "text-decoration",
  "box-shadow",
  "white-space",
  "word-break",
  "overflow-wrap",
  "vertical-align"
];

export function inlineCustomCss(html: string, css: string, options: WeChatCompatOptions = {}): string {
  if (typeof document === "undefined") return stripWenoteAttributesFallback(html);
  const sanitizedCss = sanitizeCss(css);
  if (!sanitizedCss.trim()) return makeHtmlWeChatCompatible(html, options);

  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-10000px;top:0;width:695px;visibility:hidden;pointer-events:none;z-index:-1;";
  const style = document.createElement("style");
  style.textContent = sanitizedCss;
  const content = document.createElement("div");
  content.innerHTML = html;
  host.appendChild(style);
  host.appendChild(content);
  document.body.appendChild(host);

  try {
    content.querySelectorAll<HTMLElement>("*").forEach((element) => {
      const computed = window.getComputedStyle(element);
      const inline = INLINE_PROPERTIES
        .map((property) => [property, computed.getPropertyValue(property).trim()] as const)
        .filter(([, value]) => Boolean(value))
        .map(([property, value]) => `${property}:${value};`)
        .join("");
      if (inline) appendStyle(element, inline);
      applyResponsiveFallbacks(element);
    });
    makeWenoteWeChatCompatible(content, options);
    if (options.stripInternalAttrs ?? true) content.querySelectorAll<HTMLElement>("*").forEach(stripElementAttrs);
    return content.innerHTML;
  } finally {
    host.remove();
  }
}

export function stripWenoteAttributes(html: string, options: WeChatCompatOptions = {}): string {
  return makeHtmlWeChatCompatible(html, options);
}

export function sanitizeCss(css: string): string {
  return css
    .replace(/@import[^;]+;/gi, "")
    .replace(/@font-face\s*{[^}]*}/gi, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/position\s*:\s*(fixed|sticky)\s*;?/gi, "")
    .replace(/animation(?:-[\w-]+)?\s*:[^;]+;?/gi, "")
    .replace(/transition(?:-[\w-]+)?\s*:[^;]+;?/gi, "");
}

function applyResponsiveFallbacks(element: HTMLElement): void {
  const block = element.getAttribute("data-wenote-block");
  if (block === "shell") {
    appendStyle(element, "max-width:100%;overflow:visible;word-break:break-word;overflow-wrap:anywhere;");
  }
  if (block === "image") {
    appendStyle(element, "max-width:100%;overflow:visible;box-sizing:border-box;");
  }
  if (block === "table") {
    appendStyle(element, "max-width:100%;overflow:visible;box-sizing:border-box;");
  }
  if (element.tagName === "IMG") {
    const isBlockImage = Boolean(element.closest('[data-wenote-block="image"]'));
    appendStyle(element, `${isBlockImage ? "width:100%;" : ""}max-width:100%;height:auto;box-sizing:border-box;`);
  }
  if (element.tagName === "TABLE") {
    appendStyle(element, "width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;word-break:break-word;overflow-wrap:anywhere;");
  }
  if (element.tagName === "TD" || element.tagName === "TH") {
    appendStyle(element, "word-break:break-word;overflow-wrap:anywhere;box-sizing:border-box;");
  }
  if (element.tagName === "PRE" || element.tagName === "CODE") {
    appendStyle(element, "white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;");
  }
}
