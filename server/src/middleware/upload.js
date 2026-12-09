import multer from 'multer';
import { landingLimits } from '../../../shared/landingPage.mjs';
import { ApiError } from '../utils/http.js';

const types = new Set(['image/png', 'image/jpeg', 'image/webp']);
function imageUpload(limits) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, ...limits },
    fileFilter(_req, file, callback) {
      if (types.has(file.mimetype)) return callback(null, true);
      const message = 'Choose a PNG, JPEG or WebP image.';
      callback(new ApiError(400, message, { [file.fieldname]: message }));
    },
  });
}

export const logoUpload = imageUpload({ files: 1, fields: 5, fieldSize: 4096, parts: 7 }).single('logo');
export const eventImageUpload = imageUpload({ files: 2, fields: 14, fieldSize: 25000, parts: 17 })
  .fields([{ name: 'banner', maxCount: 1 }, { name: 'logo', maxCount: 1 }]);
export const landingPageUpload = imageUpload({ files: 2, fields: 1, fieldSize: landingLimits.bytes, parts: 4 })
  .fields([{ name: 'banner', maxCount: 1 }, { name: 'logo', maxCount: 1 }]);
