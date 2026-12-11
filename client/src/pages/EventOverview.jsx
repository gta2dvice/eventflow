import { ArrowLeft, BarChart3, CalendarClock, Gauge, Ticket, UsersRound } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { Button, Card, EmptyState, Loading, Notice, PageHeader, StatCard } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime, formatNumber } from '../utils/format.js';
import './eventParticipants.css';

const shortDate = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
const showDate = (value) => shortDate.format(new Date(value));
const shortName = (name) => (name.length > 14 ? `${name.slice(0, 13)}…` : name);

function TicketChart({ data }) {
  return (
    <Card className="settings-card form-stack">
      <div className="section-heading mb-0">
        <div>
          <h2>Registrations by ticket</h2>
          <p>Distribution across ticket tiers</p>
        </div>
      </div>
      {data.length ? (
        <>
          <div className="event-chart" role="img" aria-label="Bar chart of registrations by ticket category">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tickFormatter={shortName} minTickGap={12} tick={{ fill: '#526075', fontSize: 12 }} />
                <YAxis allowDecimals={false} width={40} tick={{ fill: '#526075', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 13 }} />
                <Bar dataKey="count" name="Registrations" fill="#3b44d1" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="record-list">
            {data.map(({ id, name, count }) => (
              <li key={id} className="px-0">
                <span className="text-sm font-medium">{name}</span>
                <strong className="ef-tabular">{formatNumber(count)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="No ticket categories yet" icon={BarChart3} />
      )}
    </Card>
  );
}

function TrendChart({ data }) {
  return (
    <Card className="settings-card form-stack">
      <div className="section-heading mb-0">
        <div>
          <h2>Registration trend</h2>
          <p>Last 30 days · UTC</p>
        </div>
      </div>
      {data.some(({ count }) => count > 0) ? (
        <>
          <div className="event-chart" role="img" aria-label="Line chart of registrations by day over the last 30 days">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tickFormatter={showDate} minTickGap={26} tick={{ fill: '#526075', fontSize: 12 }} />
                <YAxis allowDecimals={false} width={40} tick={{ fill: '#526075', fontSize: 12 }} />
                <Tooltip labelFormatter={showDate} contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 13 }} />
                <Line type="monotone" dataKey="count" name="Registrations" stroke="#3b44d1" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details>
            <summary className="text-action cursor-pointer text-sm">View daily counts</summary>
            <ul className="record-list mt-2">
              {data.map(({ date, count }) => (
                <li key={date} className="px-0">
                  <span className="text-sm">{showDate(date)}</span>
                  <strong className="ef-tabular">{formatNumber(count)}</strong>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <EmptyState title="No registrations in the last 30 days" icon={CalendarClock} />
      )}
    </Card>
  );
}

function Overview({ eventId }) {
  const { data, error, loading, retry } = useApiResource(`/events/${eventId}/analytics`);
  return (
    <>
      <PageHeader
        backTo="/events"
        backLabel={<><ArrowLeft size={15} /> My Events</>}
        title="Event overview"
        subtitle={data?.event.name}
        badges={data && <EventStatuses {...data} />}
      />

      <EventLinks id={eventId} current="" />
      {loading && <Loading label="Loading event analytics." />}
      {error && (
        <div className="dashboard-error">
          <Notice error>{error}</Notice>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      )}

      {data && (
        <div className="form-stack">
          <div className="event-metrics">
            <StatCard
              label="Total registrations"
              value={formatNumber(data.totals.registrations)}
              icon={UsersRound}
              tone="indigo"
            />
            <StatCard
              label="Maximum capacity"
              value={data.totals.capacity == null ? 'Unset' : formatNumber(data.totals.capacity)}
              icon={Ticket}
              tone="blue"
            />
            <StatCard
              label="Remaining seats"
              value={formatNumber(data.totals.remaining)}
              note="Available across active tickets"
              icon={CalendarClock}
              tone="green"
            />
            <StatCard
              label="Capacity utilization"
              value={data.totals.utilization == null ? '—' : `${formatNumber(data.totals.utilization)}%`}
              icon={Gauge}
              tone="amber"
            />
          </div>

          <div className="dashboard-grid">
            <TicketChart data={data.byTicket} />
            <TrendChart data={data.trend} />
          </div>

          <Card className="settings-card form-stack">
            <div className="participant-actions">
              <div>
                <h2 className="font-bold text-base">Recent registrations</h2>
                <p className="field-hint">Most recent attendees registered for this event</p>
              </div>
              <Button variant="secondary" size="sm" to={`/events/${eventId}/participants`}>
                View participants
              </Button>
            </div>
            {data.recent.length ? (
              <ul className="record-list">
                {data.recent.map((row) => (
                  <li key={row.registrationId} className="px-0">
                    <div className="record-text">
                      <strong>{row.name || row.email || row.registrationId}</strong>
                      <small>
                        {row.ticket || 'Unavailable category'} · <span className="ef-mono">{row.registrationId}</span>
                      </small>
                    </div>
                    <span className="record-date">{formatDateTime(row.registeredAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No registrations yet" icon={UsersRound} />
            )}
          </Card>
        </div>
      )}
    </>
  );
}

export default function EventOverview() {
  const { eventId } = useParams();
  return <Overview key={eventId} eventId={eventId} />;
}
