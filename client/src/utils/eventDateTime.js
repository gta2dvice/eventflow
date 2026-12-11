import { dateTimeInput } from './format.js';

export function eventDateParts(value, defaultTime) {
  const [date, time] = dateTimeInput(value).split('T');
  return { date, time: time || defaultTime };
}

export function eventInstant(date, time, original) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const local = `${date}T${time}`;
  if (original && local === dateTimeInput(original)) return original;
  const parsed = new Date(local);
  // Reject calendar rollover and nonexistent local times during a DST transition.
  if (!Number.isFinite(parsed.getTime()) || dateTimeInput(parsed) !== local) return null;
  return parsed.toISOString();
}
