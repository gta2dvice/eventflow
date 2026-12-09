import { ownedEvent } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { registrationFormInput } from '../utils/registrationFormValidation.js';
import { validate } from '../utils/validation.js';

function formView(event) {
  return {
    event: { id: event.id, name: event.name, publishingStatus: event.publishingStatus },
    revision: event.registrationFormRevision ?? 0,
    fields: event.registrationFields ?? [],
  };
}

export const registrationFormController = {
  async current(req, res) {
    return send(res, formView(await ownedEvent(req)));
  },

  async update(req, res) {
    const event = await ownedEvent(req);
    if (event.publishingStatus === 'cancelled') throw new ApiError(409, 'Cancelled events are read-only.');
    const { fields, revision } = validate(registrationFormInput, req.body, { nested: true });
    if (revision !== (event.registrationFormRevision ?? 0)) {
      throw new ApiError(409, 'This registration form changed while you were editing. Reopen the builder to load the latest version.');
    }
    event.registrationFields = fields;
    event.registrationFormRevision = revision + 1;
    await event.save();
    return send(res, formView(event));
  },
};
