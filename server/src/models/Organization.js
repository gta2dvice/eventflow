import { model, Schema } from 'mongoose';
import { assetSchema, emailPattern, phonePattern } from './shared.js';

const organizationSchema = new Schema({
  demoGenerated: { type: Boolean, immutable: true, select: false },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, match: emailPattern, unique: true },
  phone: { type: String, required: true, trim: true, match: phonePattern },
  passwordHash: { type: String, required: true, select: false },
  logo: { type: assetSchema, default: null },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  role: { type: String, enum: ['organization', 'platform-admin'], default: 'organization' },
}, {
  timestamps: true,
  optimisticConcurrency: true,
  toJSON: {
    transform(_doc, value) {
      delete value.passwordHash;
      delete value.__v;
      return value;
    },
  },
});

export const Organization = model('Organization', organizationSchema);
