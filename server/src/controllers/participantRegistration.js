import { registerParticipant } from '../services/participantRegistration.js';
import { ApiError, send } from '../utils/http.js';
import { participantRegistrationInput } from '../utils/participantRegistrationValidation.js';
import { publicSlugPattern } from '../utils/publishingValidation.js';
import { validate } from '../utils/validation.js';

export function participantRegistrationController({ email }) {
  return async (req, res) => {
    const { slug } = req.params;
    if (slug.length > 180 || !publicSlugPattern.test(slug)) throw new ApiError(404, 'Event not found.');
    const input = validate(participantRegistrationInput, req.body, { nested: true });
    const { created, receipt } = await registerParticipant(slug, input, email);
    return send(res, receipt, created ? 201 : 200);
  };
}
