import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { configured, folder, deletePhoto } from '../src/services/cloudinary.js';
import { saveImage } from '../src/services/images.js';

const manager = 'cld::role::folder::manager';
const {
  CLOUDINARY_CLOUD_NAME: cloud,
  CLOUDINARY_API_KEY: appKey,
  CLOUDINARY_API_SECRET: appSecret,
  CLOUDINARY_SETUP_API_KEY: setupKey,
  CLOUDINARY_SETUP_API_SECRET: setupSecret,
} = process.env;

export class CheckError extends Error {}

// Credentials stay in the authorization header. Never print provider responses.
async function request(path, body, useSetup = false) {
  const pair = useSetup ? [setupKey, setupSecret] : [appKey, appSecret];
  const url = 'https://api.cloudinary.com/v1_1/' + encodeURIComponent(cloud) + '/' + path;
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: 'Basic ' + Buffer.from(pair.join(':')).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const who = useSetup ? 'Setup key' : 'Application key';
    if (/secret.*mismatch/i.test(data.error?.message || '')) {
      throw new CheckError(who + ' rejected. The API secret does not match (HTTP 401).');
    }
    throw new CheckError(
      who + ' request failed (HTTP ' + res.status + '). Check credentials and folder access.',
    );
  }
  return data;
}

async function findFolder(useSetup) {
  let cursor;
  do {
    const params = new URLSearchParams({ max_results: '100' });
    if (cursor) params.set('next_cursor', cursor);
    const page = await request('folders?' + params, undefined, useSetup);
    const match = page.folders.find((entry) => entry.path === folder);
    if (match) return match.external_id;
    cursor = page.next_cursor;
  } while (cursor);
}

async function hasManager(path, useSetup) {
  const data = await request(path, undefined, useSetup);
  if (!Array.isArray(data.shared_with)) throw new CheckError('Folder roles could not be verified.');
  return data.shared_with.some(
    (principal) =>
      principal.type === 'apiKey' &&
      String(principal.id) === appKey &&
      principal.roles.some((role) => role.id === manager),
  );
}

async function testPhoto() {
  const buffer = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'orange' } })
    .png()
    .toBuffer();
  const photo = await saveImage({ buffer, mimetype: 'image/png' });
  console.log('Temporary image uploaded into smart-canteen.');
  let delivered = false;
  try {
    const response = await fetch(photo.image, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    delivered =
      response.ok &&
      (await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format === 'webp';
  } catch {
    // Always clean up the new asset before reporting a delivery error.
  }
  try {
    await deletePhoto(photo);
    console.log('Temporary image deleted.');
  } catch {
    throw new CheckError('Review the temporary image in Cloudinary. Public ID ' + photo.imageKey);
  }
  if (!delivered) throw new CheckError('Photo delivery check failed.');
  console.log('WebP image delivery verified.');
}

export async function checkCloudinary(mode) {
  const setup = mode === '--grant-manager';
  if (!configured) throw new CheckError('Set the three application Cloudinary settings in server/.env.');
  if (![undefined, '--test-upload', '--grant-manager'].includes(mode))
    throw new CheckError('Unsupported option.');
  if (setup && (!setupKey || !setupSecret || setupKey === appKey))
    throw new CheckError(
      'Supply a separate folder administrator key and secret to this setup process only.',
    );
  // Verify the runtime pair before attempting any privileged changes.
  const visible = await findFolder(false);
  console.log('Cloudinary accepted the application credentials.');
  let id = setup ? await findFolder(true) : visible;
  if (!id && setup) {
    await request('folders/' + folder, {}, true);
    id = await findFolder(true);
  }
  if (!id) throw new CheckError('The smart-canteen folder is missing or not shared with this key.');
  const path = 'folder_operations/invite/' + encodeURIComponent(id);
  if (setup && !(await hasManager(path, true))) {
    await request(
      path,
      {
        principal: { type: 'apiKey', id: appKey },
        operation: 'add',
        roles: [manager],
      },
      true,
    );
  }
  if (!(await hasManager(path, setup)))
    throw new CheckError('Manager access to smart-canteen is not confirmed. No photo uploaded.');
  console.log('Manager access confirmed for smart-canteen.');
  if (mode === '--test-upload') await testPhoto();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  checkCloudinary(process.argv.length > 3 ? 'invalid' : process.argv[2]).catch((error) => {
    console.error(
      error instanceof CheckError
        ? error.message
        : 'Cloudinary check failed. Check connectivity and folder permissions.',
    );
    process.exitCode = 1;
  });
}
