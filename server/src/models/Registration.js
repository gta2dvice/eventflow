import { model, Schema } from 'mongoose';
import { emailPattern, fieldIdPattern, fieldSchema, phonePattern, uniqueFieldIds } from './shared.js';

const registrationSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, immutable: true },
  ticketCategory: { type: Schema.Types.ObjectId, ref: 'TicketCategory', required: true, immutable: true },
  registrationId: { type: String, trim: true, required: true, unique: true, immutable: true, maxlength: 64 },
  requestKey: { type: String, immutable: true, select: false, maxlength: 36 },
  requestHash: { type: String, immutable: true, select: false, maxlength: 64 },
  confirmationStatus: { type: String, enum: ['pending', 'sent', 'failed', 'unavailable', 'not-requested'] },
  participantName: { type: String, trim: true, maxlength: 160 },
  participantEmail: { type: String, lowercase: true, trim: true, match: emailPattern, maxlength: 254 },
  participantPhone: { type: String, trim: true, match: phonePattern },
  responses: {
    type: Map, of: Schema.Types.Mixed, default: () => new Map(),
    validate: (responses) => [...responses.keys()].every((key) => fieldIdPattern.test(key)),
  },
  fieldSnapshot: { type: [fieldSchema], validate: uniqueFieldIds },
}, { timestamps: { createdAt: 'registeredAt', updatedAt: false } });

registrationSchema.index({ event: 1, registeredAt: -1, _id: -1 });
registrationSchema.index({ event: 1, ticketCategory: 1, registeredAt: -1 });
registrationSchema.index({ event: 1, requestKey: 1 }, { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } });

export const Registration = model('Registration', registrationSchema);
