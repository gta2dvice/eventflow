import { DemoFill, demoOrganization } from '../components/DemoFill.jsx';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Field, Notice } from '../components/ui.jsx';
import { LogoField } from '../components/LogoField.jsx';
import { DescriptionField, ProfileFields } from '../components/ProfileFields.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { getError, profileData } from '../services/api.js';
import { validatePassword } from '../utils/format.js';

export function SignUp() {
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '', description: '' });
  const [logo, setLogo] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { signUp } = useAuth();
  const capability = useApiResource('/capabilities');
  const navigate = useNavigate();
  const toast = useToast();

  function change({ target }) {
    setValues((previous) => ({ ...previous, [target.name]: target.value }));
    setErrors((previous) => ({ ...previous, [target.name]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    const passwordError = validatePassword(values.password);
    if (passwordError) {
      setErrors({ password: passwordError });
      event.currentTarget.elements.password.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await signUp(profileData(values, logo));
      toast('Your workspace is ready.');
      navigate('/dashboard', { replace: true });
    } catch (failure) {
      const error = getError(failure);
      setErrors(error.fields);
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="auth-title">
        <h1>Create a workspace</h1>
        <p>Set up your organization’s dedicated event studio.</p>
      </div>
      <form className="form-stack" onSubmit={submit}>
        <DemoFill enabled={capability.data?.demoMode} onFill={() => { setValues(v => ({ ...v, ...demoOrganization() })); setErrors({}); }} />
        {message && <Notice error>{message}</Notice>}
        <div className="form-grid">
          <ProfileFields values={values} errors={errors} onChange={change} />
        </div>
        <Field
          label="Organization email"
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          value={values.email}
          onChange={change}
          error={errors.email}
          placeholder="team@example.com"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={values.password}
          onChange={change}
          error={errors.password}
          hint="Use at least 12 characters."
        />
        <DescriptionField values={values} errors={errors} onChange={change} />
        <LogoField
          logo={logo}
          onChange={setLogo}
          disabled={busy || capability.loading}
          unavailable={capability.data?.logoUpload === false}
          error={errors.logo}
        />
        <Button type="submit" loading={busy} className="w-full">
          Create workspace <ArrowRight size={16} />
        </Button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login" className="text-action">Sign in</Link>
      </p>
    </>
  );
}
