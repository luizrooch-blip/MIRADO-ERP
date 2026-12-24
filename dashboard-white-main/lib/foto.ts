"use client";
/** Corta a imagem no quadrado do meio e reduz, no próprio navegador. Devolve em base64. */
export async function reduzirFoto(arquivo: File, lado = 256) {
  let im: ImageBitmap;
  try { im = await createImageBitmap(arquivo, { imageOrientation: "from-image" }); } catch { throw new Error("Não deu para abrir esta imagem. Use PNG, JPG ou WebP."); }
  const c = document.createElement("canvas"), m = Math.min(im.width, im.height);
  c.width = c.height = lado;
  c.getContext("2d")!.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, lado, lado);
  im.close();
  return c.toDataURL("image/webp", 0.85).split(",")[1];
}
