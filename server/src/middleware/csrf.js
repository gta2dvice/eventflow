import { ApiError } from '../utils/http.js';

export function protectWrites(allowedOrigin) {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('Origin') !== allowedOrigin || req.get('X-EventFlow-Request') !== '1') {
      return next(new ApiError(403, 'Request origin could not be verified.'));
    }
    next();
  };
}
