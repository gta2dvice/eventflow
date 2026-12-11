import { ApiError } from '../utils/http.js';

export function createEmailService({ host, port, user, password, from, clientOrigin }) {
  const enabled = Boolean(host && from && Number.isInteger(port) && port > 0 && port <= 65535 && Boolean(user) === Boolean(password));
  let transport;

  return {
    enabled,
    async sendConfirmation({ to, participantName, eventName, registrationId, ticketName, ticketToken }) {
      if (!enabled) throw new ApiError(503, 'Confirmation email is unavailable until SMTP is configured.');
      transport ??= import('nodemailer').then(({ default: nodemailer }) => nodemailer.createTransport({
        host, port, secure: port === 465, requireTLS: port !== 465,
        ...(user && { auth: { user, pass: password } }),
        connectionTimeout: 8000, greetingTimeout: 5000, socketTimeout: 10000,
      }));
      return (await transport).sendMail({
        from, to: { address: to, name: '' },
        subject: 'Event registration confirmed',
        text: `Hello ${participantName || 'there'},\n\nYour registration for ${eventName} is confirmed.\nRegistration ID: ${registrationId}\n${ticketName ? `Ticket: ${ticketName}\n` : ''}\n${ticketToken && clientOrigin ? clientOrigin + "/ticket/" + ticketToken + "\n" : ""}EventFlow`,
      });
    },
  };
}
