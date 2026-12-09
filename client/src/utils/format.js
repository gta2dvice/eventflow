const calendar = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const number = new Intl.NumberFormat();
const dateAndTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const formatDateTime = (value) => dateAndTime.format(new Date(value));

export const formatDate = (value) => calendar.format(new Date(value));
export const formatNumber = (value) => number.format(value);

export function validatePassword(value) {
  if (value.length < 12) return 'Use at least 12 characters.';
  if (new TextEncoder().encode(value).length > 72) return 'Password must fit within 72 UTF-8 bytes.';
  return '';
}
