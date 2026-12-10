import { ArrowLeft, BarChart3, CalendarClock, UsersRound } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { Button, Card, EmptyState, Loading, Notice } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime, formatNumber } from '../utils/format.js';
import './eventParticipants.css';

const shortDate = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
const showDate = (value) => shortDate.format(new Date(value));
const shortName = (name) => name.length > 14 ? `${name.slice(0, 13)}…` : name;

function TicketChart({ data }) {
  return <Card className="settings-card form-stack">
    <h2 className="font-semibold">Registrations by ticket</h2>
    {data.length ? <>
      <div className="event-chart" role="img" aria-label="Bar chart of registrations by ticket category">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tickFormatter={shortName} minTickGap={12} />
            <YAxis allowDecimals={false} width={44} /><Tooltip /><Bar dataKey="count" name="Registrations" fill="#4f46e5" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="record-list">{data.map(({ id, name, count }) => <li key={id}><span>{name}</span><strong>{formatNumber(count)}</strong></li>)}</ul>
    </> : <EmptyState title="No ticket categories yet" icon={BarChart3} />}
  </Card>;
}

function TrendChart({ data }) {
  return <Card className="settings-card form-stack">
    <div><h2 className="font-semibold">Registration trend</h2><p className="field-hint">Last 30 days · UTC</p></div>
    {data.some(({ count }) => count > 0) ? <>
      <div className="event-chart" role="img" aria-label="Line chart of registrations by day over the last 30 days">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={showDate} minTickGap={26} />
            <YAxis allowDecimals={false} width={44} /><Tooltip labelFormatter={showDate} />
            <Line type="linear" dataKey="count" name="Registrations" stroke="#4f46e5" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details><summary className="text-action cursor-pointer">View daily counts</summary><ul className="record-list">
        {data.map(({ date, count }) => <li key={date}><span>{showDate(date)}</span><strong>{formatNumber(count)}</strong></li>)}
      </ul></details>
    </> : <EmptyState title="No registrations in the last 30 days" icon={CalendarClock} />}
  </Card>;
}

function Overview({ eventId }) {
  const { data, error, loading, retry } = useApiResource(`/events/${eventId}/analytics`);
  return <>
    <Button to="/events" variant="ghost" className="mb-3"><ArrowLeft size={16} /> My Events</Button>
    <div className="page-heading"><div><h1>Event overview</h1>{data && <p>{data.event.name}</p>}</div>{data && <EventStatuses {...data} />}</div>
    <EventLinks id={eventId} current="" />
    {loading && <Loading label="Loading event analytics." />}
    {error && <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button></div>}
    {data && <div className="form-stack">
      <div className="event-metrics">
        {[
          ['Total registrations', formatNumber(data.totals.registrations)],
          ['Maximum capacity', data.totals.capacity == null ? 'Unset' : formatNumber(data.totals.capacity)],
          ['Remaining seats', formatNumber(data.totals.remaining), 'Available across active tickets'],
          ['Capacity utilization', data.totals.utilization == null ? '—' : `${formatNumber(data.totals.utilization)}%`],
        ].map(([label, value, note]) => <Card className="metric" key={label}>
          <div className="metric-head"><h2>{label}</h2></div><strong>{value}</strong>{note && <p>{note}</p>}
        </Card>)}
      </div>
      <div className="dashboard-grid"><TicketChart data={data.byTicket} /><TrendChart data={data.trend} /></div>
      <Card className="settings-card form-stack">
        <div className="participant-actions"><h2 className="font-semibold">Recent registrations</h2>
          <Button variant="secondary" to={`/events/${eventId}/participants`}>View participants</Button></div>
        {data.recent.length ? <ul className="record-list">
          {data.recent.map((row) => <li key={row.registrationId}><div className="record-text">
            <strong>{row.name || row.email || row.registrationId}</strong><small>{row.ticket || 'Unavailable category'} · {row.registrationId}</small>
          </div><span className="record-date">{formatDateTime(row.registeredAt)}</span></li>)}
        </ul> : <EmptyState title="No registrations yet" icon={UsersRound} />}
      </Card>
    </div>}
  </>;
}

export default function EventOverview() {
  const { eventId } = useParams();
  return <Overview key={eventId} eventId={eventId} />;
}
