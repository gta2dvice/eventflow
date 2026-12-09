import { ApiError } from '../utils/http.js';

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = 500;
  let message = 'Something went wrong. Please try again.';
  let fields;
  if (error instanceof ApiError) {
    ({ status, message, fields } = error);
  } else if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    status = error.status;
    message = status === 413 ? 'Request is too large.' : 'Malformed JSON request.';
  } else if (error.name === 'MulterError') {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = status === 413 ? 'Images must be 2 MB or smaller.' : 'Invalid upload.';
    if (error.code === 'LIMIT_FIELD_VALUE' && error.field === 'configuration') {
      status = 413;
      message = 'This layout is too large. Shorten some sections and try again.';
    }
    if (['banner', 'logo'].includes(error.field)) fields = { [error.field]: message };
  } else if (error.name === 'ValidationError') {
    status = 400;
    message = 'Invalid input. Check the submitted values.';
  } else if (error.name === 'VersionError') {
    status = 409;
    message = 'This record changed while you were editing. Reload it and try again.';
  } else if (error.code === 11000) {
    status = 409;
    message = 'An account or record with those details already exists.';
  }
  if (status === 500) console.error('Unexpected API error:', error.name, error.code ?? '');
  return res.status(status).json({ success: false, message, ...(fields && { fields }) });
}
