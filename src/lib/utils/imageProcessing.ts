import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';

const uploadDir = process.env.UPLOADS_DIR!;

export async function resizeImage(
  file: File,
  width: number,
  height: number
): Promise<Buffer> {
  try {
    // Create a temp file in OS tmp dir
    const tempPath = path.join(os.tmpdir(), `${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`);
    
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    
    // Write temp file
    await fs.writeFile(tempPath, buffer);

    // Resize and convert
    const resized = await sharp(tempPath)
      .rotate()
      .resize(width, height, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 80, force: true })
      .toBuffer();

    // Cleanup
    try {
      await fs.unlink(tempPath);
    } catch (err) {
      console.warn(`Failed to delete temp file: ${tempPath}`, err);
    }

    return resized;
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
    const tempPath = path.join(os.tmpdir(), `${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`);

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    await fs.writeFile(tempPath, buffer);

    const resized = await sharp(tempPath)
      .rotate()
      .resize(width, height, { fit: 'cover', position: 'center' })
      .webp({ quality: 80 })
      .toBuffer();

    try { await fs.unlink(tempPath); } catch {}

    return resized;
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
