# EventFlow

EventFlow is a multi-tenant event workspace built for the Addon Shareware full-stack hiring assignment. Organizations can build and publish event websites, accept registrations, and review and export participant records.

## Run locally

Use Node.js 22 LTS (22.12 or later), npm and a MongoDB Atlas database. MongoDB 6+ also works for local development. In Atlas, create a database user with access to the EventFlow database and allow your development IP in the project network settings.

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
| Server | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Optional SMTP configuration for participant confirmations. Port defaults to 587. Set both user and password if the relay requires authentication |
| Client | `VITE_API_URL` | Defaults to `/api`. An absolute API base URL can be used for a separately hosted API |
| Client | `DEV_API_TARGET` | Optional Vite proxy target. Set this if the API port is changed |

Without Cloudinary configuration, account creation and profile editing work without an upload. Settings supports changing organization name, phone, description and logo. Email is the fixed sign-in identifier. The optional media and SMTP services report availability at startup.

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
| GET | `/api/auth/me` | Get the signed-in organizationâ€™s profile |
| PATCH | `/api/organization/profile` | Update the signed-in profile |
| GET | `/api/dashboard` | Get metrics and previews for the signed-in organization |

Success responses use `{ success: true, data }`. Errors use `{ success: false, message, fields? }`. Browser writes require the configured `Origin` and `X-EventFlow-Request: 1`. The Axios client supplies the custom header and sends cookies. The JWT is stored in an HTTP-only cookie, expires after 12 hours and is backed by a revocable MongoDB session. Authentication rate limits are per IP and per API instance. Use a shared rate-limit store before running multiple API instances.

## Event management

In **My Events**, organizations can search or filter their events, create drafts, edit event details and cancel events. The event details form uses the browser's local time zone. Banner and logo uploads use the existing Cloudinary configuration. Cancellation closes registration and retains the event as a read-only record. Use the event navigation to move between event details, landing page, registration form, tickets and publishing.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/events` | List the signed-in organizationâ€™s events with optional `q`, `status` and `page` filters |
| POST | `/api/events` | Create a draft from JSON or multipart form data |
| GET | `/api/events/:eventId` | Get details for an owned event |
| PATCH | `/api/events/:eventId` | Save event details and optionally replace or remove images |
| POST | `/api/events/:eventId/cancel` | Cancel an owned event and close registration |

### Landing page builder

Open **My Events** and choose **Landing page** on an event. The Classic event template starts with the hero and seven editable sections. Add, remove or reorder sections, enter public-facing content, adjust appearance, and use **Preview page** to view the unsaved design. **Save landing page** stores the layout with the event. Banner and logo edits use the same event media as **Manage event** and require Cloudinary for uploads.

The authenticated `GET` and `PATCH /api/events/:eventId/landing-page` endpoints enforce organization ownership. Saves are revision-checked. Save accepts JSON or multipart form data with a JSON `configuration` field and optional `banner` and `logo` files. The reusable `LandingPage` component receives an event and configuration as props.

### Registration form builder

Open **My Events** and choose **Registration form**. Add up to 20 questions, choose from nine answer types, and mark questions as required. Dropdown, single-choice, and multiple-choice questions accept two to eight options. Short answers, email, and phone questions can be linked to the corresponding participant details. Use the arrow buttons to reorder questions and **Try form** to interact with the live preview. **Save form** stores the ordered questions with the event.

The authenticated `GET` and `PATCH /api/events/:eventId/registration-form` endpoints enforce organization ownership. `GET` returns `event`, `revision` and `fields`. `PATCH` accepts a JSON object containing the current `revision` and the complete ordered `fields` array. Every question retains its `fieldId` across edits and reordering. Concurrent or stale edits receive HTTP 409. Cancelled events can be previewed and are read-only. The builder preview and public event page share the `RegistrationFields` component.

### Tickets and registration settings

Open **My Events â†’ Tickets** to add, edit or deactivate free ticket categories. Names are case-insensitively unique per event. Tickets can be deleted while their registration count is zero. Existing registrations set the lower bound for both ticket and event capacity. The page shows total capacity, registered participants, and remaining inventory. Each active ticket's availability is capped by the event's remaining capacity.

