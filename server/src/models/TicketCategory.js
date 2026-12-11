import { model, Schema } from 'mongoose';
import { capacity, counter } from './shared.js';

const ticketCategorySchema = new Schema({
  demoGenerated: { type: Boolean, immutable: true, select: false },
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000 },
  capacity: { ...capacity, required: true },
  registrationCount: counter,
  active: { type: Boolean, default: true },
}, { timestamps: true, optimisticConcurrency: true });

ticketCategorySchema.pre('validate', function () {
  if (this.registrationCount > this.capacity) this.invalidate('capacity', 'Capacity cannot be below the registration count.');
});
ticketCategorySchema.index({ event: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const TicketCategory = model('TicketCategory', ticketCategorySchema);
