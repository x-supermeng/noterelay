import { toPng } from "html-to-image";
import { zipSync } from "fflate";
import MarkdownIt from "markdown-it";
import { requestUrl } from "obsidian";
import { replaceAccountVariables } from "../../core/accountVariables";
import { copyPng } from "../../core/clipboard";
import { setSanitizedHtml } from "../../core/dom";
import { escapeAttr, escapeHtml } from "../../core/html";
import { blobToDataUrl } from "../../core/imageData";
import type { RednoteDateSettings, RenderContext, RednoteTemplateId } from "../../types";
import type { PlatformAdapter } from "../platform";
import { compactTableToFit, contentOverflows, firstBodyNode, movableContentNodes, splitElementToFit } from "./domPaginate";
import { splitByHeading } from "./paginate";
import { REDNOTE_IMAGE_SIZE, REDNOTE_PREVIEW_WIDTH as PREVIEW_WIDTH } from "./presets";

const markdown = new MarkdownIt({ html: false, linkify: true, typographer: true });
const TRANSPARENT_PIXEL = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
const layoutPromises = new WeakMap<HTMLElement, Promise<void>>();
const defaultImageRenderer = markdown.renderer.rules.image ?? ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));
interface RednoteMarkdownEnv {
  resolveImageSrc?: (src: string) => string;
  imageIndex?: number;
  sectionIndex?: number;
}

markdown.renderer.rules.image = (tokens, index, options, env: RednoteMarkdownEnv, self) => {
  const srcIndex = tokens[index].attrIndex("src");
  if (srcIndex >= 0) {
    const raw = tokens[index].attrs![srcIndex][1];
    let decoded = raw;
    try { decoded = decodeURIComponent(raw); } catch { /* Keep the original URL. */ }
    tokens[index].attrs![srcIndex][1] = env.resolveImageSrc ? env.resolveImageSrc(decoded) : decoded;
    tokens[index].attrSet("data-noterelay-source", decoded);
    const imageIndex = env.imageIndex ?? 0;
    tokens[index].attrSet("data-noterelay-image-key", `${env.sectionIndex ?? 0}:${imageIndex}:${decoded}`);
    env.imageIndex = imageIndex + 1;
    tokens[index].attrSet("loading", "eager");
  }
  return defaultImageRenderer(tokens, index, options, env, self);
};

export class RednoteAdapter implements PlatformAdapter {
  id = "rednote" as const;
  label = "小红书";

