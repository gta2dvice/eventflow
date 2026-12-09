import mongoose from 'mongoose';
import { Organization } from '../models/Organization.js';
import { Event } from '../models/Event.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { Registration } from '../models/Registration.js';
import { Session } from '../models/Session.js';

export const databaseConnectionOptions = Object.freeze({ serverSelectionTimeoutMS: 8000 });
export const databaseModels = Object.freeze([Organization, Event, TicketCategory, Registration, Session]);

export async function connectDatabase(uri) {
  await mongoose.connect(uri, databaseConnectionOptions);
  try {
    await Promise.all(databaseModels.map((model) => model.init()));
  } catch (cause) {
    throw new Error('MongoDB collection and index initialization failed.', { cause });
  }
}
