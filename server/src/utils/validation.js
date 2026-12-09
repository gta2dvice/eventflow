import { z } from 'zod';
import { phonePattern } from '../models/shared.js';
import { ApiError } from './http.js';

const profile = {
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(120),
  phone: z.string().trim().regex(phonePattern, 'Enter a valid phone number.')
    .refine((value) => { const digits = value.replace(/\D/g, '').length; return digits >= 7 && digits <= 15; }, 'Enter 7 to 15 digits.'),
  description: z.string().trim().max(1000).optional(),
};

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
const password = z.string().min(12, 'Use at least 12 characters.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Password must fit within 72 UTF-8 bytes.');

export const signUpInput = z.strictObject({ ...profile, email, password });
export const loginInput = z.strictObject({
  email,
  password: z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72),
});
export const profileInput = z.strictObject({
  ...profile, removeLogo: z.union([z.literal(true), z.literal('true')]).optional(),
});

export function validate(schema, value, { generic = false, nested = false } = {}) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  if (generic) throw new ApiError(401, 'Email or password is incorrect.');
  const fields = {};
  for (const issue of result.error.issues) {
    if (issue.path[0]) fields[nested ? issue.path.join('.') : issue.path[0]] ??= issue.message;
  }
  throw new ApiError(400, 'Check the information you entered and try again.', fields);
}
