/**
 * Shrinks a photo in the browser before it's uploaded, and reads its size.
 *
 * Phone photos are 8–30 megapixels, far more than a project page ever shows,
 * and project photos don't go through the gallery's resize function. Doing it
 * here keeps uploads quick and pages light without any new Azure resources.
 * GIFs (which may be animated) and AVIFs are passed through untouched.
 */

const MAX_EDGE = 2560;
const RESIZE_ABOVE_BYTES = 3 * 1024 * 1024;
const QUALITY = 0.86;

export interface PreparedImage {
  file: File;
  width: number;
  height: number;
}

const readSize = (file: File): Promise<{ width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Couldn't read ${file.name} as an image`));
    };
    img.src = url;
  });

const toBlob = (canvas: HTMLCanvasElement, type: string): Promise<Blob | null> =>
  new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));

export const prepareImage = async (file: File): Promise<PreparedImage> => {
  const { width, height } = await readSize(file);
  const resizable = /^image\/(jpeg|png|webp)$/.test(file.type);
  const longEdge = Math.max(width, height);

  if (!resizable || (longEdge <= MAX_EDGE && file.size <= RESIZE_ABOVE_BYTES)) {
    return { file, width, height };
  }

  const scale = Math.min(1, MAX_EDGE / longEdge);
  const outWidth = Math.round(width * scale);
  const outHeight = Math.round(height * scale);

  // Image decoding applies EXIF orientation, so width/height above are already upright.
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { file, width, height };
  ctx.drawImage(bitmap, 0, 0, outWidth, outHeight);
  bitmap.close();

  // WebP where the browser can encode it, otherwise JPEG on white (JPEG has no alpha).
  let blob = await toBlob(canvas, 'image/webp');
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outWidth, outHeight);
    blob = await toBlob(canvas, 'image/jpeg');
    ext = 'jpg';
  }

  // Keep the original if re-encoding somehow made it bigger.
  if (!blob || blob.size >= file.size) {
    return { file, width, height };
  }

  const name = file.name.replace(/\.[^.]+$/, '') + '.' + ext;
  return { file: new File([blob], name, { type: blob.type }), width: outWidth, height: outHeight };
};
