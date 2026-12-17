import { configured, uploadPhoto, deletePhoto } from './cloudinary.js';
import multer from 'multer';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Order } from '../models/Order.js';
import { FoodItem } from '../models/FoodItem.js';
import { HttpError } from '../middleware/errors.js';

export const localImages = !configured && process.env.NODE_ENV === 'development';
export const imageDirectory = fileURLToPath(new URL('../../.local/images/', import.meta.url));
const maxBytes = 5 * 1024 * 1024;
export const upload = multer({ limits: { files: 1, fields: 0, fileSize: maxBytes + 1 } }).single(
  'image',
);

export async function saveImage(file) {
  if (!file) throw new HttpError(400, 'Select a food photo.');
  if (!configured && !localImages) throw new HttpError(503, 'Configure image storage first.');
  let buffer;
  try {
    if (
      file.buffer.length > maxBytes ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
    )
      throw new Error();
    const photo = sharp(file.buffer, { limitInputPixels: 25000000 });
    const { format, pages } = await photo.metadata();
    if (file.mimetype !== 'image/' + format || pages > 1) throw new Error();
    buffer = await photo
      .rotate()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 87 })
      .toBuffer();
  } catch {
    throw new HttpError(400, 'Choose a JPEG, PNG or WebP photo up to 5 MB.');
  }
  if (localImages) {
    const key = randomUUID() + '.webp';
    await mkdir(imageDirectory, { recursive: true });
    await writeFile(path.join(imageDirectory, key), buffer, { flag: 'wx' });
    return { image: '/api/photos/' + key, imageKey: key };
  }
  return uploadPhoto(buffer);
}

export async function retireImage(photo) {
  const { image, imageKey } = photo;
  if (
    !image ||
    !imageKey ||
    (await Order.exists({ 'items.image': image })) ||
    (await FoodItem.exists({ $or: [{ image }, { imageKey }] }))
  )
    return;
  if (localImages && /^[0-9a-f-]+\.webp$/.test(imageKey) && image === '/api/photos/' + imageKey)
    await unlink(path.join(imageDirectory, imageKey));
  if (configured) await deletePhoto(photo);
}
