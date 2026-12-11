import { model, Schema } from 'mongoose';
import { assetSchema, capacity, counter, emailPattern, fieldSchema, phonePattern, uniqueFieldIds } from './shared.js';

const sectionSchema = new Schema({
  sectionId: { type: String, required: true, maxlength: 64 },
  type: { type: String, required: true, enum: ['about', 'schedule', 'speakers', 'sponsors', 'venue', 'faq', 'contact'] },
  heading: { type: String, trim: true, maxlength: 160 },
  content: { type: Schema.Types.Mixed, default: {} },
}, { _id: false });

const eventSchema = new Schema({
  demoGenerated: { type: Boolean, immutable: true, select: false },
  attendanceEnabled: { type: Boolean, default: false },
  checkInStartsAt: Date,
  checkInEndsAt: Date,
  certificatesEnabled: { type: Boolean, default: false },
  certificateTitle: { type: String, maxlength: 120 },
  publicCertificateNames: { type: Boolean, default: false },
  organization: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  name: { type: String, trim: true, required: true, maxlength: 160 },
  slug: { type: String, lowercase: true, trim: true, required: true, unique: true, maxlength: 180, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  description: { type: String, trim: true, maxlength: 5000 },
  category: { type: String, trim: true, maxlength: 100 },
  eventDate: { type: Date, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  timeZone: { type: String, default: 'UTC', maxlength: 80 },
  venue: { type: String, trim: true, maxlength: 500 },
  mode: { type: String, enum: ['online', 'offline'], required: true },
  organizer: {
    name: { type: String, trim: true, maxlength: 120 },
    details: { type: String, trim: true, maxlength: 1000 },
  },
  contact: {
    email: { type: String, lowercase: true, trim: true, match: emailPattern, maxlength: 254 },
    phone: { type: String, trim: true, match: phonePattern },
  },
  banner: assetSchema,
  logo: assetSchema,
  landingPage: {
    revision: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
    template: { type: String, default: 'classic', maxlength: 50 },
    heading: { type: String, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 5000 },
    highlights: [{ type: String, trim: true, maxlength: 200 }],
    theme: {
      primaryColor: { type: String, match: /^#[0-9a-f]{6}$/i, default: '#4f46e5' },
      font: { type: String, default: 'system', maxlength: 80 },
      surface: { type: String, enum: ['light', 'warm', 'dark'], default: 'light' },
      heroAlignment: { type: String, enum: ['left', 'center'], default: 'left' },
    },
    sections: [sectionSchema],
  },
  registrationFields: { type: [fieldSchema], validate: uniqueFieldIds },
  registrationFormRevision: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  maxCapacity: capacity,
  registrationCount: counter,
  registrationStartsAt: Date,
  registrationEndsAt: Date,
  publishingStatus: { type: String, enum: ['draft', 'published', 'unpublished', 'cancelled'], default: 'draft' },
  registrationStatus: { type: String, enum: ['open', 'closed'], default: 'closed' },
}, { timestamps: true, optimisticConcurrency: true });

eventSchema.pre('validate', function () {
  if (this.endsAt && this.startsAt && this.endsAt <= this.startsAt) this.invalidate('endsAt', 'End time must be after start time.');
  if (this.registrationEndsAt && this.registrationStartsAt && this.registrationEndsAt <= this.registrationStartsAt) {
    this.invalidate('registrationEndsAt', 'Registration must close after it opens.');
  }
  if (this.maxCapacity != null && this.registrationCount > this.maxCapacity) {
    this.invalidate('maxCapacity', 'Capacity cannot be below the registration count.');
  }
});

eventSchema.index({ organization: 1, startsAt: 1, _id: 1 });
eventSchema.index({ organization: 1, endsAt: -1, _id: -1 });
eventSchema.index({ organization: 1, publishingStatus: 1, endsAt: 1 });

export const Event = model('Event', eventSchema);
