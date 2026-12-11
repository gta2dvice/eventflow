import { DemoActions } from '../components/DemoActions.jsx';
import { useState } from 'react';
import { ArrowLeft, Download, Search, UsersRound } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { EventLinks } from '../components/EventControls.jsx';
import { ParticipantDetails, ParticipantStatuses } from '../components/ParticipantDetails.jsx';
import { Button, Card, EmptyState, Field, Loading, Notice, PageHeader } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';
import './eventParticipants.css';

const filterKeys = ['q', 'ticket', 'from', 'to', 'sort'];
const columns = ['Registration ID', 'Participant', 'Contact', 'Ticket category', 'Registered at', 'Status', 'Email', 'Actions'];

function ParticipantTable({ rows, onDetails }) {
  return (
    <div className="participant-table-wrap" role="region" aria-label="Participant results" tabIndex={0}>
      <table className="participant-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className={column === 'Actions' ? 'text-right' : undefined}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.registrationId}>
              <th scope="row" className="participant-table-id">{row.registrationId}</th>
              <td className="font-medium">{row.name || '—'}</td>
              <td>
                <div className="participant-table-contact">
                  <span>{row.email || '—'}</span>
                  {row.phone && <small>{row.phone}</small>}
                </div>
              </td>
              <td>{row.ticket || 'Unavailable'}</td>
              <td className="participant-table-date">{formatDateTime(row.registeredAt)}</td>
              <td><ParticipantStatuses status={row.status} /></td>
              <td><ParticipantStatuses confirmationStatus={row.confirmationStatus} emailOnly /></td>
              <td className="participant-table-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onDetails(row.registrationId)}
                  aria-label={`View details for ${row.registrationId}`}
                >
                  View details
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Filters({ active, onApply, tickets, loading }) {
  const [values, setValues] = useState(
    Object.fromEntries(filterKeys.map((key) => [key, active.get(key) ?? (key === 'sort' ? 'newest' : '')])),
  );
  const change = (key) => (event) => setValues((previous) => ({ ...previous, [key]: event.target.value }));

  return (
    <Card className="settings-card form-stack">
      <form className="form-stack" onSubmit={(event) => { event.preventDefault(); onApply(values); }}>
        <div className="participant-filters">
          <Field
            label="Search participants"
            type="search"
            placeholder="Name, email, phone, or registration ID"
            value={values.q}
            onChange={change('q')}
            maxLength={120}
          />
          <Field label="Ticket category" as="select" value={values.ticket} onChange={change('ticket')} disabled={loading}>
            <option value="">All categories</option>
            {values.ticket && !tickets.some(({ id }) => id === values.ticket) && (
              <option value={values.ticket}>Selected category</option>
            )}
            {tickets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </Field>
          <Field label="From date (UTC)" type="date" value={values.from} onChange={change('from')} max={values.to || undefined} />
          <Field label="To date (UTC)" type="date" value={values.to} onChange={change('to')} min={values.from || undefined} />
          <Field label="Registration date order" as="select" value={values.sort} onChange={change('sort')}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary" size="sm"><Search size={15} /> Apply filters</Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setValues({ q: '', ticket: '', from: '', to: '', sort: 'newest' });
              onApply({});
            }}
          >
            Clear filters
          </Button>
        </div>
      </form>
    </Card>
  );
}

function EventParticipants({ eventId }) {
  const [params, setParams] = useSearchParams();
  const applied = new URLSearchParams(filterKeys.filter((key) => params.has(key)).map((key) => [key, params.get(key)]));
  const page = Math.min(100000, Math.max(1, Number.parseInt(params.get('page'), 10) || 1));
  const endpoint = `/events/${eventId}/participants`;
  const pageParams = new URLSearchParams(applied);
  pageParams.set('page', page);
  const { data, error, loading, retry } = useApiResource(`${endpoint}?${pageParams}`);
  const [selected, setSelected] = useState(null);
  const [exportMode, setExportMode] = useState('filtered');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  function applyFilters(values) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value.trim() && !(key === 'sort' && value === 'newest')) next.set(key, value.trim());
    }
    setParams(next);
  }

  function goToPage(nextPage) {
    const next = new URLSearchParams(applied);
    if (nextPage > 1) next.set('page', nextPage);
    setParams(next);
  }

  async function exportCsv() {
    setExporting(true);
    setExportError('');
    try {
      const query = exportMode === 'filtered' && applied.size ? `?${applied}` : '';
      const blob = await api.get(`${endpoint}/export.csv${query}`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${data.event.slug}-participants.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      let message = getError(failure).message;
      if (failure.response?.data instanceof Blob) {
        try {
          message = JSON.parse(await failure.response.data.text()).message || message;
        } catch {
          /* Keep the request error fallback. */
        }
      }
      setExportError(message);
    } finally {
      setExporting(false);
    }
  }

  const pages = Math.max(1, Math.min(100000, Math.ceil((data?.total ?? 0) / (data?.limit ?? 25))));

  return (
    <>
      <PageHeader
        backTo="/participants"
        backLabel={<><ArrowLeft size={15} /> Choose event</>}
        title="Participants"
        subtitle={data?.event.name}
      />

      <DemoActions page="participants" eventId={eventId} refresh={retry} />
      <EventLinks id={eventId} current="participants" />

      <div className="form-stack">
        <Filters key={applied.toString()} active={applied} onApply={applyFilters} tickets={data?.tickets ?? []} loading={loading} />
        {loading && <Loading label="Loading participants." />}
        {error && (
          <div className="dashboard-error">
            <Notice error>{error}</Notice>
            <Button variant="secondary" onClick={retry}>Try again</Button>
          </div>
        )}
        {data && (
          <Card className="settings-card form-stack">
            <div className="participant-actions">
              <p className="font-bold text-base ef-tabular" role="status">
                {formatNumber(data.total)} matching {data.total === 1 ? 'participant' : 'participants'}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Export scope" as="select" value={exportMode} onChange={(event) => setExportMode(event.target.value)}>
                  <option value="filtered">Current filtered results</option>
                  <option value="all">All participants</option>
                </Field>
                <Button variant="secondary" onClick={exportCsv} loading={exporting}>
                  <Download size={16} /> Export CSV
                </Button>
              </div>
            </div>
            {exportError && <Notice error>{exportError}</Notice>}
            {data.participants.length ? (
              <ParticipantTable rows={data.participants} onDetails={setSelected} />
            ) : (
              <EmptyState title={data.total ? 'No participants on this page' : 'No matching participants'} icon={UsersRound} />
            )}
            {(pages > 1 || page > 1) && (
              <nav className="event-pagination" aria-label="Participant pages">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goToPage(page > pages ? pages : page - 1)}>
                  Previous
                </Button>
                <small className="muted ef-tabular">Page {page} of {pages}</small>
                <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => goToPage(page + 1)}>
                  Next
                </Button>
              </nav>
            )}
          </Card>
        )}
      </div>

      {selected && <ParticipantDetails eventId={eventId} registrationId={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

export function Participants() {
  const { eventId } = useParams();
  return <EventParticipants key={eventId} eventId={eventId} />;
}
