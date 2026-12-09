import { ApiError } from '../utils/http.js';

function isSupportedImage({ buffer, mimetype }) {
  if (mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  if (mimetype === 'image/jpeg') return buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
}

export function createMediaService(credentials) {
  const enabled = Object.values(credentials).every((value) => Boolean(value?.trim()));
  let client;
  function getClient() {
    client ??= import('cloudinary').then(({ default: sdk }) => {
      const { v2 } = sdk;
      v2.config({ ...credentials, secure: true });
      return v2;
    });
    return client;
  }

  async function uploadImage(file, { field, folder, width, height }) {
    if (!file) return null;
    if (!isSupportedImage(file)) {
      const message = 'The file does not match a supported image format.';
      throw new ApiError(400, message, { [field]: message });
    }
    if (!enabled) {
      const message = 'Image uploads are unavailable until Cloudinary is configured. You can continue without an image.';
      throw new ApiError(503, message, { [field]: message });
    }

    try {
      const cloudinary = await getClient();
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
          folder,
          resource_type: 'image',
          allowed_formats: ['png', 'jpg', 'webp'],
          transformation: [{ width, height, crop: 'limit', format: 'webp' }],
          timeout: 15000,
        }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
        stream.on('error', reject);
        stream.end(file.buffer);
      });
      return { url: result.secure_url, publicId: result.public_id };
    } catch {
      const message = 'The image could not be uploaded. Try another image or try again later.';
      throw new ApiError(502, message, { [field]: message });
    }
  }

  async function discardImage(asset) {
    if (!enabled || !asset) return;
    try {
      const cloudinary = await getClient();
      await cloudinary.uploader.destroy(asset.publicId, { invalidate: true, timeout: 8000 });
    } catch {
      console.warn('Could not remove an unused Cloudinary image.');
    }
  }

  return {
    enabled,
    uploadLogo(file) {
      return uploadImage(file, { field: 'logo', folder: 'eventflow/organization-logos', width: 512, height: 512 });
    },
    uploadEventImage(file) {
      const banner = file.fieldname === 'banner';
      return uploadImage(file, {
        field: file.fieldname, folder: 'eventflow/event-media', width: banner ? 1600 : 512, height: banner ? 900 : 512,
      });
    },
    discardLogo: discardImage,
    discardImage,
  };
}
