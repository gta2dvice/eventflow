import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { browserTargets } from './targets.mjs';

const { frontend, backend } = browserTargets();
const day = 86400000;
const localMinute = (date) => date.toISOString().slice(0, 16);
const questions = [
  ['Attendee name', 'short-text', 'name'], ['Attendee email', 'email'], ['Attendee phone', 'phone', 'phone'],
  ['Why attend?', 'long-text'], ['Years of experience', 'number'], ['Track', 'dropdown', '', 'Engineering\nDesign'],
  ['Session preference', 'radio', '', 'Talks\nWorkshops'], ['Topics', 'checkbox', '', 'Web\nCloud'], ['Arrival day', 'date'],
];

async function signup(page, email, password) {
  await page.goto('/signup');
  await page.getByLabel('Organization name').fill('EventFlow Automated QA');
  await page.getByLabel('Phone number').fill('+910000000001');
  await page.getByLabel('Organization email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function login(page, email, password) {
  await page.getByLabel('Organization email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function addTicket(page, name, capacity) {
  await page.getByRole('button', { name: 'Add category' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await dialog.getByRole('spinbutton', { name: 'Capacity', exact: true }).fill(String(capacity));
  await dialog.getByRole('button', { name: 'Save ticket' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function downloadCsv(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-participants\.csv$/);
  return readFile(await download.path(), 'utf8');
}

test.beforeAll(async () => {
  for (const origin of new Set([backend, frontend])) {
    const healthUrl = `${origin}/api/health`;
    const response = await fetch(healthUrl, { signal: AbortSignal.timeout(8000) }).catch((cause) => {
      throw new Error(`Cannot reach EventFlow at ${healthUrl}. Start the local app with npm run dev and check the configured ports.`, { cause });
    });
    expect(response.ok, `Expected EventFlow health at ${healthUrl}`).toBeTruthy();
    expect(await response.json()).toMatchObject({ success: true, data: { status: 'ok' } });
  }
});

test('all nine modules work for an isolated organizer and visitor', async ({ page, browser, context }, testInfo) => {
  const run = randomUUID();
  const email = `e2e-${run}@eventflow.example`;
  const password = `Qa-${randomUUID()}`;
  const eventName = `TechNova QA ${run.slice(0, 8)}`;
  const participant = 'Avery QA Visitor';
  const now = Date.now();
  const eventDate = new Date(now + 7 * day).toISOString().slice(0, 10);
  const guest = await browser.newContext({ baseURL: frontend, timezoneId: 'UTC' });
  let eventPath;
  let publicPath;
  let completed = false;

  try {
    await test.step('1–2. Sign up, sign out, reject bad credentials and restore the dashboard', async () => {
      await page.goto('/events/new');
      await expect(page).toHaveURL(/\/login$/);
      await signup(page, email, password);
      await expect(page.getByRole('heading', { name: 'Total registrations' })).toBeVisible();
      await page.getByRole('button', { name: 'Logout' }).click();
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(page).toHaveURL(/\/login$/);
      await login(page, email, `${password}-wrong`);
      await expect(page.getByRole('alert')).toContainText('Email or password is incorrect');
      await login(page, email, password);
      await expect(page).toHaveURL(/\/dashboard$/);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    });

    await test.step('3. Create and manage an event using separate date and time fields', async () => {
      await page.getByRole('link', { name: 'Create event', exact: true }).click();
      await page.getByLabel('Event name').fill(eventName);
      const category = page.getByRole('textbox', { name: 'Category', exact: true });
      await expect(category).toHaveJSProperty('required', true);
      await category.fill('Technology');
      await page.getByRole('textbox', { name: 'Description', exact: true }).fill('End-to-end test event.');
      await page.getByLabel('Start date').fill(eventDate);
      await expect(page.getByLabel('End date')).toHaveValue(eventDate);
      await page.getByLabel('Start time').fill('09:00');
      await page.getByLabel('End time').fill('08:00');
      await page.getByRole('textbox', { name: 'Venue', exact: true }).fill('QA auditorium');
      await page.getByRole('button', { name: 'Save draft' }).click();
      await expect(page.getByText('Enter a valid end time after the start time.')).toBeVisible();
      await page.getByLabel('End time').fill('12:00');
      const [created] = await Promise.all([
        page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/events', { timeout: 15000 }),
        page.getByRole('button', { name: 'Save draft' }).click(),
      ]);
      expect(created.status()).toBe(201);
      const { data } = await created.json();
      expect(data.startsAt).toBe(`${eventDate}T09:00:00.000Z`);
      eventPath = `/events/${data.id}`;
      publicPath = `/event/${data.slug}`;
      await expect(page.getByRole('heading', { name: eventName })).toBeVisible();
      await page.getByRole('link', { name: `Manage ${eventName}` }).click();
      await expect(page.getByLabel('Start time')).toHaveValue('09:00');
      await page.getByRole('textbox', { name: 'Venue', exact: true }).fill('Updated QA auditorium');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Updated QA auditorium', { exact: true })).toBeVisible();
    });

    await test.step('4. Customize and save the landing page', async () => {
      await page.goto(`${eventPath}/landing-page`);
      await page.getByLabel('Headline').fill(`${eventName} live`);
      await page.getByRole('button', { name: 'Mobile', exact: true }).click();
      const canvas = page.getByLabel('Live landing page preview');
      await expect(canvas.getByRole('heading', { name: `${eventName} live` })).toBeVisible();
      expect((await canvas.locator('.builder-canvas-frame').boundingBox()).width).toBeLessThanOrEqual(390);
      await page.getByRole('button', { name: 'Desktop', exact: true }).click();
      await page.getByLabel('Font', { exact: true }).selectOption('serif');
      await page.getByLabel('Page background').selectOption('warm');
      await page.getByRole('button', { name: 'Save landing page' }).click();
      await expect(page.getByText('Landing page saved.', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Headline')).toHaveValue(`${eventName} live`);
      await expect(page.getByLabel('Font', { exact: true })).toHaveValue('serif');
      await testInfo.attach('Landing page builder', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('5. Build and save all nine registration field types', async () => {
      await page.goto(`${eventPath}/registration-form`);
      const questionsEditor = page.locator('#registration-form-builder');
      for (const [index, [label, type, mapping, choices]] of questions.entries()) {
        await questionsEditor.getByRole('button', { name: 'Add question', exact: true }).click();
        const question = page.getByRole('region', { name: `Question ${index + 1}`, exact: true });
        await question.getByLabel('Question label').fill(label);
        await question.getByLabel('Answer type').selectOption(type);
        if (mapping) await question.getByLabel('Use answer as').selectOption(mapping);
        if (choices) await question.getByLabel('Choices').fill(choices);
        await question.getByLabel('Required question').check();
      }
      await page.getByRole('button', { name: 'Save form' }).click();
      await expect(page.getByText('Registration form saved.', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Question label')).toHaveCount(9);
    });

    await test.step('6. Configure ticket categories, event capacity and registration dates', async () => {
      await page.goto(`${eventPath}/tickets`);
      await addTicket(page, 'General', 2);
      await addTicket(page, 'VIP', 1);
      await page.getByLabel('Maximum total registrations').fill('3');
      await page.getByLabel('Registration opens').fill(localMinute(new Date(now - day)));
      await page.getByLabel('Registration closes').fill(localMinute(new Date(now + day)));
      await page.getByRole('button', { name: 'Save registration settings' }).click();
      await expect(page.getByText('Registration settings saved.', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Maximum total registrations')).toHaveValue('3');
    });

    await test.step('7. Publish, copy and open the public link, and toggle registration', async () => {
      await page.goto(`${eventPath}/publishing`);
      await expect(page.getByRole('button', { name: 'Publish event', exact: true })).toBeEnabled();
      expect((await guest.request.get(`/api/public/events/${publicPath.split('/').at(-1)}`)).status()).toBe(404);
      await page.getByRole('button', { name: 'Publish event', exact: true }).click();
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByRole('button', { name: 'Copy URL' }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${frontend}${publicPath}`);
      const [publicPage] = await Promise.all([
        context.waitForEvent('page', { timeout: 15000 }),
        page.getByRole('link', { name: 'Open public page' }).click(),
      ]);
      await expect(publicPage).toHaveURL(`${frontend}${publicPath}`);
      await expect(publicPage.getByRole('heading', { name: `${eventName} live` })).toBeVisible();
      await publicPage.close();
      await page.getByRole('button', { name: 'Unpublish event' }).click();
      await expect(page.getByRole('link', { name: 'Open public page' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Publish event', exact: true }).click();
      await page.getByRole('button', { name: 'Open registrations' }).click();
      await page.getByRole('button', { name: 'Close registrations' }).click();
      await expect(page.getByRole('link', { name: 'Open public page' })).toBeVisible();
      await page.getByRole('button', { name: 'Open registrations' }).click();
      await expect(page.getByRole('button', { name: 'Close registrations' })).toBeVisible();
    });

    await test.step('8. Register a public visitor and receive a confirmation ID', async () => {
      const visitor = await guest.newPage();
      await visitor.goto(publicPath);
      await expect(visitor.getByRole('heading', { name: `${eventName} live` })).toBeVisible();
      await visitor.getByRole('link', { name: 'View registration' }).click();
      await visitor.getByLabel('Ticket category').selectOption({ label: 'General' });
      await visitor.getByLabel('Attendee name').fill(participant);
      await visitor.getByLabel('Attendee email').fill('avery@eventflow.example');
      await visitor.getByLabel('Attendee phone').fill('+910000000002');
      await visitor.getByLabel('Why attend?').fill('=Learn together');
      await visitor.getByLabel('Years of experience').fill('2');
      await visitor.getByRole('combobox', { name: 'Track', exact: true }).selectOption('Engineering');
      await visitor.getByRole('radio', { name: 'Talks' }).check();
      await visitor.getByRole('checkbox', { name: 'Web' }).check();
      await visitor.getByRole('checkbox', { name: 'Cloud' }).check();
      await visitor.getByLabel('Arrival day').fill(eventDate);
      await visitor.getByRole('button', { name: 'Register for event' }).click();
      await expect(visitor.getByText('Registration confirmed', { exact: true })).toBeVisible();
      await expect(visitor.getByText(/^EF-[0-9A-F]{24}$/)).toBeVisible();
      await visitor.getByRole('link',{ name:'Open your event ticket' }).click();
      const qr = visitor.getByAltText('Private admission QR code');
      await expect(qr).toBeVisible();
      const image = Buffer.from((await qr.getAttribute('src')).split(',')[1], 'base64');
      const pdf = await visitor.request.get(await visitor.getByRole('link',{ name:'Download ticket PDF' }).getAttribute('href'));
      expect((await pdf.body()).subarray(0,5).toString()).toBe('%PDF-');
      await page.goto(eventPath + '/attendance');
      await page.getByText('Attendance and certificate settings',{exact:true}).click();
      await page.getByLabel('Enable check-in').check();
      await page.getByLabel('Check-in opens').fill(localMinute(new Date(now-day)));
      await page.getByRole('button',{name:'Save settings'}).click();
      await expect(page.getByRole('status').filter({hasText:'Settings saved.'})).toBeVisible();
      const upload = page.getByLabel('Scan QR image');
      const file = { name:'ticket.png', mimeType:'image/png', buffer:image };
      await upload.setInputFiles(file);
      await expect(page.getByRole('status').filter({hasText:'Checked in ·'})).toBeVisible();
      await upload.setInputFiles(file);
      await expect(page.getByRole('status').filter({hasText:'Already checked in'})).toBeVisible();
    });

    await test.step('9. Review analytics, search, filter, inspect historical answers and export CSV', async () => {
      await page.goto(`${eventPath}/registration-form`);
      await page.getByRole('region', { name: 'Question 4', exact: true }).getByLabel('Question label').fill('What would you like to learn?');
      await page.getByRole('button', { name: 'Save form' }).click();
      await expect(page.getByText('Registration form saved.', { exact: true })).toBeVisible();
      await page.goto(eventPath);
      await expect(page.getByRole('heading', { name: 'Event overview' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Registration trend' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Registrations by ticket' })).toBeVisible();
      await expect(page.getByText(participant, { exact: true })).toBeVisible();
      await page.getByRole('link', { name: 'View participants' }).click();
      await expect(page.getByText('1 matching participant', { exact: true })).toBeVisible();
      await page.getByLabel('Search participants').fill('nobody matches');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('0 matching participants', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(page.getByText('1 matching participant', { exact: true })).toBeVisible();
      await page.getByLabel('Ticket category').selectOption({ label: 'VIP' });
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('0 matching participants', { exact: true })).toBeVisible();
      await page.getByLabel('Search participants').fill('Avery');
      await page.getByLabel('Ticket category').selectOption({ label: 'General' });
      await page.getByLabel('From date (UTC)').fill(new Date(now - day).toISOString().slice(0, 10));
      await page.getByLabel('To date (UTC)').fill(new Date(now + day).toISOString().slice(0, 10));
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('1 matching participant', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: /View details for EF-/ }).click();
      const dialog = page.getByRole('dialog');
      for (const answer of ['Why attend?', 'Talks', 'Web', 'Cloud', '=Learn together']) {
        await expect(dialog.getByText(answer, { exact: true })).toBeVisible();
      }
      await dialog.getByRole('button', { name: 'Close dialog' }).click();
      const filtered = await downloadCsv(page);
      expect(filtered).toContain(participant);
      expect(filtered).toContain("'=Learn together");
      await page.getByLabel('Export scope').selectOption('all');
      expect(await downloadCsv(page)).toContain(participant);
      await page.goto('/dashboard');
      await expect(page.getByText(participant, { exact: true })).toBeVisible();
      await testInfo.attach('Organizer dashboard', { body: await page.screenshot(), contentType: 'image/png' });
      const desktop = page.viewportSize();
      await page.setViewportSize({ width: 390, height: 844 });
      const menu = page.getByRole('button', { name: 'Open workspace menu' });
      await menu.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#workspace-navigation').getByRole('button', { name: 'Close workspace menu' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await testInfo.attach('Organizer dashboard mobile', { body: await page.screenshot(), contentType: 'image/png' });
      await page.setViewportSize(desktop);
    });

    await test.step('Issue, download, verify and revoke an attendance certificate', async () => {
      const headers = { Origin: frontend, 'X-EventFlow-Request': '1' };
      const patch = async (suffix, data) => {
        const response = await page.request.patch('/api' + eventPath + suffix, { data, headers });
        expect(response.ok(), await response.text()).toBeTruthy();
      };
      const iso = (days) => new Date(now + days * day).toISOString();
      await patch('/registration-settings', {
        maxCapacity: 3, registrationStartsAt: iso(-4), registrationEndsAt: iso(-3),
      });
      await patch('', {
        name: eventName, description: 'End-to-end test event.', category: 'Technology', mode: 'offline',
        venue: 'QA auditorium', organizerName: 'QA organizer', contactEmail: email,
        startsAt: iso(-2), endsAt: iso(-1),
      });
      await page.goto(eventPath + '/attendance');
      await page.getByText('Attendance and certificate settings', { exact: true }).click();
      await page.getByLabel('Enable certificates').check();
      await page.getByRole('button', { name: 'Save settings' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Settings saved.' })).toBeVisible();
      await page.getByRole('button', { name: 'Issue certificate', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Certificates issued: 1' })).toBeVisible();
      const verifyPath = await page.getByRole('link', { name: 'Verify certificate' }).getAttribute('href');
      const visitor = await guest.newPage();
      await visitor.goto(verifyPath);
      await expect(visitor.getByRole('heading', { name: 'Valid certificate' })).toBeVisible();
      await expect(visitor.getByText(participant, { exact: true })).toHaveCount(0);
      await testInfo.attach('Public certificate verification', { body: await visitor.screenshot(), contentType: 'image/png' });
      await page.getByRole('button', { name: 'Get ticket link' }).click();
      await visitor.goto(await page.getByRole('link', { name: 'Open participant ticket' }).getAttribute('href'));
      const pdfLink = visitor.getByRole('link', { name: 'Download certificate PDF' });
      const pdfPath = await pdfLink.getAttribute('href');
      expect((await (await visitor.request.get(pdfPath)).body()).subarray(0, 5).toString()).toBe('%PDF-');
      await page.getByRole('button', { name: 'Revoke certificate' }).click();
      await page.getByLabel('Reason for revocation').fill('End-to-end verification');
      await page.getByRole('button', { name: 'Confirm revocation' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Certificate revoked.' })).toBeVisible();
      await visitor.goto(verifyPath);
      await expect(visitor.getByRole('heading', { name: 'Certificate revoked or invalidated' })).toBeVisible();
      expect((await visitor.request.get(pdfPath)).status()).toBe(404);
      await visitor.close();
    });

    await test.step('Isolation and cancellation preserve records and block public access', async () => {
      const outsider = await guest.newPage();
      await signup(outsider, `outsider-${run}@eventflow.example`, password);
      for (const suffix of ['/participants', '/participants/export.csv', '/analytics']) {
        expect((await guest.request.get(`/api${eventPath}${suffix}`)).status()).toBe(404);
      }
      await page.goto(`${eventPath}/edit`);
      await page.getByRole('button', { name: 'Cancel event' }).click();
      await page.getByRole('button', { name: 'Confirm cancellation' }).click();
      await expect(page.getByText('Event cancelled.', { exact: true })).toBeVisible();
      await outsider.goto(publicPath);
      await expect(outsider.getByRole('heading', { name: 'Event unavailable' })).toBeVisible();
      await page.goto(`${eventPath}/participants`);
      await expect(page.getByText(participant, { exact: true })).toBeVisible();
    });
    completed = true;
  } finally {
    await guest.close();
    if (eventPath) {
      if (!completed) {
        await page.request.post(`/api${eventPath}/cancel`, {
          headers: { Origin: frontend, 'X-EventFlow-Request': '1' }, timeout: 5000,
        }).catch(() => {});
      }
      await testInfo.attach('QA fixture', { body: `${email}\n${eventPath}\n${publicPath}`, contentType: 'text/plain' });
    }
  }
});

test('mobile visitors can reach public routing and protected screens redirect to sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/event/missing-qa-${randomUUID()}`);
  await expect(page.getByRole('heading', { name: 'Event unavailable' })).toBeVisible();
  await page.goto('/participants');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
