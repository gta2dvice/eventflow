import { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { LandingPage } from '../components/landing/LandingPage.jsx';
import { RegistrationFields } from '../components/RegistrationFields.jsx';
import { Brand, Button, Field, Loading, Notice } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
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

function RegistrationSection({ fields, tickets, registration }) {
  const state = useRegistrationState(registration);
  const [ticketId, setTicketId] = useState('');
  const [feedback, setFeedback] = useState(null);
  const selected = tickets.find((ticket) => ticket.id === ticketId && ticket.remaining > 0);
  const status = {
    open: `${formatNumber(registration.remaining)} free seats remaining`,
    closed: 'Registration is closed.',
    upcoming: registration.opensAt ? `Registration opens ${formatDateTime(registration.opensAt)} (your local time).` : 'Registration opens soon.',
    'sold-out': 'This event is sold out.',
  };

  function checkAnswers(event) {
    event.preventDefault();
    if (state !== 'open') return;
    if (!selected) {
      setFeedback({ error: true, message: 'Choose a ticket category with remaining seats.' });
      return;
    }
    const answers = new FormData(event.currentTarget);
    for (const field of fields) {
      const values = answers.getAll(field.fieldId).map((value) => value.trim()).filter(Boolean);
      if (field.required && !values.length) {
        setFeedback({ error: true, message: `Answer the required question “${field.label}”.` });
        return;
      }
      if (field.type === 'phone' && values[0]) {
        const digits = values[0].replace(/\D/g, '').length;
        if (!/^\+?[\d(). -]+$/.test(values[0]) || digits < 7 || digits > 15) {
          setFeedback({ error: true, message: `Enter a valid phone number for “${field.label}”.` });
          return;
        }
      }
    }
    setFeedback({ message: 'Your answers passed validation. Online registration submissions are currently unavailable.' });
  }

  return <section id="registration" className="lp-section lp-registration" aria-labelledby="registration-heading">
    <h2 id="registration-heading">Registration</h2>
    <p className="lp-copy" role="status">{status[state]}</p>
    {tickets.length > 0 && <ul className="lp-items lp-items-sponsors list-none" aria-label="Free ticket categories">
      {tickets.map((ticket) => <li className="lp-item" key={ticket.id}><h3>{ticket.name}</h3>
        {ticket.description && <p className="lp-copy">{ticket.description}</p>}
        <p className="lp-copy">{ticket.remaining ? `${formatNumber(ticket.remaining)} seats remaining` : 'Sold out'}</p>
      </li>)}
    </ul>}
    {fields.length > 0 && <form className="lp-registration-form form-stack" onSubmit={checkAnswers} onChange={() => { if (feedback) setFeedback(null); }}>
      <fieldset className="form-stack" disabled={state !== 'open'}>
        <Field label="Ticket category" as="select" required value={ticketId} onChange={(event) => setTicketId(event.target.value)}>
          <option value="">Choose a free ticket</option>
          {tickets.map((ticket) => <option key={ticket.id} value={ticket.id} disabled={!ticket.remaining}>{ticket.name}{ticket.remaining ? '' : ' (sold out)'}</option>)}
        </Field>
        <RegistrationFields fields={fields} />
      </fieldset>
      {state === 'open' && <><p className="field-hint">You can check your answers here. Online submissions are currently unavailable.</p>
        <div><Button type="submit"><Ticket size={17} /> Check answers</Button></div>
        {feedback && <Notice error={feedback.error}>{feedback.message}</Notice>}
      </>}
    </form>}
  </section>;
}

function LoadPublicEvent({ slug }) {
  const { data, error, loading, retry } = useApiResource(`/public/events/${encodeURIComponent(slug)}`);
  if (loading) return <main id="main"><Loading label="Loading event." /></main>;
  if (error) return <main id="main" className="public-event-shell form-stack">
    <Brand /><h1>Event unavailable</h1><Notice error>{error}</Notice><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={retry}>Try again</Button><Button to="/" variant="ghost">EventFlow home</Button></div>
  </main>;
  return <main id="main" className="public-event-shell">
    <div className="mb-4"><Brand /></div>
    <LandingPage event={data.event} configuration={data.configuration} registrationLink={{ href: '#registration', label: 'View registration' }}>
      <RegistrationSection fields={data.fields} tickets={data.tickets} registration={data.registration} />
    </LandingPage>
  </main>;
}

export function PublicEvent() {
  const { slug } = useParams();
  return <LoadPublicEvent key={slug} slug={slug} />;
}
