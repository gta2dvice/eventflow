import { Schema } from 'mongoose';
import { registrationFieldTypes } from '../../../shared/registrationForm.mjs';

export const phonePattern = /^\+?[\d(). -]{7,25}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const fieldIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
export const fieldTypes = registrationFieldTypes;

export const assetSchema = new Schema({
  url: { type: String, required: true, match: /^https:\/\//, maxlength: 2048 },
  publicId: { type: String, required: true, maxlength: 300 },
}, { _id: false });

export const fieldSchema = new Schema({
  fieldId: { type: String, required: true, match: fieldIdPattern },
  label: { type: String, trim: true, required: true, maxlength: 120 },
  type: { type: String, enum: fieldTypes, required: true },
  required: { type: Boolean, default: false },
  options: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
  participantProperty: { type: String, enum: ['name', 'email', 'phone'] },
}, { _id: false });

export const counter = { type: Number, min: 0, default: 0, validate: Number.isSafeInteger };
export const capacity = { type: Number, min: 1, validate: Number.isSafeInteger };

export function uniqueFieldIds(fields) {
  return new Set(fields.map(({ fieldId }) => fieldId)).size === fields.length;
}
