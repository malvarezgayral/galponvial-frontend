// src/features/gestion/utils/imagen.ts

const LADO_MAX = 1600;
const CALIDAD = 0.82;

// Achica una foto a 1600 px de lado mayor y la pasa a JPEG, respetando la
// orientación con la que la sacó el celular. Si no hace falta, la deja igual.
export async function achicarFoto(f: File): Promise<File> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${f.name}" no se pudo abrir como foto. Probá con una JPG o PNG.`);
  }
  try {
    const escala = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
    const esJpgChico = escala === 1 && f.type === "image/jpeg" && f.size <= 1.5 * 1024 * 1024;
    if (esJpgChico) return f;
    const w = Math.round(bmp.width * escala);
    const h = Math.round(bmp.height * escala);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la foto.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", CALIDAD));
    if (!blob) throw new Error(`"${f.name}" no se pudo convertir.`);
    const nombre = f.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nombre, { type: "image/jpeg", lastModified: f.lastModified });
  } finally {
    bmp.close();
  }
}
