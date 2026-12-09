import { Field } from './ui.jsx';

export function ProfileFields({ values, errors, onChange }) {
  return (
    <>
      <Field label="Organization name" name="name" autoComplete="organization" required minLength={2} maxLength={120}
        value={values.name} onChange={onChange} error={errors.name} placeholder="e.g. Northstar Collective" />
      <Field label="Phone number" name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={25}
        pattern={String.raw`\+?[0-9\(\). \-]{7,25}`} value={values.phone} onChange={onChange} error={errors.phone} placeholder="+91 98765 43210" />
    </>
  );
}

export function DescriptionField({ values, errors, onChange }) {
  return <Field label="About your organization" name="description" rows={3} maxLength={1000}
    multiline value={values.description} onChange={onChange} error={errors.description} placeholder="Tell us a little about your team" />;
}
