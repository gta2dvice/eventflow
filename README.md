# EventFlow

EventFlow is a multi-tenant event workspace built for the Addon Shareware full-stack hiring assignment. EventFlow supports organization accounts, profiles, the dashboard and event management.

## Run locally

Use Node.js 22.12+ (or Node.js 24 LTS), npm and a MongoDB Atlas database. MongoDB 6+ also works for local development. In Atlas, create a database user with access to the EventFlow database and allow your development IP in the project network settings.

```powershell
npm install
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Set `MONGODB_URI` and use the generated value for `JWT_SECRET` in `server/.env`. Keep `CLIENT_URL=http://localhost:5173` and `VITE_API_URL=/api` for the default local setup.

```powershell
npm run dev
```

Open http://localhost:5173. The Vite development server proxies requests under `/api` to port 5000. The API health endpoint is http://localhost:5000/api/health. To run each process in its own terminal, use `npm run dev:server` and `npm run dev:client`.

### Configuration

| File | Variable | Purpose |
| --- | --- | --- |
| Server | `MONGODB_URI` | Required Atlas or local connection string, including the intended database name |
| Server | `JWT_SECRET` | Required random signing secret of at least 32 bytes |
| Server | `CLIENT_URL` | Exact browser origin, including the port when applicable |
| Server | `PORT` | API port, defaults to 5000 |
| Server | `NODE_ENV`, `TRUST_PROXY`, `COOKIE_SAME_SITE` | Deployment configuration. Local defaults are development, 0 and lax |
| Server | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional as a group. Set all three to enable organization logo uploads |
| Server | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | SMTP configuration for the future participant confirmation flow. Port defaults to 587. Set both user and password if the relay requires authentication |
| Client | `VITE_API_URL` | Defaults to `/api`. An absolute API base URL can be used for a separately hosted API |
| Client | `DEV_API_TARGET` | Optional Vite proxy target. Set this if the API port is changed |

Without Cloudinary configuration, account creation and profile editing work without an upload. Settings supports changing organization name, phone, description and logo. Email is the fixed sign-in identifier in this phase. The optional media and SMTP services report availability at startup. SMTP delivery is wired as a service for the participant registration phase.

### Diagnose the MongoDB connection

Run from the project root in PowerShell:

```powershell
npm run db:diagnose
```

The script checks where the URI was loaded from, whether the MongoDB driver accepts its format, DNS SRV and TXT resolution, the authenticated driver connection, and read access to EventFlow collections. It prints no URI values or record contents and does not write to the database.

If the diagnostic passes, run `npm run dev:server` to exercise collection and index initialization. An authorization error at that step indicates the database user lacks permission to perform the reported operation. EventFlow retains its 8-second server selection timeout. Atlas SRV discovery starts before server selection and has its own DNS timing. Development startup failures log sanitized MongoDB details, while production startup keeps the generic message.

### Build and serve

```powershell
npm run build
npm start
```

`npm start` serves the built SPA alongside the API when the client build exists. To run that configuration locally, set `CLIENT_URL=http://localhost:5000` and open that origin. For production, set `NODE_ENV=production`, set `CLIENT_URL` to the exact HTTPS frontend origin, and keep `VITE_API_URL=/api` when serving the UI and API together. Set `TRUST_PROXY` to the verified hop count if there is a fixed proxy path that overwrites forwarded headers. Same-origin HTTPS is the simplest production deployment. Separate cross-site hosting requires `COOKIE_SAME_SITE=none` and HTTPS, and depends on browser third-party cookie policy.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database readiness |
| GET | `/api/capabilities` | Check whether logo uploads are configured |
| POST | `/api/auth/signup` | Create an organization and start a session. Accepts multipart signup and JSON without a logo |
| POST | `/api/auth/login` | Start an organization session using email and password |
| POST | `/api/auth/logout` | Revoke the current session and clear its cookie |
| GET | `/api/auth/me` | Get the signed-in organization’s profile |
| PATCH | `/api/organization/profile` | Update the signed-in profile |
| GET | `/api/dashboard` | Get metrics and previews for the signed-in organization |

Success responses use `{ success: true, data }`. Errors use `{ success: false, message, fields? }`. Browser writes require the configured `Origin` and `X-EventFlow-Request: 1`. The Axios client supplies the custom header and sends cookies. The JWT is stored in an HTTP-only cookie, expires after 12 hours and is backed by a revocable MongoDB session. Authentication rate limits are per IP and per API instance. Use a shared rate-limit store before running multiple API instances.

## Event management

In **My Events**, organizations can search or filter their events, create drafts, edit event details and cancel events. The event details form uses the browser's local time zone. Banner and logo uploads use the existing Cloudinary configuration. Cancellation closes registration and retains the event as a read-only record. Each event has a landing page builder and a registration form builder.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/events` | List the signed-in organization’s events with optional `q`, `status` and `page` filters |
| POST | `/api/events` | Create a draft from JSON or multipart form data |
| GET | `/api/events/:eventId` | Get details for an owned event |
| PATCH | `/api/events/:eventId` | Save event details and optionally replace or remove images |
| POST | `/api/events/:eventId/cancel` | Cancel an owned event and close registration |