  render(context: RenderContext): HTMLElement {
    const { note, account, settings } = context;
    const imageSize = REDNOTE_IMAGE_SIZE;
    const resolvedMarkdown = replaceAccountVariables(note.markdown, account, { 标题: note.title, 主题名: context.theme.name });
    const pages = splitByHeading(resolvedMarkdown, settings.rednoteSplitHeading);
    const previewHeight = Math.round(PREVIEW_WIDTH * imageSize.height / imageSize.width);
    const root = createDiv();
    root.className = `noterelay-rednote noterelay-themed is-template-${settings.rednoteTemplateId}`;
    root.dataset.activeIndex = "0";
    root.setCssProps({ "--nr-card-width": `${PREVIEW_WIDTH}px` });

    const cards = createDiv();
    cards.className = "noterelay-rednote-cards";
    pages.forEach((page, index) => cards.appendChild(this.createCard(page, index, index, context, previewHeight)));

    const nav = createDiv();
    nav.className = "noterelay-card-nav";
    setSanitizedHtml(nav, `<button type="button" data-direction="prev" aria-label="上一页">←</button><span>${pages.length ? 1 : 0} / ${pages.length}</span><button type="button" data-direction="next" aria-label="下一页">→</button>`);
    nav.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-direction]");
      if (!button) return;
      const total = cards.querySelectorAll("[data-card-index]").length;
      const current = Number(root.dataset.activeIndex || 0);
      const next = button.dataset.direction === "next" ? Math.min(total - 1, current + 1) : Math.max(0, current - 1);
      root.dataset.activeIndex = String(next);
      cards.querySelectorAll<HTMLElement>("[data-card-index]").forEach((item, itemIndex) => item.toggleClass("is-active", itemIndex === next));
      const label = nav.querySelector("span");
      if (label) label.textContent = `${next + 1} / ${total}`;
      this.updateNavigation(nav, next, total);
    });
    this.updateNavigation(nav, 0, pages.length);
    root.append(cards);
    root.append(nav);
    this.attachImageControls(root, context);
    root.querySelectorAll<HTMLImageElement>("img").forEach((image) => {
      if (!image.complete) {
        image.addEventListener("load", () => {
          if (root.dataset.exporting === "true") return;
          if (root.dataset.layoutBalanced === "true") delete root.dataset.layoutBalanced;
          void this.ensureLayout(root, context).catch(() => undefined);
        }, { once: true });
      }
    });
    window.requestAnimationFrame(() => void this.ensureLayout(root, context).catch(() => undefined));
    return root;
  }

  async copy(context: RenderContext, root: HTMLElement): Promise<string> {
    await this.ensureLayout(root, context);
    await copyPng(await this.renderCurrentPng(root, context));
    return "当前小红书卡片已复制为 PNG";
  }

  async downloadCurrent(context: RenderContext, root: HTMLElement): Promise<string> {
    await this.ensureLayout(root, context);
    const active = Number(root.dataset.activeIndex || 0);
    downloadDataUrl(await this.renderCurrentPng(root, context), `${safeName(context.note.title)}-${active + 1}.png`);
    return "当前页已下载";
  }

  async downloadAll(context: RenderContext, root: HTMLElement): Promise<string> {
    await this.ensureLayout(root, context);
    const cards = Array.from(root.querySelectorAll<HTMLElement>(".noterelay-rednote-card"));
    if (!cards.length) throw new Error("没有可导出的卡片");
    const files: Record<string, Uint8Array> = {};
    for (let index = 0; index < cards.length; index += 1) {
      const dataUrl = await this.renderCardPng(cards[index], context);
      const base64 = dataUrl.split(",", 2)[1];
      if (!base64) throw new Error(`第 ${index + 1} 页图片数据无效`);
      files[`${safeName(context.note.title)}-${String(index + 1).padStart(2, "0")}.png`] = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    }
    const blob = new Blob([zipSync(files, { level: 6 })], { type: "application/zip" });
    downloadBlob(blob, `${safeName(context.note.title)}-全部页面.zip`);
    return `已将 ${cards.length} 页图片打包导出`;
  }

  private async renderCurrentPng(root: HTMLElement, context: RenderContext): Promise<string> {
    const card = root.querySelector<HTMLElement>(".noterelay-rednote-card.is-active");
    if (!card) throw new Error("找不到当前小红书卡片");
    return this.renderCardPng(card, context);
  }

  private createCard(page: string, index: number, sectionIndex: number, context: RenderContext, previewHeight: number): HTMLElement {
    const { account, settings, theme } = context;
    const tokens = theme.tokens;
    const imageSize = REDNOTE_IMAGE_SIZE;
    const card = createEl("article");
    card.className = `noterelay-rednote-card red-image-preview${index === 0 ? " is-active" : ""}`;
    card.dataset.cardIndex = String(index);
    card.dataset.sectionIndex = String(sectionIndex);
    card.dataset.exportWidth = String(imageSize.width);
    card.dataset.exportHeight = String(imageSize.height);
    card.setCssProps({
      "--nr-card-width": `${PREVIEW_WIDTH}px`,
      "--nr-card-height": `${previewHeight}px`,
      "--nr-card-padding": `${tokens.cardPadding}px`,
      "--nr-card-background": tokens.background,
      "--nr-background-opacity": String(settings.rednoteBackgroundOpacity),
      "--nr-card-text": tokens.text,
      "--nr-card-font": settings.rednoteFontFamily || tokens.fontFamily,
      "--nr-card-heading-font": settings.rednoteFontFamily || tokens.headingFontFamily,
      "--nr-card-font-size": `${settings.rednoteFontSize || tokens.baseFontSize}px`,
      "--nr-card-line-height": String(tokens.lineHeight),
      "--nr-card-radius": `${tokens.radius}px`,
      "--nr-accent": tokens.accent,
      "--nr-surface": tokens.surface,
      "--nr-border": tokens.border,
      "--nr-image-radius": `${tokens.rednoteImage?.radius ?? 0}px`,
      "--nr-image-border-width": `${tokens.rednoteImage?.borderWidth ?? 0}px`,
      "--nr-image-border-color": tokens.rednoteImage?.borderColor ?? tokens.border,
      "--nr-muted": tokens.muted,
      "--nr-title": tokens.title ?? tokens.text,
      "--nr-code": tokens.code ?? tokens.surface,
      "--nr-quote-background": tokens.quoteBackground ?? "transparent",
      "--nr-card-shadow": tokens.glow ?? "0 4px 12px rgba(0,0,0,.1)"
    });
    if (settings.rednoteFontColor) card.setCssProps({ "--nr-font-color": settings.rednoteFontColor });
    const background = renderCardBackground(settings.rednoteBackgroundImage, settings.rednoteBackgroundScale, settings.rednoteBackgroundPosition);
    const header = renderCardHeader(settings.rednoteTemplateId, account?.name ?? "创作者", account?.handle ?? "", account?.avatarUrl ?? "", settings.rednoteDate);
    const footer = renderCardFooter(settings.rednoteTemplateId, account?.signature || "夜半过后，光明便启程", account?.handle?.trim() ?? "", account?.name || "创作者");
    setSanitizedHtml(card, `${background}${header}<section class="red-preview-content"><main class="noterelay-card-content red-content-section red-section-active">${markdown.render(page, { resolveImageSrc: context.resolveImageSrc, imageIndex: 0, sectionIndex })}</main></section>${footer}`);
    const overrides = context.notePath ? settings.rednoteImageWidths[context.notePath] : undefined;
    const radii = context.notePath ? settings.rednoteImageRadii[context.notePath] : undefined;
    card.querySelectorAll<HTMLImageElement>(".noterelay-card-content img[data-noterelay-image-key]").forEach((image) => {
      const imageKey = image.dataset.noterelayImageKey || "";
      const width = overrides?.[imageKey];
      if (Number.isFinite(width)) this.applyImageWidth(image, width);
      this.applyImageRadius(image, radii?.[imageKey]);
    });
    return card;
  }

  private ensureLayout(root: HTMLElement, context: RenderContext): Promise<void> {
    const existing = layoutPromises.get(root);
    if (existing) return existing;
    const promise = (async () => {
      if (!root.isConnected) await nextAnimationFrame();
      await document.fonts?.ready;
      await waitForImages(root);
      if (root.dataset.layoutBalanced === "true") return;
      this.balanceCards(root, context);
      root.dataset.layoutBalanced = "true";
      if (context.rednoteFocusImageKey) this.revealImage(root, context.rednoteFocusImageKey);
      root.dispatchEvent(new CustomEvent("noterelay-rednote-layout"));
    })();
    layoutPromises.set(root, promise);
    void promise.then(
      () => { if (layoutPromises.get(root) === promise) layoutPromises.delete(root); },
      () => { if (layoutPromises.get(root) === promise) layoutPromises.delete(root); }
    );
    return promise;
  }

  private balanceCards(root: HTMLElement, context: RenderContext): void {
    const host = root.querySelector<HTMLElement>(".noterelay-rednote-cards");
    const nav = root.querySelector<HTMLElement>(".noterelay-card-nav");
    if (!host) return;
    let cardIndex = 0;
    let operations = 0;
    while (cardIndex < host.querySelectorAll(".noterelay-rednote-card").length && operations < 500) {
      const cards = Array.from(host.querySelectorAll<HTMLElement>(".noterelay-rednote-card"));
      const card = cards[cardIndex];
      card.addClass("is-measuring");
      const content = card.querySelector<HTMLElement>(".noterelay-card-content");
      this.applyContentSafeHeight(card);
      while (content && contentOverflows(content) && operations < 500) {
        operations += 1;
        const bodyNodes = movableContentNodes(content);
        if (!bodyNodes.length) break;
        const last = bodyNodes[bodyNodes.length - 1];
        const isTable = last.instanceOf(HTMLTableElement);
        const hasOnlySectionHeadingsBefore = bodyNodes.slice(0, -1).every((node) => /^H[3-6]$/.test(node.tagName));
        const canFillCurrentCard = bodyNodes.length === 1 || (isTable && hasOnlySectionHeadingsBefore);
        let overflowNode: HTMLElement | undefined;
        if (isTable && canFillCurrentCard && compactTableToFit(content, last)) continue;
        if (canFillCurrentCard) overflowNode = splitElementToFit(content, last);
        if (canFillCurrentCard && !overflowNode) {
          last.addClass("is-overflow-fallback");
          break;
        }
        if (!overflowNode) {
          overflowNode = last;
          overflowNode.remove();
        }
        const nextCard = this.ensureContinuationCard(host, card, context);
        const nextContent = nextCard.querySelector<HTMLElement>(".noterelay-card-content");
        if (!nextContent) break;
        nextContent.insertBefore(overflowNode, firstBodyNode(nextContent));
        let trailing = movableContentNodes(content).at(-1);
        while (trailing && /^H[3-6]$/.test(trailing.tagName)) {
          trailing.remove();
          nextContent.insertBefore(trailing, firstBodyNode(nextContent));
          trailing = movableContentNodes(content).at(-1);
        }
      }
      card.removeClass("is-measuring");
      cardIndex += 1;
    }
    const cards = Array.from(host.querySelectorAll<HTMLElement>(".noterelay-rednote-card"));
    const active = Math.min(Number(root.dataset.activeIndex || 0), Math.max(0, cards.length - 1));
    root.dataset.activeIndex = String(active);
    cards.forEach((card, index) => {
      card.dataset.cardIndex = String(index);
      card.toggleClass("is-active", index === active);
    });
    const label = nav?.querySelector("span");
    if (label) label.textContent = `${active + 1} / ${cards.length}`;
    if (nav) this.updateNavigation(nav, active, cards.length);
  }

  private applyContentSafeHeight(card: HTMLElement): void {
    const content = card.querySelector<HTMLElement>(".noterelay-card-content");
    const footer = card.querySelector<HTMLElement>(".red-preview-footer");
    if (!content || !footer) return;
    footer.removeClass("is-wrapping");
    if (footer.scrollWidth > footer.clientWidth + 1) footer.addClass("is-wrapping");
    content.style.removeProperty("height");
    const layoutHeight = content.clientHeight;
    const footerSafeHeight = Math.floor(footer.getBoundingClientRect().top - content.getBoundingClientRect().top - 8);
    content.style.height = `${Math.max(1, Math.min(layoutHeight, footerSafeHeight))}px`;
  }

  private ensureContinuationCard(host: HTMLElement, current: HTMLElement, context: RenderContext): HTMLElement {
    const sectionIndex = current.dataset.sectionIndex || "0";
    const next = current.nextElementSibling;
    if (next instanceof HTMLElement && next.matches(".noterelay-rednote-card") && next.dataset.sectionIndex === sectionIndex) return next;
    const total = host.querySelectorAll(".noterelay-rednote-card").length;
    const previewHeight = Math.round(PREVIEW_WIDTH * REDNOTE_IMAGE_SIZE.height / REDNOTE_IMAGE_SIZE.width);
    const card = this.createCard("", total, Number(sectionIndex), context, previewHeight);
    card.removeClass("is-active");
    const sourceHeading = current.querySelector<HTMLElement>(".noterelay-card-content > h2")
      ?? current.querySelector<HTMLElement>(".noterelay-card-content > h1");
    const target = card.querySelector<HTMLElement>(".noterelay-card-content");
    if (sourceHeading && target) {
      const heading = sourceHeading.cloneNode(true) as HTMLElement;
      const sectionCards = Array.from(host.querySelectorAll<HTMLElement>(`.noterelay-rednote-card[data-section-index="${sectionIndex}"]`));
      const baseTitle = (sourceHeading.textContent || "").replace(/（续(?:\s*\d+)?）$/, "");
      heading.textContent = `${baseTitle}（续${sectionCards.length > 1 ? ` ${sectionCards.length}` : ""}）`;
      target.appendChild(heading);
    }
    host.insertBefore(card, next);
    return card;
  }

  private async renderCardPng(card: HTMLElement, context: RenderContext): Promise<string> {
    const rootEl = card.closest<HTMLElement>(".noterelay-rednote");
    if (rootEl) rootEl.dataset.exporting = "true";
    const wasActive = card.hasClass("is-active");
    const selectedImages = Array.from(card.querySelectorAll<HTMLImageElement>("[data-noterelay-selected]"));
    selectedImages.forEach((image) => image.removeAttribute("data-noterelay-selected"));
    card.addClass("is-active");
    let restoreImages: () => void = () => {};
    try {
      await waitForImages(card);
      restoreImages = await inlineImagesForExport(card, context);
      const exportWidth = Number(card.dataset.exportWidth || PREVIEW_WIDTH);
      const scaleMultiplier = Math.max(1, Math.min(3, context.settings.rednoteCopyScale || 2)) / 2;
      return await toPng(card, {
        pixelRatio: (exportWidth / PREVIEW_WIDTH) * scaleMultiplier,
        cacheBust: false,
        backgroundColor: context.theme.tokens.background,
        imagePlaceholder: TRANSPARENT_PIXEL,
        onImageErrorHandler: () => undefined
      });
    } finally {
      restoreImages();
      selectedImages.forEach((image) => image.setAttribute("data-noterelay-selected", ""));
      card.toggleClass("is-active", wasActive);
      if (rootEl) delete rootEl.dataset.exporting;
    }
  }

  private updateNavigation(nav: HTMLElement, active: number, total: number): void {
    const prev = nav.querySelector<HTMLButtonElement>("button[data-direction=prev]");
    const next = nav.querySelector<HTMLButtonElement>("button[data-direction=next]");
    if (prev) prev.disabled = active <= 0;
    if (next) next.disabled = active >= total - 1;
  }

  private attachImageControls(root: HTMLElement, context: RenderContext): void {
    const allImages = () => Array.from(root.querySelectorAll<HTMLImageElement>(".noterelay-card-content img[data-noterelay-image-key]"));
    const initialImages = allImages();
    if (!initialImages.length) return;
    initialImages.forEach((image) => image.addClass("is-adjustable-image"));

    const controls = createDiv({ cls: "noterelay-image-controls" });
    controls.createSpan({ cls: "noterelay-image-controls-label", text: "正文图片" });
    const selector = controls.createEl("select", { attr: { "aria-label": "选择正文图片", "data-rednote-image-select": "true" } });
    initialImages.forEach((image, index) => {
      const source = image.dataset.noterelaySource || image.alt || `图片 ${index + 1}`;
      const filename = source.split(/[\\/]/).pop()?.replace(/[?#].*$/, "") || `图片 ${index + 1}`;
      selector.createEl("option", { value: image.dataset.noterelayImageKey || "", text: `${index + 1}. ${image.alt || filename}` });
    });
    const autoButton = controls.createEl("button", { text: "自适应", attr: { type: "button" } });
    const presets = [50, 75, 100].map((width) => controls.createEl("button", { text: `${width}%`, attr: { type: "button", "data-image-width": String(width) } }));
    controls.createSpan({ cls: "noterelay-image-control-row-label", text: "宽度" });
    const slider = controls.createEl("input", { type: "range", attr: { min: "30", max: "100", step: "5", "aria-label": "图片宽度" } });
    const value = controls.createSpan({ cls: "noterelay-image-width-value" });
    controls.createSpan({ cls: "noterelay-image-control-row-label", text: "圆角" });
    const radiusSlider = controls.createEl("input", { type: "range", attr: { min: "0", max: "32", step: "1", "aria-label": "图片圆角" } });
    const radiusValue = controls.createSpan({ cls: "noterelay-image-radius-value" });
    const radiusReset = controls.createEl("button", { text: "圆角跟随主题", cls: "noterelay-image-radius-reset", attr: { type: "button" } });
    root.appendChild(controls);

    const themeRadius = context.theme.tokens.rednoteImage?.radius ?? 0;
    const noteOverrides = () => context.notePath ? context.settings.rednoteImageWidths[context.notePath] : undefined;
    const noteRadii = () => context.notePath ? context.settings.rednoteImageRadii[context.notePath] : undefined;
    const selectedImage = () => root.querySelector<HTMLImageElement>(`.noterelay-card-content img[data-noterelay-image-key="${CSS.escape(selector.value)}"]`);
    const measuredWidths = new Map<string, number>();
    const updateWidthStatus = () => {
      const image = selectedImage();
      if (!image) return;
      const requested = noteOverrides()?.[selector.value];
      const actual = this.effectiveImageWidth(image);
      if (actual !== undefined) measuredWidths.set(selector.value, actual);
      const displayedActual = actual ?? measuredWidths.get(selector.value);
      if (typeof requested === "number" && Number.isFinite(requested)) {
        slider.value = String(requested);
        value.textContent = displayedActual !== undefined && Math.abs(displayedActual - requested) >= 2
          ? `${requested}% · 实际 ${displayedActual}%`
          : `${requested}%`;
      } else {
        if (displayedActual !== undefined) slider.value = String(displayedActual);
        value.textContent = displayedActual !== undefined ? `自适应 · ${displayedActual}%` : "自适应";
      }
    };
    const scheduleWidthStatus = () => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(updateWidthStatus));
    };
    const selectImage = (imageKey: string) => {
      selector.value = imageKey;
      allImages().forEach((image) => {
        image.addClass("is-adjustable-image");
        image.toggleAttribute("data-noterelay-selected", image.dataset.noterelayImageKey === imageKey);
      });
      updateWidthStatus();
      updateRadiusStatus(noteRadii()?.[imageKey]);
    };
    const previewWidth = (width?: number) => {
      const image = selectedImage();
      if (!image) return;
      if (width === undefined) this.applyImageWidth(image);
      else this.applyImageWidth(image, width);
      value.textContent = width === undefined ? "自适应" : `${width}%`;
    };
    const commitWidth = (width?: number) => {
      const save = context.onRednoteImageWidthChange?.(selector.value, width);
      if (save) void save.then(scheduleWidthStatus, scheduleWidthStatus);
      else scheduleWidthStatus();
    };
    const updateRadiusStatus = (radius?: number) => {
      radiusSlider.value = String(radius ?? themeRadius);
      radiusValue.textContent = radius === undefined ? `主题 · ${themeRadius}px` : `${radius}px`;
      radiusReset.disabled = radius === undefined;
    };
    const previewRadius = (radius?: number) => {
      const image = selectedImage();
      if (!image) return;
      this.applyImageRadius(image, radius);
      updateRadiusStatus(radius);
    };
    const commitRadius = (radius?: number) => void context.onRednoteImageRadiusChange?.(selector.value, radius);

    root.addEventListener("click", (event) => {
      const image = (event.target as HTMLElement).closest<HTMLImageElement>(".noterelay-card-content img[data-noterelay-image-key]");
      if (!image) return;
      const imageKey = image.dataset.noterelayImageKey || "";
      selectImage(imageKey);
      this.revealImage(root, imageKey);
      scheduleWidthStatus();
    });
    selector.addEventListener("change", () => {
      selectImage(selector.value);
      this.revealImage(root, selector.value);
      scheduleWidthStatus();
    });
    autoButton.addEventListener("click", () => { previewWidth(); commitWidth(); });
    presets.forEach((button) => button.addEventListener("click", () => {
      const width = Number(button.dataset.imageWidth);
      slider.value = String(width);
      previewWidth(width);
      commitWidth(width);
    }));
    slider.addEventListener("input", () => previewWidth(Number(slider.value)));
    slider.addEventListener("change", () => commitWidth(Number(slider.value)));
    radiusSlider.addEventListener("input", () => previewRadius(Number(radiusSlider.value)));
    radiusSlider.addEventListener("change", () => commitRadius(Number(radiusSlider.value)));
    radiusReset.addEventListener("click", () => { previewRadius(); commitRadius(); });
    initialImages.forEach((image) => {
      image.addEventListener("load", scheduleWidthStatus, { once: true });
      if (image.complete) scheduleWidthStatus();
    });
    root.addEventListener("noterelay-rednote-layout", () => {
      selectImage(selector.value);
      scheduleWidthStatus();
    });
    const focusImageKey = context.rednoteFocusImageKey && initialImages.some((image) => image.dataset.noterelayImageKey === context.rednoteFocusImageKey)
      ? context.rednoteFocusImageKey
      : undefined;
    const initialImageKey = focusImageKey ?? (initialImages[0].dataset.noterelayImageKey || "");
    selectImage(initialImageKey);
    if (focusImageKey) this.revealImage(root, focusImageKey);
    scheduleWidthStatus();
  }

  private applyImageWidth(image: HTMLImageElement, width?: number): void {
    if (width === undefined) {
      image.style.removeProperty("--nr-image-width");
      image.removeClass("has-custom-size");
      return;
    }
    image.setCssProps({ "--nr-image-width": `${Math.max(30, Math.min(100, width))}%` });
    image.addClass("has-custom-size");
  }

  private applyImageRadius(image: HTMLImageElement, radius?: number): void {
    if (radius === undefined) {
      image.style.removeProperty("--nr-image-radius");
      return;
    }
    image.setCssProps({ "--nr-image-radius": `${Math.max(0, Math.min(32, radius))}px` });
  }

  private effectiveImageWidth(image: HTMLImageElement): number | undefined {
    const content = image.closest<HTMLElement>(".noterelay-card-content");
    const imageWidth = image.getBoundingClientRect().width;
    const contentWidth = content?.getBoundingClientRect().width ?? 0;
    if (imageWidth <= 0 || contentWidth <= 0) return undefined;
    return Math.max(1, Math.min(100, Math.round(imageWidth / contentWidth * 100)));
  }

  private revealImage(root: HTMLElement, imageKey: string): void {
    const image = root.querySelector<HTMLImageElement>(`.noterelay-card-content img[data-noterelay-image-key="${CSS.escape(imageKey)}"]`);
    const card = image?.closest<HTMLElement>(".noterelay-rednote-card");
    if (!card) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>(".noterelay-rednote-card"));
    const active = cards.indexOf(card);
    if (active < 0) return;
    root.dataset.activeIndex = String(active);
    cards.forEach((item, index) => item.toggleClass("is-active", index === active));
    const nav = root.querySelector<HTMLElement>(".noterelay-card-nav");
    const label = nav?.querySelector("span");
    if (label) label.textContent = `${active + 1} / ${cards.length}`;
    if (nav) this.updateNavigation(nav, active, cards.length);
  }
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
}

