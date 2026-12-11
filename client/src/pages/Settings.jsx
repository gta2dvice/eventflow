import { useState } from 'react';
import { Building2, Save } from 'lucide-react';
import { Avatar, Badge, Button, Card, Field, Notice, PageHeader } from '../components/ui.jsx';
import { LogoField } from '../components/LogoField.jsx';
import { DescriptionField, ProfileFields } from '../components/ProfileFields.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { getError, profileData } from '../services/api.js';
import { formatDate } from '../utils/format.js';

function readProfile({ name, phone, description }) {
  return { name, phone, description };
}

export function Settings() {
  const { organization, updateProfile } = useAuth();
  const toast = useToast();
  const capability = useApiResource('/capabilities');
  const [values, setValues] = useState(() => readProfile(organization));
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const changed = Boolean(logo || removeLogo || Object.keys(values).some((key) => values[key] !== organization[key]));

  function change({ target }) {
    setValues((previous) => ({ ...previous, [target.name]: target.value }));
    setErrors((previous) => ({ ...previous, [target.name]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setErrors({});
    try {
      const data = removeLogo ? { ...values, removeLogo: true } : values;
      const saved = await updateProfile(profileData(data, logo));
      setValues(readProfile(saved));
      setLogo(null);
      setRemoveLogo(false);
      toast('Organization profile updated.');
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
      <PageHeader
        title="Settings"
        subtitle="Manage your organization’s profile, contact identity, and workspace branding."
      />
      <div className="settings-grid">
        <Card className="settings-card">
          <div className="section-heading">
            <div>
              <h2>Organization profile</h2>
              <p>These details appear on organizer records and certificate issuances.</p>
            </div>
          </div>
          <form className="form-stack" onSubmit={submit}>
            {message && <Notice error>{message}</Notice>}
            <div className="form-grid">
              <ProfileFields values={values} errors={errors} onChange={change} />
            </div>
            <Field
              label="Sign-in email"
              type="email"
              value={organization.email}
              readOnly
              hint="Your sign-in email is fixed to this organization account."
            />
            <DescriptionField values={values} errors={errors} onChange={change} />
            <LogoField
              logo={logo}
              currentUrl={removeLogo ? null : organization.logoUrl}
              onChange={(file) => { setLogo(file); setRemoveLogo(false); }}
              disabled={busy || capability.loading}
              unavailable={capability.data?.logoUpload === false}
              error={errors.logo}
            />
            {organization.logoUrl && !logo && (
              <button
                type="button"
                className="text-action w-fit text-sm"
                disabled={busy}
                onClick={() => setRemoveLogo((value) => !value)}
              >
                {removeLogo ? 'Keep current logo' : 'Remove current logo'}
              </button>
            )}
            <div className="form-actions">
              <Button type="submit" loading={busy} disabled={!changed}>
                <Save size={16} /> Save changes
              </Button>
            </div>
          </form>
        </Card>
        <Card className="settings-overview">
          <span className="feature-icon"><Building2 size={19} aria-hidden="true" /></span>
          <h2>Workspace details</h2>
          <div className="settings-identity">
            <Avatar organization={organization} size="avatar-large" />
            <div>
              <strong>{organization.name}</strong>
              <p className="text-xs muted">{organization.email}</p>
            </div>
          </div>
          <dl>
            <dt>Member since</dt>
            <dd>{formatDate(organization.createdAt)}</dd>
            <dt>Account status</dt>
            <dd><Badge tone="green">{organization.status}</Badge></dd>
          </dl>
        </Card>
      </div>
    </>
  );
}
