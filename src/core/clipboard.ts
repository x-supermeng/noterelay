export async function copyRichHtml(html: string, plainText: string): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plainText], { type: "text/plain" })
      })
    ]);
    return;
  }

  await navigator.clipboard.writeText(plainText);
}

export async function copyPng(dataUrl: string): Promise<void> {
  const [header, payload] = dataUrl.split(",", 2);
  if (!header || !payload || !header.includes(";base64")) throw new Error("图片数据格式无效");
  const type = header.match(/^data:([^;]+)/)?.[1] ?? "image/png";
  const binary = atob(payload);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const blob = new Blob([bytes], { type });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
