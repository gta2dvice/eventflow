import { DemoFill } from '../components/DemoFill.jsx';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Field, Notice } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getError } from '../services/api.js';

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await login(values);
      toast('You’re signed in.');
      const path = state?.from;
      navigate(path?.startsWith('/') && !path.startsWith('//') ? path : '/dashboard', { replace: true });
    } catch (failure) {
      setError(getError(failure).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="auth-title">
        <h1>Welcome back</h1>
        <p>Sign in to your organization’s EventFlow workspace.</p>
      </div>
      <form className="form-stack" onSubmit={submit}>
        {import.meta.env.DEV && __LOCAL_RECORDING_PASSWORD__ && <DemoFill label="Use Demo Account" onFill={form => {
          form.elements.email.value = 'recording@eventflow.example';
          form.elements.password.value = __LOCAL_RECORDING_PASSWORD__;
        }} />}
        {error && <Notice error>{error}</Notice>}
        <Field
          label="Organization email"
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
          placeholder="team@example.com"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Button type="submit" loading={busy} className="w-full">
          Sign in <ArrowRight size={16} />
        </Button>
      </form>
      <p className="auth-switch">
        New to EventFlow? <Link to="/signup" className="text-action">Create a workspace</Link>
      </p>
    </>
  );
}
