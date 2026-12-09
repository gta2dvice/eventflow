import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { landingFonts, landingLimits, landingThemes, newLandingSection, sectionTypes } from '../../../shared/landingPage.mjs';
import { LogoField } from '../components/LogoField.jsx';
import { EventLinks } from '../components/EventControls.jsx';
import { LandingPage } from '../components/landing/LandingPage.jsx';
import { SectionEditor } from '../components/landing/SectionEditor.jsx';
import { Button, Card, Field, Loading, Notice } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import './landingEditor.css';

const assets = [['banner', 'Hero banner', 'removeBanner'], ['logo', 'Event logo', 'removeLogo']];

function buildDraft(event, configuration) {
  const revision = configuration?.revision ?? 0;
  const theme = configuration?.theme ?? {};
  const sections = configuration?.sections ?? [];
  return {
    revision, template: 'classic',
    heading: configuration?.heading || event.name,
    description: revision ? configuration.description ?? '' : configuration?.description || event.description || '',
    highlights: configuration?.highlights || [],
    theme: {
      primaryColor: theme.primaryColor || '#4f46e5',
      font: Object.hasOwn(landingFonts, theme.font) ? theme.font : 'system',
      surface: Object.hasOwn(landingThemes, theme.surface) ? theme.surface : 'light',
      heroAlignment: theme.heroAlignment === 'center' ? 'center' : 'left',
    },
    sections: revision || sections.length ? sections : sectionTypes.map((type) => {
      const section = newLandingSection(type, 'starter-' + type);
      if (type === 'about') section.content.body = (event.description || '').slice(0, 2000);
      if (type === 'venue') section.content.address = (event.venue || '').slice(0, 450);
      return section;
    }),
  };
}

function useImagePreview(file) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : null;
    setPreview(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [file]);
  return preview;
}

