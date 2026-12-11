import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { EventLinks } from '../components/EventControls.jsx';
import { AttendanceScanner } from '../components/AttendanceScanner.jsx';
import { api, getError } from '../services/api.js';

function localDate(value) {
  const date = new Date(value);
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}
function Settings({ settings, save, disabled }) {
  const [form,setForm] = useState(settings);
  const update = (name,value) => setForm(f => ({ ...f, [name]:value }));
  return <details><summary>Attendance and certificate settings</summary><form className="form-stack" onSubmit={e => { e.preventDefault(); save(form); }}>
    {[['attendanceEnabled','Enable check-in'],['certificatesEnabled','Enable certificates'],['publicCertificateNames','Show participant names on public verification']].map(([key,label]) =>
      <label key={key}><input type="checkbox" checked={form[key]} onChange={e => update(key,e.target.checked)} /> {label}</label>)}
    {[['checkInStartsAt','Check-in opens'],['checkInEndsAt','Check-in closes']].map(([key,label]) => <label key={key}>{label}
      <input required type="datetime-local" value={form[key] ? localDate(form[key]) : ''} onChange={e => update(key,e.target.value ? new Date(e.target.value).toISOString() : '')} /></label>)}
    <label>Certificate title <input required maxLength={120} value={form.certificateTitle} onChange={e => update('certificateTitle',e.target.value)} /></label>
    <button disabled={disabled}>Save settings</button></form></details>;
}

function Centre({ eventId }) {
  const path = '/events/' + eventId + '/attendance';
  const [data,setData] = useState(null), [error,setError] = useState(''), [notice,setNotice] = useState(null);
  const [entry,setEntry] = useState(''), [q,setQ] = useState(''), [category,setCategory] = useState(''), [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false), [ticket,setTicket] = useState('');
  const lock = useRef(false), refresh = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      try { const result = await api.get(path,{signal:controller.signal}); if (request === sequence && !controller.signal.aborted) { setData(result); setError(''); } }
      catch (e) { if (!controller.signal.aborted && request === sequence) setError(getError(e).message); }
    }
    refresh.current = load; load();
    const timer = setInterval(() => { if (!document.hidden) load(); },10000);
    return () => { clearInterval(timer); controller.abort(); };
  },[path]);
  async function act(task) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNotice(null);
    try { const result = await task(); setNotice(typeof result === 'string' ? {text:result,color:'green'} : result); await refresh.current(); }
    catch (e) { setNotice({text:getError(e).message,color:'darkred'}); }
    finally { lock.current = false; setBusy(false); }
  }
  function scan(credential) {
    act(async () => {
      const r = await api.post(path + '/check-in',{ credential:credential.trim() });
      setEntry('');
      return {text:(r.duplicate ? 'Already checked in' : 'Checked in') + ' · ' + (r.name || 'Participant') + ' · ' + new Date(r.checkedInAt).toLocaleString(),color:r.duplicate ? '#855000' : 'green'};
    });
  }
  function issue(registrationId) {
    act(async () => { const r = await api.post(path + '/certificates',registrationId ? { registrationId } : { all: true }); return 'Certificates issued: ' + r.issued; });
  }
  const attended = data?.people.filter(r => r.checkedInAt) || [];
  const eligible = data?.people.filter(r => r.eligible) || [];
  const arrivals = eligible.filter(r => r.checkedInAt).length;
  const rows = data?.people.filter(r => (!category || r.category === category) && (!status || status === (r.checkedInAt ? 'attended' : 'pending')) &&
    (r.registrationId + ' ' + (r.name || '')).toLowerCase().includes(q.toLowerCase()));
  const peak = data?.trend.reduce((best,row) => !best || row.count > best.count ? row : best,null);
  return <main className="form-stack"><h1>Attendance &amp; certificates</h1><EventLinks id={eventId} current="attendance" />
    {error && <p role="alert">{error}</p>}{!data && !error && <p>Loading attendance…</p>}
    {notice && <strong role="status" style={{color:notice.color}}>{notice.text}</strong>}
    {data && <><h2>{data.name}</h2>
      <Settings settings={data.settings} disabled={busy || data.cancelled} save={form => act(async () => { await api.patch(path+'/settings',form); return 'Settings saved.'; })} />
      <section className="settings-card form-stack"><h2>Check in</h2><form onSubmit={e => { e.preventDefault(); scan(entry); }}>
        <label>Registration ID <input required value={entry} onChange={e => setEntry(e.target.value)} /></label> <button disabled={busy}>Check in participant</button>
      </form><AttendanceScanner onRead={scan} /></section>
      <section className="settings-card form-stack"><h2>Live attendance</h2>
        <p>{data.people.length} registered · {eligible.length} eligible · {attended.length} checked in · {eligible.length-arrivals} pending · {eligible.length ? Math.round(arrivals*100/eligible.length) : 0}% attended</p>
        {data.categories.map(c => <p key={c.name}>{c.name}: {c.attended} of {c.total}</p>)}
        {peak && <><p>Peak hour: {peak.hour} ({peak.count} check-ins)</p><ResponsiveContainer width="100%" height={180}><BarChart data={data.trend}><XAxis dataKey="hour"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="#4338ca"/></BarChart></ResponsiveContainer></>}
        <h3>Recent check-ins</h3>{attended.slice(0,5).map(r => <p key={r.registrationId}>{r.name || r.registrationId} · {new Date(r.checkedInAt).toLocaleString()}</p>)}
        {!attended.length && <p>No check-ins yet.</p>}</section>
      <section className="settings-card form-stack"><h2>Attendance register</h2>
      <label>Search name or registration ID <input value={q} onChange={e => setQ(e.target.value)} /></label>
      <label>Ticket category <select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{data.categories.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
      <label>Attendance status <select value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option value="attended">Checked in</option><option value="pending">Pending</option></select></label>
      <a href={api.getUri({url:path+'/export.csv',params:{q,category,status}})}>Export filtered CSV</a>
      <a href={api.getUri({url:path+'/certificate-preview.pdf'})}>Preview certificate PDF</a>
      <button disabled={busy || !data.settings.certificatesEnabled} onClick={() => issue()}>Issue all eligible certificates</button>
      {ticket && <a href={ticket}>Open participant ticket</a>}
      {!rows.length && <p>No matching participants.</p>}
      <ul className="record-list">{rows.map(r => <li key={r.registrationId}><div className="form-stack"><strong>{r.name || 'Participant'}</strong>
        <span>{r.registrationId} · {r.category} · {r.checkedInAt ? 'Checked in' : 'Pending'}</span>
        <button disabled={busy} onClick={() => act(async () => { const result = await api.post(path+'/tickets/'+r.registrationId); setTicket(result.path); return 'Ticket link ready.'; })}>Get ticket link</button>
        {r.eligible && r.checkedInAt && !r.certificateId && <button disabled={busy} onClick={() => issue(r.registrationId)}>Issue certificate</button>}
        {r.certificateId && <a href={'/verify-certificate/'+r.certificateId}>Verify certificate</a>}
        {r.certificateId && !r.revoked && <button disabled={busy} onClick={() => { const reason = window.prompt('Reason for revocation'); if (reason) act(async () => { await api.post(path+'/certificates/'+r.certificateId+'/revoke',{ reason }); return 'Certificate revoked.'; }); }}>Revoke certificate</button>}
      </div></li>)}</ul></section></>}
  </main>;
}
export default function Attendance() {
  const { eventId } = useParams();
  return <Centre key={eventId} eventId={eventId} />;
}
