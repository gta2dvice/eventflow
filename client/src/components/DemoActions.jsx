import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import { Button, Notice } from './ui.jsx';

export function DemoActions(props) {
  const { organization } = useAuth();
  if (!import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_MODE !== 'true' ||
      !['localhost','127.0.0.1'].includes(location.hostname) || organization?.email !== 'recording@eventflow.example') return null;
  return <Controls {...props} />;
}
function Controls({ page, eventId, refresh }) {
  const capability = useApiResource('/capabilities');
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const navigate = useNavigate();
  if (!capability.data?.demoMode) return null;
  async function run(action) {
    if (action === 'reset' && !window.confirm('Reset generated demo events and participants?')) return;
    setBusy(true);
    setError('');
    try {
      const path = eventId ? '/demo/events/' + eventId + '/' + action : '/demo/' + action;
      const result = await api.post(path, { count, confirm: action === 'reset' });
      if (result.path) navigate(result.path);
      else { toast(result.message); refresh?.(); }
    } catch (failure) { setError(getError(failure).message); }
    finally { setBusy(false); }
  }
  const button = (action, label) => <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => run(action)}>{label}</Button>;
  return <div className="flex flex-wrap items-center gap-2">
    {page === 'dashboard' && <>{button('seed','Seed Demo Workspace')}{button('reset','Reset Demo Workspace')}</>}
    {page === 'participants' && <><select aria-label="Demo participant count" value={count} onChange={e => setCount(Number(e.target.value))}>
      {[10,20,50].map(n => <option key={n}>{n}</option>)}</select>{button('participants','Generate Demo Participants')}</>}
    {page === 'attendance' && <>{button('ticket','Prepare Demo Ticket')}{button('certificates','Prepare Certificate Demo')}</>}
    {error && <Notice error>{error}</Notice>}
  </div>;
}