Set the event-wide limit and schedule in **Registration settings**. The registration window starts at the opening time and closes at the closing time. It must close by the event end. Use **Open registrations** after publishing to enable the window. If the opening time is in the future, the public page shows when registration starts. Manually closing registration takes effect immediately and keeps the page public.

### Publishing and public links

Open **My Events â†’ Publishing**. The checklist requires valid event details, a saved landing page, at least one saved form question, an active ticket category, and valid registration settings. Images are optional. Publish and copy the stable link at `/event/:slug`. Unpublishing or cancelling removes public access. Republishing an unpublished event reuses its slug and starts with registrations closed.

The public page renders the saved layout and registration fields without sign-in. The page displays closed, scheduled, and sold-out states.

### Participant registration

Visitors choose one available free ticket, answer the organizer's questions, and select **Register for event**. A confirmed registration displays a unique registration ID. To enable email confirmations, add an **Email** question, set **Use answer as â†’ Participant email**, and configure SMTP. Make the question required if every attendee should receive an email. EventFlow attempts the email after saving the registration. Visitors can keep their registration ID when the event does not collect email or SMTP is unavailable or fails. Delivery is attempted once per saved registration.

Participant submissions require **MongoDB Atlas or a replica set** with transaction support. Standalone MongoDB still supports organizer setup and public previews. The server validates the current form and selected ticket, reconciles counts with saved registrations, then reserves one seat against both the event and ticket limits and inserts the answers and field snapshot in a single transaction. The same request key and payload return the saved registration ID without using another seat. If a network error interrupts the response, use **Retry same registration** on the public page to recover the receipt.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET, POST | `/api/events/:eventId/tickets` | List ticket inventory or create a free ticket category |
| PATCH, DELETE | `/api/events/:eventId/tickets/:ticketId` | Edit, activate, deactivate, or delete an empty ticket category |
| PATCH | `/api/events/:eventId/registration-settings` | Set `maxCapacity`, `registrationStartsAt`, and `registrationEndsAt` |
| GET, PATCH | `/api/events/:eventId/publishing` | Read checklist and status or apply `publish`, `unpublish`, `open-registration`, or `close-registration` through the `action` property |
| GET | `/api/public/events/:slug` | Read the published event's public content, questions and ticket availability |
| POST | `/api/public/events/:slug/registrations` | Validate and save one registration using `ticketId`, `formToken`, `requestKey` and `responses`. Returns a receipt with HTTP 201, or HTTP 200 for an exact retry |

The public response includes explicit fields for the published landing page and ticket availability. Add public contact information in the landing page's Contact section. The account profile, private meeting link, Cloudinary asset IDs and form revisions stay private.

### Participant management and analytics

Choose **Participants** from an event or use **Participants** in the workspace navigation to select an event. Search by name, email, phone or registration ID, filter by ticket category and inclusive UTC registration dates, and sort by registration time. Pagination and the matching count come from MongoDB. **View details** shows contact and email delivery status and the answers as originally submitted, using the saved question labels. Committed registrations show as confirmed. Older records without an email delivery status show **Not recorded**. Cancelled events remain available to the organizer for reviewing and exporting their existing registrations.

Open **Overview** on the event to review its registration total, configured capacity, bookable seats, capacity utilization, registrations by ticket, and recent participants. The Recharts line chart shows the last 30 UTC calendar days. Utilization divides actual registration records by the event limit. Available seats include both the remaining event capacity and inventory in active ticket categories. The organization dashboard aggregates actual registration records from all owned events and links to their participant records.

Choose **All participants** or **Current filtered results**, then select **Export CSV**. Filtered exports include every matching result across all pages. The UTF-8 CSV uses each historical question's stable ID in its column, with the most recent available label in the exported records. Multiple checkbox choices are encoded as JSON arrays. Text that spreadsheets could interpret as a formula is prefixed with an apostrophe. Files are named `<event-slug>-participants.csv`.

