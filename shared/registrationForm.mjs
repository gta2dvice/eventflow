export const registrationFieldLabels = {
  'short-text': 'Short answer',
  'long-text': 'Paragraph',
  email: 'Email',
  phone: 'Phone',
  number: 'Number',
  dropdown: 'Dropdown',
  radio: 'Single choice',
  checkbox: 'Multiple choice',
  date: 'Date',
};

export const registrationFieldTypes = Object.keys(registrationFieldLabels);
export const choiceFieldTypes = ['dropdown', 'radio', 'checkbox'];
export const participantPropertyForType = { 'short-text': 'name', email: 'email', phone: 'phone' };
export const registrationFormLimits = { fields: 20, label: 120, choices: 8, choice: 120, bytes: 32 * 1024 };

export const registrationAnswerLimits = { shortText: 160, longText: 1000, email: 254, phone: 25 };
const emailAddress = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(`${value}T`);
}

export function validateRegistrationAnswers(fields, responses) {
  const errors = Object.create(null);
  const answers = Object.create(null);
  const allowed = new Set(fields.map(({ fieldId }) => fieldId));
  const unknown = Object.keys(responses).some((id) => !allowed.has(id));

  for (const { fieldId, type, required, options = [] } of fields) {
    const raw = Object.hasOwn(responses, fieldId) ? responses[fieldId] : undefined;
    if (raw === undefined || (typeof raw === 'string' && !raw.trim()) || (Array.isArray(raw) && !raw.length && type === 'checkbox')) {
      if (required) errors[fieldId] = 'Enter an answer for this question.';
      continue;
    }
    if (type === 'checkbox') {
      if (!Array.isArray(raw) || new Set(raw).size !== raw.length || !raw.every((value) => options.includes(value))) {
        errors[fieldId] = 'Choose from the available options.';
      } else {
        answers[fieldId] = options.filter((option) => raw.includes(option));
      }
      continue;
    }
    if (typeof raw !== 'string') {
      errors[fieldId] = 'Enter one answer for this question.';
      continue;
    }
    const value = raw.trim();
    switch (type) {
      case 'short-text':
      case 'long-text': {
        const max = type === 'short-text' ? registrationAnswerLimits.shortText : registrationAnswerLimits.longText;
        if (value.length > max) errors[fieldId] = `Use at most ${max} characters.`;
        break;
      }
      case 'email':
        if (value.length > registrationAnswerLimits.email || !emailAddress.test(value)) errors[fieldId] = 'Enter a valid email address.';
        break;
      case 'phone': {
        const digits = value.replace(/\D/g, '').length;
        if (value.length > registrationAnswerLimits.phone || !/^\+?[\d(). -]{7,25}$/.test(value) || digits < 7 || digits > 15) errors[fieldId] = 'Enter a valid phone number.';
        break;
      }
      case 'number':
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) errors[fieldId] = 'Enter a valid number.';
        break;
      case 'dropdown':
      case 'radio':
        if (!options.includes(value)) errors[fieldId] = 'Choose from the available options.';
        break;
      case 'date':
        if (!validDate(value)) errors[fieldId] = 'Enter a valid date.';
        break;
      default:
        errors[fieldId] = 'This question is unavailable.';
    }
    if (!errors[fieldId]) answers[fieldId] = type === 'number' ? Number(value) : value;
  }
  return { answers, errors, unknown };
}
