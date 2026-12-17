import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errors.js';

export const folder = 'smart-canteen';
const {
  CLOUDINARY_CLOUD_NAME: cloud_name,
  CLOUDINARY_API_KEY: api_key,
  CLOUDINARY_API_SECRET: api_secret,
} = process.env;
export const configured = Boolean(cloud_name && api_key && api_secret);
if (configured) cloudinary.config({ cloud_name, api_key, api_secret, secure: true });

export async function uploadPhoto(buffer) {
  if (!configured) throw new HttpError(503, 'Configure image storage first.');
  const publicId = folder + '/food-' + randomUUID();
  const options = {
    resource_type: 'image',
    asset_folder: folder,
    public_id: publicId,
    use_asset_folder_as_public_id_prefix: false,
    overwrite: false,
    timeout: 30000,
  };
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(options, (err, data) =>
        err ? reject(err) : resolve(data),
      );
      stream.on('error', reject);
      stream.end(buffer);
    });
    if (
      result.existing ||
      result.asset_folder !== folder ||
      result.public_id !== publicId ||
      !result.asset_id ||
      !result.secure_url?.startsWith('https://')
    ) {
      throw new Error('Unexpected upload result');
    }
    return { image: result.secure_url, imageKey: publicId, imageAssetId: result.asset_id };
  } catch (error) {
    const status = error?.http_code ?? error?.error?.http_code;
    if (status === 401 || status === 403) {
      throw new HttpError(
        502,
        'Cloudinary denied the upload. Check the API key and folder permissions.',
      );
    }
    throw new HttpError(502, 'Image upload failed. Please try again.');
  }
}

// A public ID alone is insufficient proof of ownership. Older, moved and
// externally replaced assets must never be removed by a menu edit.
export async function deletePhoto({ image, imageKey, imageAssetId }) {
  if (!configured || !imageAssetId || !/^smart-canteen\/food-[a-f0-9-]{36}$/.test(imageKey)) return;
  const asset = await cloudinary.api.resource_by_asset_id(imageAssetId);
  if (
    asset.asset_id !== imageAssetId ||
    asset.asset_folder !== folder ||
    asset.public_id !== imageKey ||
    asset.secure_url !== image ||
    asset.resource_type !== 'image' ||
    asset.type !== 'upload'
  ) {
    throw new Error('Cannot confirm photo ownership.');
  }
  const result = await cloudinary.api.delete_resources_by_asset_ids([imageAssetId], {
    invalidate: true,
  });
  if (!Object.values(result.deleted ?? {}).includes('deleted')) throw new Error('Photo removal failed.');
}
