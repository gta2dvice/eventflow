import { saveEvent } from '../services/eventMedia.js';
import { ownedEvent } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { readLandingInput } from '../utils/landingValidation.js';

function builderView(event) {
  return {
    event: {
      id: event.id,
      name: event.name,
      description: event.description,
      category: event.category,
      startsAt: event.startsAt,
      timeZone: event.timeZone,
      venue: event.mode === 'offline' ? event.venue : '',
      mode: event.mode,
      publishingStatus: event.publishingStatus,
      bannerUrl: event.banner?.url ?? null,
      logoUrl: event.logo?.url ?? null,
    },
    configuration: event.landingPage,
  };
}

export function landingPageController({ media }) {
  return {
    async current(req, res) {
      return send(res, builderView(await ownedEvent(req)));
    },

    async update(req, res) {
      const event = await ownedEvent(req);
      if (event.publishingStatus === 'cancelled') throw new ApiError(409, 'Cancelled events are read-only.');
      const { revision, removeBanner, removeLogo, ...configuration } = readLandingInput(req);
      if (revision !== (event.landingPage?.revision ?? 0)) {
        throw new ApiError(409, 'This landing page changed while you were editing. Reopen the editor to load the latest version.');
      }
      event.landingPage = { ...configuration, revision: revision + 1 };
      await saveEvent(event, { removeBanner, removeLogo }, req, media);
      return send(res, builderView(event));
    },
  };
}
