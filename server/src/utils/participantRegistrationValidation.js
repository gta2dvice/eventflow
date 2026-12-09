import { z } from 'zod';
import { fieldIdPattern } from '../models/shared.js';
import { registrationAnswerLimits, registrationFormLimits } from '../../../shared/registrationForm.mjs';

const answer = z.string().max(registrationAnswerLimits.longText);
const responseId = z.string().regex(fieldIdPattern).refine((id) => id !== 'constructor' && id !== 'prototype');

export const participantRegistrationInput = z.strictObject({
  ticketId: z.string().regex(/^[a-f0-9]{24}$/i, 'Choose a valid ticket.'),
  formToken: z.string().regex(/^[a-f0-9]{64}$/),
  requestKey: z.uuidv4().transform((key) => key.toLowerCase()),
  responses: z.record(responseId, z.union([answer, z.array(answer).max(registrationFormLimits.choices)]))
    .refine((responses) => Object.keys(responses).length <= registrationFormLimits.fields, 'Too many answers.'),
});
