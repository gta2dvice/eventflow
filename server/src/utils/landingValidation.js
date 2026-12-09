import { z } from 'zod';
import { landingFonts, landingLimits, landingThemes, sectionDefinitions, sectionTypes } from '../../../shared/landingPage.mjs';
import { ApiError } from './http.js';
import { validate } from './validation.js';

const text = (max) => z.string().trim().max(max).optional().default('');
const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Choose a six-digit hex color.');
const removeImage = z.union([z.literal(true), z.literal('true')]).optional();

function fieldSchema([, , max, type]) {
  const value = text(max);
  if (type === 'url') {
    return value.refine((url) => !url || URL.parse(url)?.protocol === 'https:', 'Use an HTTPS link.');
  }
  if (type === 'email') return value.refine((email) => !email || z.email().safeParse(email).success, 'Enter a valid email.');
  if (type === 'tel') return value.refine((phone) => !phone || /^\+?[\d(). -]{7,30}$/.test(phone), 'Enter a valid phone number.');
  return value;
}

function fieldShape(fields) {
  return Object.fromEntries(fields.map((field) => [field[0], fieldSchema(field)]));
}

const sectionSchema = z.discriminatedUnion('type', sectionTypes.map((type) => {
  const definition = sectionDefinitions[type];
  const content = fieldShape(definition.fields);
  if (definition.entries) {
    content.items = z.array(z.strictObject(fieldShape(definition.entries))).max(landingLimits.entries);
  }
  return z.strictObject({
    sectionId: z.string().regex(/^[a-z0-9-]{1,64}$/),
    type: z.literal(type),
    heading: z.string().trim().min(1, 'Enter a section heading.').max(160),
    content: z.strictObject(content),
  });
}));

export const landingInput = z.strictObject({
  revision: z.number().int().nonnegative(),
  template: z.literal('classic'),
  heading: z.string().trim().min(1, 'Enter a hero heading.').max(160),
  description: text(5000),
  highlights: z.array(z.string().trim().min(1).max(200)).max(landingLimits.highlights),
  theme: z.strictObject({
    primaryColor: color,
    font: z.enum(Object.keys(landingFonts)),
    surface: z.enum(Object.keys(landingThemes)),
    heroAlignment: z.enum(['left', 'center']),
  }),
  sections: z.array(sectionSchema).max(landingLimits.sections)
    .refine((sections) => new Set(sections.map((entry) => entry.sectionId)).size === sections.length, 'Section IDs must be unique.'),
  removeBanner: removeImage,
  removeLogo: removeImage,
});

export function readLandingInput(req) {
  let body = req.body;
  if (req.is('multipart/form-data')) {
    if (!body || Object.keys(body).length !== 1 || typeof body.configuration !== 'string') {
      throw new ApiError(400, 'Send one landing page configuration.');
    }
    try {
      body = JSON.parse(body.configuration);
    } catch {
      throw new ApiError(400, 'The landing page configuration is malformed.');
    }
  }
  return validate(landingInput, body);
}
