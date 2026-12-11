import { expect, test } from '@playwright/test';

test('local recording account seeds, registers, scans and resets its workspace', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept());
  await page.goto('/login');
  await page.getByRole('button', { name: 'Use Demo Account' }).click();
  await expect(page.getByLabel('Organization email')).toHaveValue('recording@eventflow.example');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
  const api = async path => {
    const response = await page.request.get('/api/' + path);
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data;
  };
  for (let i = 0; i < 2; i++) {
    const seeded = page.waitForResponse(r => r.url().endsWith('/demo/seed'));
    await page.getByRole('button', { name: 'Seed Demo Workspace' }).click();
    expect((await seeded).status()).toBe(200);
  }
  const { events } = await api('events');
  expect(events).toHaveLength(5);
  const meetup = events.find(e => e.name === 'Developer Networking Meetup');
  const path = '/events/' + meetup.id;
  await page.goto(path + '/participants');
  await page.getByRole('button', { name: 'Generate Demo Participants' }).click();
  await expect(page.getByText('Generated 10 participants.')).toBeVisible();
  await page.goto(path + '/attendance');
  await page.getByRole('button', { name: 'Prepare Demo Ticket' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download admission QR image' }).click();
  const filename = await (await download).path();
  await page.goto(path + '/attendance');
  for (const duplicate of [false, true]) {
    const admitted = page.waitForResponse(r => r.url().endsWith('/attendance/check-in'));
    await page.getByLabel('Scan QR image').setInputFiles(filename);
    expect((await (await admitted).json()).data.duplicate).toBe(duplicate);
  }
  await page.getByRole('button', { name: 'Prepare Certificate Demo' }).click();
  const workshop = events.find(e => e.name === 'Full-Stack Development Workshop');
  await expect(page).toHaveURL(new RegExp(workshop.id + '/attendance$'));
  const centre = await api('events/' + workshop.id + '/attendance');
  const valid = centre.people.find(p => p.certificateId && !p.revoked);
  const revoked = centre.people.find(p => p.revoked);
  expect(valid).toBeTruthy();
  expect(revoked).toBeTruthy();
  expect((await api('public/certificates/' + valid.certificateId)).valid).toBe(true);
  await page.goto('/dashboard');
  const reset = page.waitForResponse(r => r.url().endsWith('/demo/reset'));
  await page.getByRole('button', { name: 'Reset Demo Workspace' }).click();
  expect((await reset).status()).toBe(200);
  expect((await api('events')).total).toBe(0);
});
