import { createHash, randomBytes } from 'node:crypto';

export function scanCredential(ticketToken) {
  return createHash('sha256').update('eventflow:admission:' + ticketToken).digest('hex');
}
export function newTicket() {
  const ticketToken = randomBytes(32).toString('hex');
  return { ticketToken, scanKey: scanCredential(ticketToken) };
}
