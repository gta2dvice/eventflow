import { DemoFill } from '../components/DemoFill.jsx';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Ticket } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { registrationFormLimits, validateRegistrationAnswers } from '../../../shared/registrationForm.mjs';
import { LandingPage } from '../components/landing/LandingPage.jsx';
import { RegistrationFields } from '../components/RegistrationFields.jsx';
import { Badge, Brand, Button, Field, Loading, Notice } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

function useRegistrationState(registration) {
  const [now, setNow] = useState(Date.now);
  const opensAt = Date.parse(registration.opensAt);
  const closesAt = Date.parse(registration.closesAt);
  useEffect(() => {
    if (registration.state !== 'open' && registration.state !== 'upcoming') return;
    const next = now < opensAt ? opensAt : closesAt;
    if (!(next > now)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(next - now + 1, 2147483647));
    return () => clearTimeout(timer);
  }, [opensAt, closesAt, now, registration.state]);
  if (registration.state === 'closed' || now >= closesAt) return 'closed';
  if (registration.state === 'upcoming' && now < opensAt) return 'upcoming';
  return registration.remaining === 0 ? 'sold-out' : 'open';
}

const confirmationMessages = {
  sent: 'The confirmation email was sent.',
  failed: 'The confirmation email could not be sent. Keep your registration ID.',
  unavailable: 'Email confirmation is unavailable for this event. Keep your registration ID.',
  pending: 'Email confirmation is pending. Keep your registration ID.',
  'not-requested': 'Keep your registration ID for your records.',
};