function Editor({ initial }) {
  const [event, setEvent] = useState(initial.event);
  const [draft, setDraft] = useState(() => buildDraft(initial.event, initial.configuration));
  const [files, setFiles] = useState({});
  const [removed, setRemoved] = useState({});
  const [busy, setBusy] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [error, setError] = useState(null);
  const capability = useApiResource('/capabilities');
  const toast = useToast();
  const bannerPreview = useImagePreview(files.banner);
  const logoPreview = useImagePreview(files.logo);
  const cancelled = event.publishingStatus === 'cancelled';
  const previewEvent = {
    ...event,
    bannerUrl: bannerPreview || (removed.banner ? null : event.bannerUrl),
    logoUrl: logoPreview || (removed.logo ? null : event.logoUrl),
  };

  function change(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function changeTheme(key, value) {
    setDraft((current) => ({ ...current, theme: { ...current.theme, [key]: value } }));
  }

  async function submit(formEvent) {
    formEvent.preventDefault();
    setError(null);
    const configuration = { ...draft, highlights: draft.highlights.map((item) => item.trim()).filter(Boolean) };
    for (const [key, , removeKey] of assets) {
      if (removed[key]) configuration[removeKey] = true;
    }
    const payload = new FormData();
    const serialized = JSON.stringify(configuration);
    if (new TextEncoder().encode(serialized).length >= landingLimits.bytes) {
      setError({ message: 'This layout is too large. Shorten some sections and try again.', fields: {} });
      return;
    }
    payload.set('configuration', serialized);
    for (const [key] of assets) {
      if (files[key]) payload.set(key, files[key]);
    }

    setBusy(true);
    try {
      const result = await api.patch(`/events/${event.id}/landing-page`, payload);
      setEvent(result.event);
      setDraft(buildDraft(result.event, result.configuration));
      setFiles({});
      setRemoved({});
      toast('Landing page saved.');
    } catch (failure) {
      setError(getError(failure));
    } finally {
      setBusy(false);
    }
  }

  const layoutClass = previewOnly ? 'builder-layout builder-preview-only' : 'builder-layout';
  return (
    <>
      <Button to={`/events/${event.id}/edit`} variant="ghost" className="mb-3"><ArrowLeft size={16} /> Manage event</Button>
      <div className="page-heading">
        <div><h1>Landing page builder</h1><p>{event.name}</p></div>
        <Button variant="secondary" onClick={() => setPreviewOnly((value) => !value)}>
          {previewOnly ? <><Pencil size={17} /> Back to editor</> : <><Eye size={17} /> Preview page</>}
        </Button>
      </div>
      <EventLinks id={event.id} current="landing-page" />
      {cancelled && <Notice>This cancelled event’s landing page is read-only.</Notice>}
      <div className={layoutClass}>
        <form className="builder-form" onSubmit={submit} hidden={previewOnly}>
          {error && <Notice error>{error.message}
            {Object.entries(error.fields).map(([key, message]) => <p key={key}>{message}</p>)}
          </Notice>}
          <fieldset disabled={busy || cancelled} className="builder-controls">
            <Card className="settings-card form-stack">
              <h2>Hero</h2>
              <Field label="Headline" required maxLength={160} value={draft.heading} onChange={(input) => change('heading', input.target.value)} />
              <Field label="Description" multiline rows={4} maxLength={5000} value={draft.description}
                onChange={(input) => change('description', input.target.value)} />
              <div className="form-stack">
                {draft.highlights.map((value, index) => (
                  <div key={index} className="builder-highlight">
                    <Field label={`Highlight ${index + 1}`} value={value} maxLength={200}
                      onChange={(input) => change('highlights', draft.highlights.map((item, position) => position === index ? input.target.value : item))} />
                    <button type="button" className="icon-button" aria-label={`Remove highlight ${index + 1}`}
                      onClick={() => change('highlights', draft.highlights.filter((_, position) => position !== index))}><Trash2 size={16} /></button>
                  </div>
                ))}
                <Button variant="secondary" disabled={draft.highlights.length >= landingLimits.highlights}
                  onClick={() => change('highlights', [...draft.highlights, ''])}><Plus size={16} /> Add highlight</Button>
              </div>
              {assets.map(([key, label]) => (
                <div key={key}>
                  <LogoField label={label} logo={files[key]} currentUrl={removed[key] ? null : event[key + 'Url']}
                    disabled={capability.loading} unavailable={capability.data?.logoUpload === false} error={error?.fields[key]}
                    onChange={(file) => { setFiles((current) => ({ ...current, [key]: file })); setRemoved((current) => ({ ...current, [key]: false })); }} />
                  {event[key + 'Url'] && !files[key] && <button type="button" className="text-action mt-2"
                    onClick={() => setRemoved((current) => ({ ...current, [key]: !current[key] }))}>{removed[key] ? 'Keep' : 'Remove'} current {key}</button>}
                </div>
              ))}
            </Card>
            <Card className="settings-card form-stack">
              <h2>Appearance</h2>
              <Field label="Template" value="Classic event" readOnly />
              <div className="form-grid">
                <Field label="Accent color" type="color" value={draft.theme.primaryColor} onChange={(input) => changeTheme('primaryColor', input.target.value)} />
                <Field label="Font" as="select" value={draft.theme.font} onChange={(input) => changeTheme('font', input.target.value)}>
                  {Object.entries(landingFonts).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </Field>
                <Field label="Page background" as="select" value={draft.theme.surface} onChange={(input) => changeTheme('surface', input.target.value)}>
                  {Object.entries(landingThemes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </Field>
                <Field label="Hero alignment" as="select" value={draft.theme.heroAlignment} onChange={(input) => changeTheme('heroAlignment', input.target.value)}>
                  <option value="left">Left</option><option value="center">Centered</option>
                </Field>
              </div>
            </Card>
            <Card className="settings-card form-stack">
              <h2>Sections</h2>
              <SectionEditor sections={draft.sections} onChange={(sections) => change('sections', sections)} />
            </Card>
          </fieldset>
          {!cancelled && <div className="builder-save"><Button type="submit" loading={busy}><Save size={17} /> Save landing page</Button></div>}
        </form>
        <Card className="builder-preview" aria-label="Live landing page preview">
          <div className="builder-preview-header"><Eye size={17} /> Live preview</div>
          <LandingPage event={previewEvent} configuration={draft} preview showEmpty={!previewOnly} />
        </Card>
      </div>
    </>
  );
}

export function LandingEditor() {
  const { eventId } = useParams();
  const { data, loading, error, retry } = useApiResource(`/events/${eventId}/landing-page`);
  if (loading) return <Loading label="Loading landing page." />;
  if (error) return <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button><Button to="/events" variant="ghost">Back to My Events</Button></div>;
  return <Editor key={eventId} initial={data} />;
}
