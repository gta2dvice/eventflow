import { ApiError } from '../utils/http.js';

const images = [['banner', 'removeBanner'], ['logo', 'removeLogo']];

export async function saveEvent(event, input, req, media) {
  const replacements = {};
  const previous = [];
  for (const [field, remove] of images) {
    if (input[remove] && req.files?.[field]?.length) {
      throw new ApiError(400, 'Choose whether to replace or remove this image.', { [field]: 'Choose one action.' });
    }
  }

  try {
    for (const [field, remove] of images) {
      const file = req.files?.[field]?.[0];
      if (!file && !input[remove]) continue;
      if (file) replacements[field] = await media.uploadEventImage(file);
      previous.push(event[field]);
      event[field] = replacements[field] ?? undefined;
    }
    await event.save();
  } catch (error) {
    await Promise.all(Object.values(replacements).map((asset) => media.discardImage(asset)));
    throw error;
  }
  await Promise.all(previous.map((asset) => media.discardImage(asset)));
}
