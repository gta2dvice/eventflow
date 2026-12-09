import { model, Schema } from 'mongoose';

const sessionSchema = new Schema({
  organization: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  tokenId: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const Session = model('Session', sessionSchema);
