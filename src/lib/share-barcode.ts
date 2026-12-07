import "server-only";
import bwipjs from "bwip-js/node";

const cache = new Map<string, string>();

export async function barcodePngDataUrl(text: string) {
  const cached = cache.get(text);
  if (cached) return cached;

  const png = await bwipjs.toBuffer({
    bcid: "code128",
    text,
    scale: 2,
    height: 16,
    includetext: false,
    paddingwidth: 4,
    paddingheight: 2,
    backgroundcolor: "FFFFFF",
  });
  const dataUrl = `data:image/png;base64,${png.toString("base64")}`;
  if (cache.size > 250) cache.clear();
  cache.set(text, dataUrl);
  return dataUrl;
}
