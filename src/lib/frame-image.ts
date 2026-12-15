/** Remove neutral background connected to the borders and the avatar opening.
 * Colored and enclosed decorative pixels survive. Work stays on the device. */
export function removeFrameBackground(data: Uint8ClampedArray, width: number, height: number) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  const neutral = (i: number) => {
    const p = i * 4, r = data[p], g = data[p + 1], b = data[p + 2];
    return data[p + 3] === 0 || (Math.max(r, g, b) - Math.min(r, g, b) <= 20 && (Math.min(r, g, b) >= 235 || Math.max(r, g, b) <= 25));
  };
  const add = (i: number) => { if (!visited[i] && neutral(i)) { visited[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < width; x++) { add(x); add((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { add(y * width); add(y * width + width - 1); }
  add(Math.floor(height / 2) * width + Math.floor(width / 2));
  while (head < tail) {
    const i = queue[head++]; data[i * 4 + 3] = 0;
    const x = i % width, y = Math.floor(i / width);
    if (x > 0) add(i - 1); if (x < width - 1) add(i + 1);
    if (y > 0) add(i - width); if (y < height - 1) add(i + width);
  }
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 0) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < left) throw new Error("A imagem ficou vazia. Escolha uma moldura com detalhes coloridos ou fundo transparente.");
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}
export async function prepareFrameImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) throw new Error("Escolha uma imagem de até 15 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d")!; ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const box = removeFrameBackground(pixels.data, canvas.width, canvas.height);
    ctx.putImageData(pixels, 0, 0);
    const out = document.createElement("canvas"); out.width = out.height = 800;
    const ratio = 760 / Math.max(box.width, box.height), w = box.width * ratio, h = box.height * ratio;
    out.getContext("2d")!.drawImage(canvas, box.left, box.top, box.width, box.height, (800 - w) / 2, (800 - h) / 2, w, h);
    return await new Promise<Blob>((resolve, reject) => out.toBlob(b => b ? resolve(b) : reject(new Error("Não foi possível preparar a imagem")), "image/png"));
  } finally { bitmap.close(); }
}