### Landing page builder

Open **My Events** and choose **Landing page** on an event. The Classic event template starts with the hero and seven editable sections. Add, remove or reorder sections, enter public-facing content, adjust appearance, and use **Preview page** to view the unsaved design. **Save landing page** stores the layout with the event. Banner and logo edits use the same event media as **Manage event** and require Cloudinary for uploads.

The authenticated `GET` and `PATCH /api/events/:eventId/landing-page` endpoints enforce organization ownership. Saves are revision-checked. Save accepts JSON or multipart form data with a JSON `configuration` field and optional `banner` and `logo` files. The reusable `LandingPage` component receives an event and configuration as props.

### Registration form builder

Open **My Events** and choose **Registration form**. Add up to 20 questions, choose from nine answer types, and mark questions as required. Dropdown, single-choice, and multiple-choice questions accept two to eight options. Short answers, email, and phone questions can be linked to the corresponding participant details. Use the arrow buttons to reorder questions and **Try form** to interact with the live preview. **Save form** stores the ordered questions with the event.

The authenticated `GET` and `PATCH /api/events/:eventId/registration-form` endpoints enforce organization ownership. `GET` returns `event`, `revision` and `fields`. `PATCH` accepts a JSON object containing the current `revision` and the complete ordered `fields` array. Every question retains its `fieldId` across edits and reordering. Concurrent or stale edits receive HTTP 409. Cancelled events can be previewed and are read-only. The `RegistrationFields` component renders the question inputs and can be reused on a future public registration page.

## Data model

```mermaid
erDiagram
  ORGANIZATION ||--o{ EVENT : owns
  ORGANIZATION ||--o{ SESSION : authenticates
  EVENT ||--o{ TICKET_CATEGORY : offers
  EVENT ||--o{ REGISTRATION : collects
  TICKET_CATEGORY ||--o{ REGISTRATION : records
```

- **Organization** has a normalized unique email, bcrypt hash, contact information, logo, status and role.
- **Session** has a unique JWT ID and an expiry indexed for automatic cleanup.
- **Event** has a unique readable slug and indexed ownership and date fields. It contains organizer and contact data, ordered landing-page sections, stable registration-field definitions, publishing state, registration window and a capacity counter.
- **Ticket category** belongs to an event and has a case-insensitive unique name per event, a capacity and a counter.
- **Registration** references its event and ticket category. It stores a unique registration ID, optional participant contact fields, keyed answers, a field snapshot and its registration timestamp.

MongoDB accommodates varying registration responses and configurable landing pages. Express and Mongoose provide modular HTTP routing, validation and indexing. React, Vite and Tailwind keep the client build small and support responsive UI components.

### Rules for subsequent modules

Resolve organization event operations with a filter containing both the event ID and `req.organization._id`. Resolve registration and ticket operations through an owned event, and scope child queries by that event ID. Public event routes should resolve only published slugs and return explicit projections. Never accept ownership from request bodies.

When registration is implemented, use an Atlas replica-set transaction to reserve both capacity counters with conditional updates, check the registration state and window in that transaction, and insert the registration before committing. Resolve the ticket through the selected event, handle write conflicts and retries, and enqueue or send confirmations after commit. The current dashboard counts registration documents through the tenant’s events. Event and ticket counters are reserved for transactional capacity checks. Recharts can be added when a registration trend chart has data to plot.

## Tests

```powershell
npm test
```

The suite checks request protection, configuration, validation and schema behavior. To include the real MongoDB integration test, set `TEST_MONGODB_URI` to a development MongoDB instance or Atlas test cluster and run the same command. The test creates and drops a randomly named test database. Use a database user permitted to perform those operations on that test cluster.

## Scope and assumptions

- Organization workspace. Organization signup, login, logout and profile settings. Database models and an organization dashboard with event and registration totals, upcoming and past event previews, and recent registration previews.
- Active events are published events that have yet to end. Upcoming and past lists exclude cancelled events. An event currently in progress counts as active while published and appears in neither date list. Each preview lists up to five records.
- Event management supports draft creation, search and filtering, editing, image management and cancellation.
- The landing page builder supports an editable hero, seven section types, appearance controls, live preview and per-event saves.
- The registration form builder supports nine field types, required questions, ordered choices, participant-detail mapping and an interactive preview.
- Pending modules include tickets, publishing, participant registration and management, CSV export, and platform administration.
- No demo credentials are bundled. Create an organization after configuring MongoDB.
- A local development deployment uses one API process and a local Vite proxy. Logo upload and SMTP verification require service credentials.
