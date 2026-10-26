'use client';

/**
 * Re-encodes an image through a canvas before upload. The browser's encoder
 * writes only pixels, so EXIF/XMP metadata (GPS location, device, timestamps)
 * is removed. Large photos are also scaled down to at most 1600 px.
 * Returns null if the image cannot be decoded (the caller then refuses it).
 */
export async function stripMetadata(file: File, maxSide = 1600): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), 'image/jpeg', 0.85));
  } catch {
    return null;
  }
}
