import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, Globe, LayoutTemplate, ListChecks, MapPin, Pencil, Plus, Search, Ticket, UsersRound, Video } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, Field, Notice } from '../components/ui.jsx';
import { EventStatuses } from '../components/EventControls.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

function EventCard({ event, participantsOnly }) {
  const Location = event.mode === 'online' ? Video : MapPin;
  return (
    <Card className="event-card">
      {event.bannerUrl && <img className="event-card-banner" src={event.bannerUrl} alt="" />}
      <div className="event-card-body">
        <div className="event-card-summary">
          {event.logoUrl && <img className="event-card-logo" src={event.logoUrl} alt="" />}
          <div className="min-w-0"><h2>{event.name}</h2><p>{event.category}</p></div>
        </div>
        <EventStatuses {...event} />
        <div className="event-card-meta"><CalendarDays size={17} /><span>{formatDateTime(event.startsAt)}</span></div>
        <div className="event-card-meta"><Location size={17} /><span>{event.mode === 'online' ? 'Online' : event.venue || 'In person'}</span></div>
        <div className="event-card-actions">
          <small>{formatNumber(event.registrationCount ?? 0)} registrations</small>
          <div className="flex flex-wrap justify-end gap-1">
            {!participantsOnly && <>
            <Button variant="ghost" to={`/events/${event.id}`} aria-label={`Overview for ${event.name}`}><BarChart3 size={15} /> Overview</Button>
            <Button variant="ghost" to={`/events/${event.id}/landing-page`} aria-label={`Landing page for ${event.name}`}><LayoutTemplate size={15} /> Landing page</Button>
            <Button variant="ghost" to={`/events/${event.id}/registration-form`} aria-label={`Registration form for ${event.name}`}><ListChecks size={15} /> Registration form</Button>
            <Button variant="ghost" to={`/events/${event.id}/tickets`} aria-label={`Tickets for ${event.name}`}><Ticket size={15} /> Tickets</Button>
            <Button variant="ghost" to={`/events/${event.id}/publishing`} aria-label={`Publishing for ${event.name}`}><Globe size={15} /> Publishing</Button>
            <Button variant="secondary" to={`/events/${event.id}/edit`} aria-label={`Manage ${event.name}`}><Pencil size={15} /> Manage</Button>
            </>}
            <Button variant={participantsOnly ? 'secondary' : 'ghost'} to={`/events/${event.id}/participants`} aria-label={`Participants for ${event.name}`}><UsersRound size={15} /> Participants</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

const validStatuses = ['draft', 'published', 'unpublished', 'cancelled'];

export function Events({ participantsOnly = false }) {
  const [params, setParams] = useSearchParams();
  const activeQuery = params.get('q') || '';
  const activeStatus = params.get('status') || '';
  const page = Number(params.get('page')) || 1;
  const [query, setQuery] = useState(activeQuery);
  useEffect(() => { setQuery(activeQuery); }, [activeQuery]);
  const apiParams = new URLSearchParams({ page: String(page) });
  if (activeQuery) apiParams.set('q', activeQuery);
  if (validStatuses.includes(activeStatus)) apiParams.set('status', activeStatus);
  const { data, loading, error, retry } = useApiResource('/events?' + apiParams);

  function updateFilters(search, status, nextPage = 1) {
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (status) next.set('status', status);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next);
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <div className="page-heading">
        <div><h1>{participantsOnly ? 'Participants' : 'My Events'}</h1>
          <p>{participantsOnly ? 'Choose an event to view its participants and export registrations.' : "Create and manage your organization's events."}</p></div>
        {!participantsOnly && <Button to="/events/new"><Plus size={18} /> Create event</Button>}
      </div>
      <Card className="event-filters">
        <form onSubmit={(event) => { event.preventDefault(); updateFilters(query, activeStatus); }}>
          <Field label="Search events" type="search" value={query} maxLength={100}
            placeholder="Event name or category" onChange={(event) => setQuery(event.target.value)} />
          <Field label="Status" as="select" value={activeStatus} onChange={(event) => updateFilters(query, event.target.value)}>
            <option value="">All statuses</option><option value="draft">Draft</option>
            <option value="published">Published</option><option value="unpublished">Unpublished</option><option value="cancelled">Cancelled</option>
          </Field>
          <Button type="submit" variant="secondary"><Search size={17} /> Search</Button>
          {(activeQuery || activeStatus) && <Button variant="ghost" onClick={() => { setQuery(''); updateFilters('', ''); }}>Clear filters</Button>}
        </form>
      </Card>
      {loading && <div className="event-grid" role="status" aria-label="Loading events">
        {[0, 1, 2].map((key) => <Card key={key} className="skeleton panel-skeleton" aria-hidden="true" />)}
      </div>}
      {error && <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button></div>}
      {data?.events.length > 0 && <div className="event-grid">{data.events.map((event) => <EventCard key={event.id} event={event} participantsOnly={participantsOnly} />)}</div>}
      {data && !data.events.length && <Card>
        <EmptyState title={activeQuery || activeStatus ? 'No matching events' : 'No events here yet'}>
          {activeQuery || activeStatus ? 'Try another search or status.' : 'Create a draft to start planning your first event.'}
        </EmptyState>
      </Card>}
      {data && (pages > 1 || page > 1) && (
        <nav className="event-pagination" aria-label="Event pages">
          <Button variant="secondary" disabled={page <= 1} onClick={() => updateFilters(activeQuery, activeStatus, page - 1)}><ChevronLeft size={16} /> Previous</Button>
          <small>Page {page} of {pages}</small>
          <Button variant="secondary" disabled={page >= pages} onClick={() => updateFilters(activeQuery, activeStatus, page + 1)}>Next <ChevronRight size={16} /></Button>
        </nav>
      )}
    </>
  );
}
