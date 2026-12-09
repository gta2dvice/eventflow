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