function renderCardHeader(template: RednoteTemplateId, name: string, handle: string, avatarUrl: string, date: RednoteDateSettings): string {
  if (template === "notes") return `<header class="red-preview-header red-notes-header"><section class="red-notes-bar"><span class="red-notes-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>备忘录</span></span><span class="red-notes-actions"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/></svg></span><span class="red-notes-more"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></span></section></header>`;
  const avatar = avatarUrl ? `<img src="${escapeAttr(avatarUrl)}" alt="用户头像">` : `<span class="red-avatar-placeholder"><span class="red-avatar-upload-icon">📷</span></span>`;
  const userId = handle.trim() ? `<small class="red-user-id">${escapeHtml(handle.trim())}</small>` : "";
  const dateText = date.mode === "custom" ? date.customDate.replace(/-0?/g, "/")
    : date.mode === "hidden" ? "" : new Date().toLocaleDateString("zh-CN");
  const postTime = dateText ? `<span class="red-user-right"><small class="red-post-time">${escapeHtml(dateText)}</small></span>` : "";
  return `<header class="red-preview-header"><section class="red-user-info"><section class="red-user-left"><span class="red-user-avatar">${avatar}</span><span class="red-user-meta${userId ? "" : " is-name-only"}"><span class="red-user-name-container"><strong class="red-user-name">${escapeHtml(name)}</strong><span class="red-verified-icon">✓</span></span>${userId}</span></section>${postTime}</section></header>`;
}

