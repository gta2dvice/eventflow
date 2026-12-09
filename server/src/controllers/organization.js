import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Organization } from '../models/Organization.js';
import { ApiError, send } from '../utils/http.js';
import { loginInput, profileInput, signUpInput, validate } from '../utils/validation.js';

const saltRounds = 12;
const unknownAccountHash = bcrypt.hashSync(randomBytes(32).toString('hex'), saltRounds);

function publicProfile(organization) {
  const { id, name, email, phone, logo, description, status, role, createdAt, updatedAt } = organization;
  return { id, name, email, phone, logoUrl: logo?.url ?? null, description, status, role, createdAt, updatedAt };
}

export function organizationController({ sessions, media }) {
  return {
    async signUp(req, res) {
      const { password, ...profile } = validate(signUpInput, req.body);
      if (await Organization.exists({ email: profile.email })) {
        throw new ApiError(409, 'An account with that email already exists.');
      }
      const passwordHash = await bcrypt.hash(password, saltRounds);
      const logo = await media.uploadLogo(req.file);
      let organization;
      try {
        organization = await Organization.create({ ...profile, passwordHash, logo });
      } catch (error) {
        await media.discardLogo(logo);
        if (error.code === 11000) throw new ApiError(409, 'An account with that email already exists.');
        throw error;
      }

      try {
        await sessions.start(req, res, organization.id);
      } catch {
        throw new ApiError(503, 'Your account was created. Please sign in to continue.');
      }
      return send(res, publicProfile(organization), 201);
    },
    async login(req, res) {
      const { email, password } = validate(loginInput, req.body, { generic: true });
      const organization = await Organization.findOne({ email }).select('+passwordHash');
      const matches = await bcrypt.compare(password, organization?.passwordHash ?? unknownAccountHash);
      if (!matches || organization?.status !== 'active' || organization.role !== 'organization') {
        throw new ApiError(401, 'Email or password is incorrect.');
      }
      await sessions.start(req, res, organization.id);
      return send(res, publicProfile(organization));
    },
    async logout(req, res) {
      await sessions.end(req, res);
      return send(res, { signedOut: true });
    },
    current(req, res) {
      return send(res, publicProfile(req.organization));
    },
    async update(req, res) {
      const { removeLogo, ...profile } = validate(profileInput, req.body);
      const organization = req.organization;
      if (removeLogo && req.file) throw new ApiError(400, 'Choose whether to replace or remove the logo.');
      const previousLogo = organization.logo;
      const uploaded = await media.uploadLogo(req.file);
      organization.set(profile);
      if (uploaded || removeLogo) organization.logo = uploaded;
      try {
        await organization.save();
      } catch (error) {
        await media.discardLogo(uploaded);
        throw error;
      }
      if (uploaded || removeLogo) await media.discardLogo(previousLogo);
      return send(res, publicProfile(organization));
    },
  };
}
