import { z } from 'zod';
import { choiceFieldTypes, participantPropertyForType, registrationFormLimits as limits } from '../../../shared/registrationForm.mjs';
import { fieldIdPattern, fieldTypes } from '../models/shared.js';

const field = z.strictObject({
  fieldId: z.string().regex(fieldIdPattern, 'Invalid question ID.')
    .refine((id) => id !== 'constructor' && id !== 'prototype', 'Invalid question ID.'),
  label: z.string().trim().min(1, 'Enter a question label.').max(limits.label),
  type: z.enum(fieldTypes),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1, 'Enter a choice.').max(limits.choice)
    .refine((option) => !/[\r\n]/.test(option), 'Enter one choice per line.')).max(limits.choices),
  participantProperty: z.enum(['name', 'email', 'phone']).optional(),
}).superRefine((value, ctx) => {
  if (choiceFieldTypes.includes(value.type)) {
    if (value.options.length < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Add at least two choices.' });
    const uniqueOptions = new Set(value.options.map((option) => option.toLowerCase()));
    if (uniqueOptions.size !== value.options.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Each choice must be different.' });
    }
  } else if (value.options.length) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: 'This question type cannot have choices.' });
  }
  if (value.participantProperty && value.participantProperty !== participantPropertyForType[value.type]) {
    ctx.addIssue({ code: 'custom', path: ['participantProperty'], message: 'Choose a compatible participant detail.' });
  }
});

export const registrationFormInput = z.strictObject({
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  fields: z.array(field).max(limits.fields),
}).superRefine(({ fields }, ctx) => {
  const ids = new Set();
  const properties = new Set();
  fields.forEach(({ fieldId, participantProperty }, index) => {
    if (ids.has(fieldId)) ctx.addIssue({ code: 'custom', path: ['fields', index, 'fieldId'], message: 'Question IDs must be unique.' });
    if (properties.has(participantProperty)) {
      ctx.addIssue({ code: 'custom', path: ['fields', index, 'participantProperty'], message: 'This participant detail is already linked to another question.' });
    }
    ids.add(fieldId);
    if (participantProperty) properties.add(participantProperty);
  });
});
