const MAX_SIDE = 1280;
/** Small copies kept in the browser, where space is limited. */
export const HISTORY_SIDE = 480;
export const PROFILE_SIDE = 200;

/** Shrinks the photo and saves it again as JPEG, which also removes hidden data such as GPS location. */
export function toSmallJpeg(source: CanvasImageSource, width: number, height: number, side = MAX_SIDE): string {
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context || !canvas.width || !canvas.height) throw new Error('no image');
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]!;
}

async function load(url: string, side: number): Promise<string> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return toSmallJpeg(image, image.naturalWidth, image.naturalHeight, side);
}

export async function fileToJpeg(file: File, side = MAX_SIDE): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    return await load(url, side);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const shrink = (jpeg: string, side: number) => load(`data:image/jpeg;base64,${jpeg}`, side);