function RegistrationSection({ fields, tickets, registration, formToken, slug, onRefresh }) {
  const state = useRegistrationState(registration);
  const [ticketId, setTicketId] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const requestKey = useRef(null);
  const inFlight = useRef(false);
  const selected = tickets.find((ticket) => ticket.id === ticketId && ticket.remaining > 0);
  const status = {
    open: `${formatNumber(registration.remaining)} free seats remaining`,
    closed: 'Registration is closed.',
    upcoming: registration.opensAt ? `Registration opens ${formatDateTime(registration.opensAt)} (your local time).` : 'Registration opens soon.',
    'sold-out': 'This event is sold out.',
  };

  async function save(payload) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await api.post(`/public/events/${encodeURIComponent(slug)}/registrations`, payload);
      setReceipt(result);
    } catch (error) {
      const failure = getError(error);
      const status = error.response?.status;
      setFeedback({
        ...failure,
        refresh: status === 409 || status === 404,
        retryPayload: !status || status >= 500 ? payload : null,
      });
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  function submitRegistration(event) {
    event.preventDefault();
    if (state !== 'open' || inFlight.current || feedback?.retryPayload) return;
    if (!selected) {
      setFeedback({ message: 'Choose a ticket category with remaining seats.' });
      return;
    }
    const form = new FormData(event.currentTarget);
    const responses = Object.fromEntries(fields.map(({ fieldId, type }) => [
      fieldId,
      type === 'checkbox' ? form.getAll(fieldId) : form.get(fieldId) ?? '',
    ]));
    const { errors } = validateRegistrationAnswers(fields, responses);
    if (Object.keys(errors).length) {
      setFeedback({ message: 'Check your registration answers.', fields: errors });
      return;
    }
    requestKey.current ??= globalThis.crypto.randomUUID();
    const payload = { ticketId, formToken, requestKey: requestKey.current, responses };
    if (new TextEncoder().encode(JSON.stringify(payload)).length > registrationFormLimits.bytes) {
      setFeedback({ message: 'Your answers are too large. Shorten your responses and try again.' });
      return;
    }
    void save(payload);
  }

  return (
    <section id="registration" className="lp-section lp-registration" aria-labelledby="registration-heading">
      <div className="lp-registration-header">
        <h2 id="registration-heading">Registration</h2>
        <Badge tone={state === 'open' ? 'green' : state === 'sold-out' ? 'amber' : 'neutral'} role="status">
          {status[state]}
        </Badge>
      </div>

      {receipt ? (
        <Notice tone="success">
          <div className="grid gap-2">
            <strong className="text-base">Registration confirmed</strong>
            <p>{receipt.eventName} · {receipt.ticketName}</p>
            <p>Registration ID <strong className="ef-mono">{receipt.registrationId}</strong></p>
            <p>{confirmationMessages[receipt.confirmationStatus]}</p>
            {receipt.ticketPath && (
              <div className="pt-1">
                <a className="button button-primary button-sm" href={receipt.ticketPath}>
                  <Ticket size={15} /> Open your event ticket
                </a>
              </div>
            )}
          </div>
        </Notice>
      ) : (
        <>
          {tickets.length > 0 && (
            <ul className="lp-ticket-grid" aria-label="Free ticket categories">
              {tickets.map((ticket) => {
                const isSelected = ticketId === ticket.id;
                const soldOut = !ticket.remaining;
                return (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      disabled={soldOut || state !== 'open'}
                      onClick={() => setTicketId(ticket.id)}
                      className={`lp-ticket-option w-full ${isSelected ? 'is-selected' : ''} ${soldOut ? 'is-sold-out' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <h3>{ticket.name}</h3>
                        {isSelected && <CheckCircle2 size={16} className="text-indigo-600 shrink-0" aria-hidden="true" />}
                      </div>
                      {ticket.description && <p className="lp-copy text-sm">{ticket.description}</p>}
                      <p className="lp-ticket-remaining">
                        {ticket.remaining ? `${formatNumber(ticket.remaining)} seats remaining` : 'Sold out'}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {fields.length > 0 && (
            <form
              className="lp-registration-form form-stack"
              onSubmit={submitRegistration}
              onChange={() => { if (feedback && !feedback.retryPayload) setFeedback(null); }}
            >
              <fieldset className="form-stack" disabled={state !== 'open' || busy || Boolean(feedback?.retryPayload)}>
                <Field
                  label="Ticket category"
                  as="select"
                  required
                  value={ticketId}
                  onChange={(event) => setTicketId(event.target.value)}
                >
                  <option value="">Choose a free ticket</option>
                  {tickets.map((ticket) => (
                    <option key={ticket.id} value={ticket.id} disabled={!ticket.remaining}>
                      {ticket.name}{ticket.remaining ? '' : ' (sold out)'}
                    </option>
                  ))}
                </Field>
                <DemoFill onFill={form => {
                  const email = 'visitor-' + crypto.randomUUID() + '@example.com';
                  for (const field of fields) {
                    const input = form.elements.namedItem(field.fieldId);
                    if (!input) continue;
                    if (field.type === 'radio' || field.type === 'checkbox') {
                      const options = Array.from(form.elements).filter(element => element.name === field.fieldId);
                      options.forEach((option, index) => { option.checked = index === 0; });
                    } else {
                      input.value = ({ email, phone: '+12025550143', number: '2', date: new Date().toISOString().slice(0, 10),
                        dropdown: field.options?.[0], 'short-text': 'Avery Patel', 'long-text': 'Learn from the developer community.' })[field.type] ?? '';
                    }
                  }
                  setTicketId(tickets.find(ticket => ticket.remaining > 0)?.id ?? '');
                  setFeedback(null);
                }} />
                <RegistrationFields fields={fields} />
              </fieldset>
              {state === 'open' && !feedback?.retryPayload && (
                <div>
                  <Button type="submit" loading={busy}>
                    <Ticket size={16} /> Register for event
                  </Button>
                </div>
              )}
              {feedback && (
                <Notice error>
                  {feedback.message}
                  {fields.filter(({ fieldId }) => feedback.fields?.[fieldId]).map(({ fieldId, label }) => (
                    <p key={fieldId}>{label}. {feedback.fields[fieldId]}</p>
                  ))}
                </Notice>
              )}
              {feedback?.retryPayload && (
                <div>
                  <Button variant="secondary" disabled={busy} onClick={() => save(feedback.retryPayload)}>
                    Retry same registration
                  </Button>
                </div>
              )}
              {feedback?.refresh && (
                <div>
                  <Button variant="secondary" onClick={onRefresh}>Reload event details</Button>
                </div>
              )}
            </form>
          )}
        </>
      )}
    </section>
  );
}

function LoadPublicEvent({ slug }) {
  const { data, error, loading, retry } = useApiResource(`/public/events/${encodeURIComponent(slug)}`);
  if (loading) return <main id="main"><Loading label="Loading event." /></main>;
  if (error) {
    return (
      <main id="main" className="public-event-shell form-stack">
        <Brand />
        <h1 className="text-2xl font-extrabold mt-4">Event unavailable</h1>
        <Notice error>{error}</Notice>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={retry}>Try again</Button>
          <Button to="/" variant="ghost">EventFlow home</Button>
        </div>
      </main>
    );
  }
  return (
    <main id="main" className="public-event-shell">
      <div className="public-event-topbar">
        <Brand />
        <Badge tone={data.registration.state === 'open' ? 'green' : 'neutral'}>
          {data.registration.state === 'open' ? 'Registration Open' : data.registration.state}
        </Badge>
      </div>
      <LandingPage
        event={data.event}
        configuration={data.configuration}
        registrationLink={{ href: '#registration', label: 'View registration' }}
      >
        <RegistrationSection
          fields={data.fields}
          tickets={data.tickets}
          registration={data.registration}
          formToken={data.formToken}
          slug={slug}
          onRefresh={retry}
        />
      </LandingPage>
    </main>
  );
}

export function PublicEvent() {
  const { slug } = useParams();
  return <LoadPublicEvent key={slug} slug={slug} />;
}