| Method | Authenticated endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/events/:eventId/participants` | Filter using `q`, `ticket`, `from`, `to` and `sort` (`newest` or `oldest`). Paginate using `page` and `limit` (25 by default, up to 100) |
| GET | `/api/events/:eventId/participants/:registrationId` | Return one registration with its historical answers |
| GET | `/api/events/:eventId/analytics` | Return registration totals, inventory, ticket counts, trends and recent records |
| GET | `/api/events/:eventId/participants/export.csv` | Stream all matching records using the same filters and sort |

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
- **Ticket category** belongs to an event and has a case-insensitive unique name per event, a capacity, a counter and an active flag.
- **Registration** references its event and ticket category. It stores a unique registration ID, optional participant contact fields, keyed answers, a field snapshot, confirmation status and its registration timestamp. The request key is unique per event and lets the server recognize retries.

MongoDB accommodates varying registration responses and configurable landing pages. Express and Mongoose provide modular HTTP routing, validation and indexing. React, Vite and Tailwind keep the client build small and support responsive UI components.

### Rules for subsequent modules

Resolve organization event operations with a filter containing both the event ID and `req.organization._id`. Resolve registration and ticket operations through an owned event, and scope child queries by that event ID. Public event routes should resolve only published slugs and return explicit projections. Never accept ownership from request bodies.

Registration increments both event and ticket version keys (`__v`) in the seat reservation transaction so organizer edits detect competing writes. Preserve these capacity and concurrency rules in future registration-management workflows. The dashboard counts registration documents through the tenant's events.

## Tests

```powershell
npm test
```

The suite covers request protection, ticket and event limits, publishing, form validation, registration retries, confirmation handling, participant query filters, analytics, historical answers, CSV escaping and formula protection. The MongoDB integration test also exercises organizer isolation, participant listing and exports, cancellation, and concurrent attempts to reserve the final seat. It is skipped without `TEST_MONGODB_URI`. Use a development replica set or Atlas test cluster to exercise the transaction. The test creates and drops a randomly named test database. Use a database user permitted to perform those operations. SMTP delivery through a live relay requires a separate check with your configured sender and a test recipient.

### Automated browser audit

Use your development `.env` files and a transaction-capable MongoDB deployment. From the repository root in VS Code PowerShell, install dependencies and Chromium, then leave the local servers running in the first terminal.

```powershell
npm ci
npx playwright install chromium
npm run dev
```

In a second terminal at the repository root, run the automated checks.

```powershell
npm test
npm run build
npm run test:e2e
npm run test:e2e:report
```

Playwright uses `http://localhost:5173` and `http://localhost:5000` by default. If your ports differ, set `E2E_FRONTEND_URL` and `E2E_BACKEND_URL` in the second terminal. Keep the API's `CLIENT_URL` and the client's `DEV_API_TARGET` aligned with those ports. The suite checks both health endpoints before opening a browser and accepts only loopback targets. It exercises signup and login, the dashboards, editing and cancelling an event, both builders, ticket settings, publishing and public links, registration, participant filters and details, CSV downloads and cross-organization access. A separate test checks mobile routing and the sign-in screen.

Each full browser run creates two uniquely named QA accounts and its own event. It cancels that event at the end and attempts cancellation if an earlier step fails. The test leaves its synthetic accounts and registrations available for inspection. Use a development database and avoid pointing your local backend at production data while testing. The report and failure traces stay local, with paths ignored by Git. The test keeps the visitor email as a custom answer so the live workflow does not attempt SMTP delivery to a fictional address.

### TechNova 2027 demo

For a separate, populated organizer demo, run the following from the repository root. Set a demo-only password with at least 12 characters, or let PowerShell generate one and keep it in your own terminal for signing in. The script uses the database configured for the backend and requires transaction support.

```powershell
$env:EVENTFLOW_DEMO_PASSWORD = 'Demo-' + [guid]::NewGuid().ToString('N')
npm run seed:demo
```

