import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Only for names in the two source-controlled catalogues. Admin uploads keep their own URLs.
export function photoPath(name) {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  if (!/^[a-z]+(?:-[a-z]+)*$/.test(slug)) throw new Error('Invalid menu photo filename');
  return '/food/' + slug + '.webp';
}

export async function readPhoto(name) {
  const image = photoPath(name);
  const buffer = await readFile(new URL('../../../client/public' + image, import.meta.url));
  const meta = await sharp(buffer).metadata();
  if (
    meta.format !== 'webp' ||
    meta.width !== 1200 ||
    meta.height !== 900 ||
    buffer.length > 184320
  )
    throw new Error('Invalid catalogue photo');
  return { image, buffer };
}
