import { useId } from 'react';
import { choiceFieldTypes } from '../../../shared/registrationForm.mjs';
import { Field } from './ui.jsx';

const inputTypes = { email: 'email', phone: 'tel', number: 'number', date: 'date' };

function Question({ field }) {
  const id = useId();
  const label = field.label.trim() || 'Untitled question';
  const name = field.fieldId;
  const options = choiceFieldTypes.includes(field.type) ? field.options.map((option) => option.trim()).filter(Boolean) : [];

  if (field.type === 'radio' || field.type === 'checkbox') {
    return (
      <fieldset className="field min-w-0" aria-describedby={field.required && field.type === 'checkbox' ? `${id}-hint` : undefined}>
        <legend className="mb-1.5 text-sm font-semibold text-slate-700">
          {label}
          {field.required && <span className="required-mark" aria-hidden="true"> *</span>}
        </legend>
        {field.required && field.type === 'checkbox' && (
          <p id={`${id}-hint`} className="field-hint mb-1.5">Choose at least one option.</p>
        )}
        <div className="grid gap-1">
          {options.map((option, index) => (
            <label key={index} className="lp-choice-row">
              <input
                name={name}
                value={option}
                type={field.type}
                required={field.type === 'radio' && field.required}
              />
              <span className="min-w-0 break-words">{option}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (field.type === 'dropdown') {
    return (
      <Field label={label} as="select" name={name} defaultValue="" required={field.required}>
        <option value="">Choose an option</option>
        {options.map((option, index) => <option key={index} value={option}>{option}</option>)}
      </Field>
    );
  }

  return (
    <Field
      label={label}
      name={name}
      required={field.required}
      multiline={field.type === 'long-text'}
      type={inputTypes[field.type] ?? 'text'}
      step={field.type === 'number' ? 'any' : undefined}
    />
  );
}

export function RegistrationFields({ fields }) {
  return fields.map((field) => <Question key={`${field.fieldId}-${field.type}`} field={field} />);
}