Use `technova-demo@eventflow.example` to sign in, or open [TechNova 2027](http://localhost:5173/event/technova-2027-demo). The seed creates its own organization, a published landing page, nine question types, three ticket categories, and 20 fictional registrations. Running it again with the original demo password keeps the existing demo data and avoids duplicates. It sends no email. The browser tests use their own data and can run without seeding the demo.

## Production deployment preparation

For the Render API and Vercel frontend, use the root `render.yaml` and `vercel.json` and follow the [deployment guide](README-DEPLOYMENT.md). The Vercel API rewrite keeps the browser on one HTTPS origin. With the local app running, `npm run release:check` runs the consolidated release verification. The guide covers the demo password, service checks and Playwright setup.

### Serving the client from Express

Use one HTTPS origin for the built React client and Express API. Build with a relative `VITE_API_URL=/api` or leave the variable unset. Configure these server values in the hosting environment.

| Setting | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `CLIENT_URL` | Exact HTTPS origin for the deployed app |
| `MONGODB_URI` | Production Atlas connection string with the intended database name |
| `JWT_SECRET` | A unique private secret of at least 32 bytes |
| `PORT` | Host-assigned internal port, or the app default of `5000` |
| `TRUST_PROXY` | Verified number of trusted proxy hops when requests pass through a reverse proxy |
| `COOKIE_SAME_SITE` | `lax` for the same-origin setup |

Use `npm ci` followed by `npm run build` as the build command and `npm start` as the start command. Keep `client/dist` with the deployed app. Configure `/api/health` as the readiness endpoint. Store `MONGODB_URI`, `JWT_SECRET`, and any Cloudinary or SMTP credentials in the host's secret manager. Verify that the deployment can reach Atlas and that the database user can create the app's indexes. Use a staging database for smoke tests and review the Playwright report before switching traffic to the release.

## Scope and assumptions

- Organization workspace. Organization signup, login, logout and profile settings. Database models and an organization dashboard with event and registration totals, upcoming and past event previews, and recent registration previews.
- Active events are published events that have yet to end. Upcoming and past lists exclude cancelled events. An event currently in progress counts as active while published and appears in neither date list. Each preview lists up to five records.
- Event management supports draft creation, search and filtering, editing, image management and cancellation.
- The landing page builder supports an editable hero, seven section types, appearance controls, live preview and per-event saves.
- The registration form builder supports nine field types, required questions, ordered choices, participant-detail mapping and an interactive preview.
- Phase 3 includes free ticket inventory, event-wide limits and registration windows, publishing, and the public event page with dynamic form validation.
- Phase 4 includes participant registration and confirmation, participant management, event analytics, and CSV export.
- No demo credentials are bundled. Create an organization after configuring MongoDB.
- A local development deployment uses one API process and a local Vite proxy. Logo upload and SMTP verification require service credentials.

## Smart Attendance & Certification

Open an event and select **Attendance & certificates**. Under settings, enable check-in and save the opening and closing times. The default window runs from the event start up to the end time. The attendance register refreshes every ten seconds while visible. Search by name or registration ID, filter by category and attendance status, and export the matching rows.

New registrations receive a private ticket link on the receipt and in the confirmation email when delivery is configured. Use **Get ticket link** for earlier registrations. Participants can print the ticket or download its PDF. Organizers can scan the QR code with a front or rear camera, upload a QR image, or enter a registration ID. Camera access requires HTTPS or localhost. An atomic MongoDB transaction records the first scan. Repeat scans return its original time.

After the event ends, enable certificates, choose a title, and preview a sample PDF. Issue certificates individually or in bulk for checked-in participants. Each certificate records the participant, event, organizer, title and event date at issuance. Participants download the PDF from their ticket. Public verification hides participant names by default. Revocation requires a reason and prevents further downloads. Bulk issuance preserves existing and revoked certificate IDs.

**Demo.** On a development replica set, run `npm run seed:demo` with a demo-only password in `EVENTFLOW_DEMO_PASSWORD`. Fresh TechNova fixtures include twenty fictional participants and four recorded check-ins. Re-running the seed preserves existing fixtures. Select a pending participant, open their ticket, and upload the QR image or enter their registration ID to demonstrate admission. Open **TechNova Â· Completed workshop** for a separate past-event fixture. Select **Verify certificate**, or open Avery Demoâ€™s ticket and download the issued certificate.

```mermaid
flowchart TD
  R["Registration receipt"] --> T["Private ticket and QR"]
  T --> S["Organizer scans or enters registration ID"]
  S --> A["Event-scoped atomic check-in"]
  A --> L["Live attendance dashboard"]
  L --> C["Organizer issues after event ends"]
  C --> P["Participant downloads certificate"]
  C --> V["Public verification"]
```

**API.** Organizer routes require the existing organization session. Writes also require the configured frontend origin and the EventFlow request header. All paths below start with `/api`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /events/:eventId/attendance | Register, counts and hourly trend |
| PATCH | /events/:eventId/attendance/settings | Check-in window, certificate and privacy controls |
| POST | /events/:eventId/attendance/check-in | Admit by QR credential or registration ID |
| GET | /events/:eventId/attendance/export.csv | Export with q, status and category filters |
| POST | /events/:eventId/attendance/tickets/:id | Retrieve or create a private ticket link |
| GET | /events/:eventId/attendance/certificate-preview.pdf | Download a sample using saved settings |
| POST | /events/:eventId/attendance/certificates | Issue using registrationId or explicit all=true |
| POST | /events/:eventId/attendance/certificates/:id/revoke | Revoke with a reason |
| GET | /public/tickets/:token | Private bearer ticket |
| GET | /public/tickets/:token/ticket.pdf | Download ticket |
| GET | /public/tickets/:token/certificate.pdf | Download issued certificate |
| GET | /public/certificates/:id | Verify certificate status |

For database integration tests, set `TEST_MONGODB_URI` to a disposable MongoDB replica set and run `npm test`. Run `npm run build` and `npm run test:e2e` with the local test app running. Use an isolated database and disable SMTP for browser fixtures.

## Professional organizer workspace

The redesign gives event operators persistent workspace navigation, event-level task navigation, and table-first participant management. The landing and registration studios separate the content outline, preview canvas, and editable controls. Both use the same renderers as their public screens, so appearance and validation stay consistent. Ticket and certificate pages share status and document actions with the organizer workflow.

The editor layout draws on Webflow's [Navigator](https://help.webflow.com/hc/en-us/articles/33961320786451-Navigator) and [breakpoint preview](https://help.webflow.com/hc/en-us/articles/33961300305811-Breakpoints-overview). Participant search and export apply [Carbon's data-table toolbar conventions](https://v10.carbondesignsystem.com/components/data-table/usage/).

Run `npm run test:e2e` against a disposable local environment. The browser suite covers the original registration flow, builder viewport controls, QR image check-in, certificate issuance and revocation, keyboard navigation, and mobile overflow. The workflow uploads the HTML report with visual evidence from the browser run.

### Record a local demo

With Node 22.x, installed workspace dependencies, and a writable local MongoDB replica set named `rs0` on port 27017, run:

```sh
npm run demo
```

Open **http://localhost:5183/login**. The launcher uses the dedicated `eventflow_demo` database, starts its API on loopback port 5100 and generates a fresh recording-account password. Leave the terminal running during the recording. The password autofill is served only by the local development frontend. SMTP and Cloudinary are disabled. If your local replica set uses another port, set `EVENTFLOW_DEMO_MONGO_PORT` to that port. For first-time dependency installation use `npm ci`.

| Time | Recording action |
| --- | --- |
| 0:00–0:35 | On Login choose **Use Demo Account**, then **Sign in**. On Dashboard choose **Seed Demo Workspace**. Show the five events and registration totals. Seeding again preserves those records. |
| 0:35–1:25 | In **My Events** open CodeSprint Hackathon. Show its landing page, registration form and tickets. **Fill Demo Data** loads editable values. Use the normal save buttons. Publish through the Publishing page when ready. |
| 1:25–2:15 | In TechNova Summit open **Participants**. Choose 10, 20 or 50 and **Generate Demo Participants**. Search, filter and export CSV. For a separate event you've created and published, open the public page and choose **Fill Demo Data**, review, then **Register for event**. |
| 2:15–3:25 | In Developer Networking Meetup open **Attendance & certificates**, choose **Prepare Demo Ticket**, then **Download QR image**. Return to attendance and upload the PNG under **Scan QR image**. Upload it again to show duplicate detection. |
| 3:25–4:35 | Choose **Prepare Certificate Demo** to open the completed workshop. Preview the certificate and issue it to the eligible checked-in guest. Open the participant ticket for the PDF and public verification. Revoke an issued certificate and revisit verification. The workshop also includes absent and cancelled registrations. Reset and seed before a new recording to refresh the sample dates. |
| 4:35–5:00 | Return to Dashboard. **Reset Demo Workspace** asks for confirmation and removes marked fixtures. If a fixture event contains manually created registrations or tickets, reset stops before deleting anything. Use a separately created event for recording manual registration when you want to reset the fixtures afterward. |

The signup, event, landing page, registration form, ticket and public registration autofills leave submission to the presenter. To run the demo browser suite, use a disposable local replica set and start the app with `npm run demo`. Set `E2E_FRONTEND_URL=http://localhost:5183` and use `npx playwright test --config playwright.demo.config.mjs`. The suite seeds and resets the designated recording account.
