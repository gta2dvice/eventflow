# EventFlow release and demo

The release configuration and verification script are in the `intern` repository root. Keep the existing `server/.env` on your machine. Use a development Atlas database for the automated check and Playwright fixtures.

## Local release check

If needed, run `npm ci` and `npx playwright install chromium`. Keep `npm run dev` running in one VS Code terminal. In a second terminal, run the following once. For an existing demo, enter the original demo password.

```powershell
$env:EVENTFLOW_DEMO_PASSWORD = Read-Host 'Enter your demo-only password, 12 characters or longer'
npm run release:check
```

The script checks the Git index and available history for private `.env` paths. It scans the index for known configured secrets, runs the backend suite and production build, and runs the Atlas diagnostic. It uploads and fetches a temporary Cloudinary image and removes that asset after the check. It sends one test confirmation through the app's SMTP code to the configured `SMTP_USER` mailbox. SMTP provider acceptance and inbox receipt are separate results. Set `EVENTFLOW_PRODUCTION_URL` to the actual HTTPS Vercel origin to validate that value locally. Without it, the production checks use a representative HTTPS origin.

If Atlas is available, the same command seeds the developer database and runs the browser tests against the local frontend and backend. The demo seed adds TechNova 2027, three ticket categories and 20 fictional participants without sending messages to them. Sign in as `technova-demo@eventflow.example` with the demo password or open `/event/technova-2027-demo`. The local Playwright HTML report is available through `npm run test:e2e:report`. If `TEST_MONGODB_URI` is present, the backend integration suite uses it to create and remove its own temporary test database.

## Render backend

1. Push the reviewed changes to the remote repository. In Render, create a Blueprint from the repository root using `render.yaml`. The template uses the paid Starter plan so Gmail SMTP on port 587 can connect. Render free web services block outbound SMTP on port 587.
2. Enter the production `MONGODB_URI`, the exact Vercel `CLIENT_URL`, the three Cloudinary values, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in Render. The template configures Gmail and generates a separate signing secret. The Render-provided `PORT` is used by the application. The template sets `TRUST_PROXY=1` for a single trusted hop immediately in front of Express. Recheck that setting if the proxy topology changes.
3. In Render, open the service's outbound network settings and add its listed ranges to Atlas Network Access. Use a database user scoped to the application's database. The backend installs with `npm ci --omit=dev`, starts with `npm start`, and uses `/api/health` for readiness.

## Vercel frontend

1. Import the same repository into Vercel and leave the Root Directory at the repository root. Select Node.js 22.x. Use `npm ci --include=dev --include=optional` if the dashboard has an Install Command override. The root `vercel.json` sets that command, builds with `npm run build`, and publishes `client/dist`.
2. Replace `https://eventflow-api.onrender.com` in `vercel.json` if Render assigns a different service URL. Set the Vercel environment variable `VITE_API_URL=/api`. The API rewrite keeps browser requests same-origin and the SPA fallback supports direct visits to dashboard and event routes.
3. Confirm Render's `CLIENT_URL` matches the final Vercel HTTPS origin exactly, without a trailing slash, and deploy the frontend. Check `https://<vercel-host>/api/health` through the rewrite. Keep backend credentials in Render's environment settings.

Provider references

- [Render Blueprints](https://render.com/docs/blueprint-spec)
- [Render outbound IP addresses](https://render.com/docs/outbound-ip-addresses)
- [Render SMTP port policy](https://render.com/articles/can-i-send-email-over-smtp-from-render)
- [Vercel rewrites](https://vercel.com/docs/routing/rewrites)
- [Vite SPA deployment on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
