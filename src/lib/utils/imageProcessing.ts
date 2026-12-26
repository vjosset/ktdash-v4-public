import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

const uploadDir = process.env.UPLOADS_DIR!;

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MULTIPART_OVERHEAD = 64 * 1024;

/**
 * Checks the declared size BEFORE the body is read into memory. Node enforces that the body
 * matches Content-Length; requests without one are refused (browsers always send it).
 */
export function isUploadTooLarge(req: Request): boolean {
  const length = Number(req.headers.get('content-length'));
  return !length || length > MAX_FILE_SIZE + MULTIPART_OVERHEAD;
}

export async function resizeImage(
  file: File,
  width: number,
  height: number
): Promise<Buffer> {
  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    // Resize and convert
    return await sharp(buffer)
      .rotate()
      .resize(width, height, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 80, force: true })
      .toBuffer();
  } catch (error) {
    throw new Error(`Failed to resize image: ${error}`);
  }
}

export async function resizeImageToWebp(
  file: File,
  width: number,
  height: number
): Promise<Buffer> {
  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    return await sharp(buffer)
      .rotate()
      .resize(width, height, { fit: 'cover', position: 'center' })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    throw new Error(`Failed to resize image to webp: ${error}`);
  }
}

export async function saveImage(
  buffer: Buffer,
  userId: string,
  rosterId: string,
  filename: string
): Promise<void> {
  try {
    const baseDir = path.resolve(uploadDir, `user_${userId}`, `roster_${rosterId}`);
    await fs.mkdir(baseDir, { recursive: true });

    const destFilePath = path.join(baseDir, filename);
    await fs.writeFile(destFilePath, buffer);
  } catch (error) {
    throw new Error(`Failed to save image: ${error}`);
  }
}

export async function saveKillteamImage(
  buffer: Buffer,
  userId: string,
  killteamId: string,
  filename: string
): Promise<void> {
  try {
    const baseDir = path.resolve(uploadDir, `user_${userId}`, `killteam_${killteamId}`);
    await fs.mkdir(baseDir, { recursive: true });

    const destFilePath = path.join(baseDir, filename);
    await fs.writeFile(destFilePath, buffer);
  } catch (error) {
    throw new Error(`Failed to save killteam image: ${error}`);
  }
}
