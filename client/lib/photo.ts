const MAX_BYTES = 300 * 1024;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return btoa(binary);
}

async function blobFromCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Não foi possível preparar a foto");
  return blob;
}

export async function compressImage(file: File): Promise<{ dataBase64: string; mime: "image/jpeg" }> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Use uma foto JPG, PNG ou WebP");
  }
  const bitmap = await createImageBitmap(file);
  let maxEdge = 1600;
  let quality = 0.82;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a foto");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await blobFromCanvas(canvas, quality);
    if (blob.size <= MAX_BYTES) break;
    if (quality > 0.45) quality -= 0.12;
    else maxEdge = Math.round(maxEdge * 0.75);
  }
  if (!blob || blob.size > MAX_BYTES) throw new Error("A foto precisa ter no máximo 300 KB");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { dataBase64: bytesToBase64(bytes), mime: "image/jpeg" };
}
