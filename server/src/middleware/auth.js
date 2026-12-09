import { Organization } from '../models/Organization.js';
import { ApiError } from '../utils/http.js';

export function requireOrganization(sessions) {
  return async (req, _res, next) => {
    const organizationId = await sessions.organizationId(req);
    if (!organizationId) throw new ApiError(401, 'Please sign in to continue.');

    const organization = await Organization.findOne({ _id: organizationId, status: 'active', role: 'organization' });
    if (!organization) throw new ApiError(401, 'Please sign in to continue.');
    req.organization = organization;
    next();
  };
}
