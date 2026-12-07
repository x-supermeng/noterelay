import { blobToDataUrl } from "./imageData";

export const AVATAR_OUTPUT_SIZE = 256;
export const AVATAR_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const AVATAR_MIN_EDGE = 64;
export const AVATAR_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
export const BACKGROUND_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const BACKGROUND_MAX_EDGE = 1660;

export async function normalizeAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    if (Math.min(bitmap.width, bitmap.height) < AVATAR_MIN_EDGE) {
      throw new Error(`头像尺寸过小，宽和高都不能少于 ${AVATAR_MIN_EDGE} 像素`);
    }
    const canvas = createEl("canvas");
    canvas.width = AVATAR_OUTPUT_SIZE;
    canvas.height = AVATAR_OUTPUT_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前环境无法处理头像图片");
    const sourceSize = Math.min(bitmap.width, bitmap.height);
    const sourceX = (bitmap.width - sourceSize) / 2;
    const sourceY = (bitmap.height - sourceSize) / 2;
    context.drawImage(bitmap, sourceX, sourceY, sourceSize, sourceSize, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
    return blobToDataUrl(await canvasToBlob(canvas, "image/webp", .84, "头像压缩失败，请更换图片后重试"), "头像读取失败");
  } finally {
    bitmap.close();
  }
}

export async function normalizeBackgroundImage(file: File): Promise<string> {
  if (!AVATAR_ALLOWED_TYPES.has(file.type)) {
    throw new Error("背景图片格式不支持，请选择 JPG、PNG、WebP 或 GIF 图片");
  }
  if (file.size > BACKGROUND_MAX_FILE_BYTES) {
    throw new Error("背景图片不能超过 10 MB，请先压缩后再上传");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > BACKGROUND_MAX_EDGE ? BACKGROUND_MAX_EDGE / longest : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = createEl("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前环境无法处理背景图片");
    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    return blobToDataUrl(await canvasToBlob(canvas, "image/webp", .85, "背景图片压缩失败，请更换图片后重试"), "背景图片读取失败");
  } finally {
    bitmap.close();
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number, errorMessage: string): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(errorMessage)), type, quality));
}