function renderCardFooter(template: RednoteTemplateId, signature: string, handle: string, authorName: string): string {
  if (template === "notes") return `<footer class="red-preview-footer red-notes-footer"><span class="red-notes-author">${escapeHtml(authorName)}</span></footer>`;
  const accountId = handle ? `<span class="red-footer-separator">|</span><span class="red-footer-text">${escapeHtml(handle)}</span>` : "";
  return `<footer class="red-preview-footer"><span class="red-footer-text">${escapeHtml(signature)}</span>${accountId}</footer>`;
}

function renderCardBackground(image: string, scale: number, position: { x: number; y: number }): string {
  if (!image) return "";
  const safeImage = escapeAttr(image);
  const safeScale = Math.max(1, Math.min(2, scale));
  const x = Number.isFinite(position.x) ? position.x : 0;
  const y = Number.isFinite(position.y) ? position.y : 0;
  return `<span class="red-card-background" style="background-image:url(&quot;${safeImage}&quot;);transform:translate(${x}px,${y}px) scale(${safeScale})"></span>`;
}

function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = createEl("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = createEl("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
  await Promise.all(images.map(async (image) => {
    if (image.complete) return;
    await Promise.race([
      image.decode().catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 3000))
    ]);
  }));
}

async function inlineImagesForExport(root: HTMLElement, context: RenderContext): Promise<() => void> {
  const changed: Array<{ image: HTMLImageElement; src: string }> = [];
  try {
    for (const image of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
      const originalSrc = image.src;
      if (!originalSrc || originalSrc.startsWith("data:")) continue;
      const source = image.dataset.noterelaySource || originalSrc;
      const isRemote = /^https?:\/\//i.test(source) || /^https?:\/\//i.test(originalSrc);
      let triedRemoteFetch = false;
      let dataUrl: string | undefined;
      if (context.resolveImageDataUrl) {
        if (isRemote) triedRemoteFetch = true;
        try { dataUrl = await context.resolveImageDataUrl(source); } catch { /* Fall through to browser conversion. */ }
      }
      if (!dataUrl && !triedRemoteFetch) {
        try { dataUrl = await fetchImageAsDataUrl(originalSrc); } catch { /* Try the already-rendered pixels next. */ }
      }
      if (!dataUrl) {
        try { dataUrl = imageToCanvasDataUrl(image); } catch { /* Use avatar fallback or report below. */ }
      }
      const isAvatar = Boolean(image.closest(".red-user-avatar"));
      if (!dataUrl && isAvatar) dataUrl = TRANSPARENT_PIXEL;
      if (!dataUrl) throw new Error(`正文图片无法写入导出文件：${image.alt || source}`);
      changed.push({ image, src: originalSrc });
      image.src = dataUrl;
      await image.decode().catch(() => undefined);
    }
  } catch (error) {
    changed.forEach(({ image, src }) => { image.src = src; });
    throw error;
  }
  return () => changed.forEach(({ image, src }) => { image.src = src; });
}

async function fetchImageAsDataUrl(src: string): Promise<string | undefined> {
  const response = await requestUrl({ url: src, method: "GET" });
  if (response.status < 200 || response.status >= 300) return undefined;
  const type = response.headers["content-type"] ?? "image/png";
  return blobToDataUrl(new Blob([response.arrayBuffer], { type }));
}

function imageToCanvasDataUrl(image: HTMLImageElement): string | undefined {
  if (!image.naturalWidth || !image.naturalHeight) return undefined;
  const canvas = createEl("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  context.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png");
}

function safeName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, "-").trim() || "小红书卡片";
}
