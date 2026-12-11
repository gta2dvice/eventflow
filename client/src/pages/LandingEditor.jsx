import { DemoFill } from '../components/DemoFill.jsx';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Layers,
  Monitor,
  Palette,
  Pencil,
  Plus,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { landingFonts, landingLimits, landingThemes, newLandingSection, sectionDefinitions, sectionTypes } from '../../../shared/landingPage.mjs';
import { LogoField } from '../components/LogoField.jsx';
import { EventLinks } from '../components/EventControls.jsx';
import { LandingPage } from '../components/landing/LandingPage.jsx';
import { SectionEditor } from '../components/landing/SectionEditor.jsx';
import { Badge, Button, Card, Field, Loading, Notice, PageHeader } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import './landingEditor.css';

const assets = [['banner', 'Hero banner', 'removeBanner'], ['logo', 'Event logo', 'removeLogo']];

function sectionHasContent(content = {}) {
  return Object.values(content).some((value) =>
    Array.isArray(value) ? value.some((item) => Object.values(item).some(Boolean)) : Boolean(value),
  );
}

function buildDraft(event, configuration) {
  const revision = configuration?.revision ?? 0;
  const theme = configuration?.theme ?? {};
  const sections = configuration?.sections ?? [];
  return {
    revision,
    template: 'classic',
    heading: configuration?.heading || event.name,
    description: revision ? configuration.description ?? '' : configuration?.description || event.description || '',
    highlights: configuration?.highlights || [],
    theme: {
      primaryColor: theme.primaryColor || '#3b44d1',
      font: Object.hasOwn(landingFonts, theme.font) ? theme.font : 'system',
      surface: Object.hasOwn(landingThemes, theme.surface) ? theme.surface : 'light',
      heroAlignment: theme.heroAlignment === 'center' ? 'center' : 'left',
    },
    sections: revision || sections.length
      ? sections
      : sectionTypes.map((type) => {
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
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(buildDraft(initial.event, initial.configuration)));
  const [draft, setDraft] = useState(() => buildDraft(initial.event, initial.configuration));
  const [files, setFiles] = useState({});
  const [removed, setRemoved] = useState({});
  const [busy, setBusy] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [viewport, setViewport] = useState('desktop');
  const [activeBlock, setActiveBlock] = useState('hero');
  const [error, setError] = useState(null);
  const capability = useApiResource('/capabilities');
  const toast = useToast();
  const bannerPreview = useImagePreview(files.banner);
  const logoPreview = useImagePreview(files.logo);
  const cancelled = event.publishingStatus === 'cancelled';
  const dirty = JSON.stringify(draft) !== savedSnapshot || Boolean(files.banner || files.logo || removed.banner || removed.logo);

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

  function focusPanel(id) {
    setActiveBlock(id);
    const element = document.getElementById(`lp-inspector-${id}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
      const nextDraft = buildDraft(result.event, result.configuration);
      setEvent(result.event);
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
      setFiles({});
      setRemoved({});
      toast('Landing page saved.');
    } catch (failure) {
      setError(getError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        backTo={`/events/${event.id}/edit`}
        backLabel={<><ArrowLeft size={15} /> Manage event</>}
        title="Landing page builder"
        subtitle={event.name}
        actions={
          <Button variant="secondary" onClick={() => setPreviewOnly((value) => !value)}>
            {previewOnly ? <><Pencil size={16} /> Back to editor</> : <><Eye size={16} /> Preview page</>}
          </Button>
        }
      />

      <EventLinks id={event.id} current="landing-page" />
      {cancelled && <Notice tone="warning" className="mb-4">This cancelled event’s landing page is read-only.</Notice>}

      <div className="builder-studio-bar">
        <div className="builder-studio-status">
          <Badge tone={dirty ? 'amber' : 'green'}>{dirty ? 'Unsaved edits' : 'Saved'}</Badge>
          <span>Theme: {landingThemes[draft.theme.surface]} · {landingFonts[draft.theme.font]}</span>
          <span>· {draft.sections.filter((s) => sectionHasContent(s.content)).length} of {draft.sections.length} sections populated</span>
        </div>
        {!cancelled && (
          <div className="builder-studio-actions">
            <Button
              type="submit"
              form="landing-page-form"
              size="sm"
              loading={busy}
            >
              <Save size={15} /> Save landing page
            </Button>
          </div>
        )}
      </div>

      <div className={`builder-three-panel ${previewOnly ? 'builder-preview-only' : ''}`}>
        {!previewOnly && (
          <Card className="builder-outline-panel" aria-label="Landing page outline">
            <div className="builder-outline-group">
              <p className="builder-outline-label">Core blocks</p>
              <button
                type="button"
                className={`builder-outline-item ${activeBlock === 'hero' ? 'is-active' : ''}`}
                  aria-pressed={activeBlock === 'hero'}
                onClick={() => focusPanel('hero')}
              >
                <span className="builder-outline-title"><Sparkles size={14} /> <span>Hero &amp; Identity</span></span>
              </button>
              <button
                type="button"
                className={`builder-outline-item ${activeBlock === 'appearance' ? 'is-active' : ''}`}
                  aria-pressed={activeBlock === 'appearance'}
                onClick={() => focusPanel('appearance')}
              >
                <span className="builder-outline-title"><Palette size={14} /> <span>Appearance &amp; Theme</span></span>
              </button>
            </div>

            <div className="builder-outline-group">
              <p className="builder-outline-label">Page sections ({draft.sections.length})</p>
              {draft.sections.map((section) => {
                const filled = sectionHasContent(section.content);
                return (
                  <button
                    key={section.sectionId}
                    type="button"
                    className={`builder-outline-item ${activeBlock === section.sectionId ? 'is-active' : ''}`}
                      aria-pressed={activeBlock === section.sectionId}
                    onClick={() => focusPanel(section.sectionId)}
                  >
                    <span className="builder-outline-title">
                      <Layers size={14} />
                      <span>{section.heading || sectionDefinitions[section.type]?.title}</span>
                    </span>
                    <span
                      className={`builder-outline-dot ${filled ? '' : 'is-empty'}`}
                      title={filled ? 'Has content' : 'Empty'}
                    />
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        <form id="landing-page-form" className="builder-form" onSubmit={submit} hidden={previewOnly}>
            {!busy && event.publishingStatus !== 'cancelled' && <DemoFill enabled={capability.data?.demoMode} onFill={() => {
              setDraft(current => ({ ...current, heading: event.name, description: 'Join developers and designers for hands-on workshops and community talks.',
                highlights: ['Hands-on workshops', 'Community talks'], sections: [
                  { ...newLandingSection('about', crypto.randomUUID()), content: { body: 'Meet local builders, share your work and explore new ideas together.' } },
                  { ...newLandingSection('schedule', crypto.randomUUID()), content: { items: [{ time: '10:00', title: 'Opening keynote', description: 'Meet the community.' }] } },
                  { ...newLandingSection('venue', crypto.randomUUID()), content: { name: event.venue || 'Main auditorium', address: event.venue || 'New Delhi' } }
                ] }));
            }} />}
          {error && (
            <Notice error>
              {error.message}
              {Object.entries(error.fields).map(([key, message]) => <p key={key}>{message}</p>)}
            </Notice>
          )}
          <fieldset disabled={busy || cancelled} className="builder-controls">
            <Card
              id="lp-inspector-hero"
              className={`inspector-card ${activeBlock === 'hero' ? 'is-highlighted' : ''}`}
              onClick={() => setActiveBlock('hero')}
            >
              <div className="inspector-card-head">
                <h2><Sparkles size={16} /> Hero</h2>
              </div>
              <Field
                label="Headline"
                required
                maxLength={160}
                value={draft.heading}
                onChange={(input) => change('heading', input.target.value)}
              />
              <Field
                label="Description"
                multiline
                rows={4}
                maxLength={5000}
                value={draft.description}
                onChange={(input) => change('description', input.target.value)}
              />
              <div className="form-stack">
                {draft.highlights.map((value, index) => (
                  <div key={index} className="builder-highlight">
                    <Field
                      label={`Highlight ${index + 1}`}
                      value={value}
                      maxLength={200}
                      onChange={(input) =>
                        change('highlights', draft.highlights.map((item, position) => (position === index ? input.target.value : item)))
                      }
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove highlight ${index + 1}`}
                      onClick={() => change('highlights', draft.highlights.filter((_, position) => position !== index))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={draft.highlights.length >= landingLimits.highlights}
                  onClick={() => change('highlights', [...draft.highlights, ''])}
                >
                  <Plus size={15} /> Add highlight
                </Button>
              </div>
              {assets.map(([key, label]) => (
                <div key={key}>
                  <LogoField
                    label={label}
                    logo={files[key]}
                    currentUrl={removed[key] ? null : event[key + 'Url']}
                    disabled={capability.loading}
                    unavailable={capability.data?.logoUpload === false}
                    error={error?.fields[key]}
                    onChange={(file) => {
                      setFiles((current) => ({ ...current, [key]: file }));
                      setRemoved((current) => ({ ...current, [key]: false }));
                    }}
                  />
                  {event[key + 'Url'] && !files[key] && (
                    <button
                      type="button"
                      className="text-action mt-2 text-sm"
                      onClick={() => setRemoved((current) => ({ ...current, [key]: !current[key] }))}
                    >
                      {removed[key] ? 'Keep' : 'Remove'} current {key}
                    </button>
                  )}
                </div>
              ))}
            </Card>

            <Card
              id="lp-inspector-appearance"
              className={`inspector-card ${activeBlock === 'appearance' ? 'is-highlighted' : ''}`}
              onClick={() => setActiveBlock('appearance')}
            >
              <div className="inspector-card-head">
                <h2><Palette size={16} /> Appearance</h2>
              </div>
              <Field label="Template" value="Classic event" readOnly />
              <div className="form-grid">
                <Field
                  label="Accent color"
                  type="color"
                  value={draft.theme.primaryColor}
                  onChange={(input) => changeTheme('primaryColor', input.target.value)}
                />
                <Field
                  label="Font"
                  as="select"
                  value={draft.theme.font}
                  onChange={(input) => changeTheme('font', input.target.value)}
                >
                  {Object.entries(landingFonts).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </Field>
                <Field
                  label="Page background"
                  as="select"
                  value={draft.theme.surface}
                  onChange={(input) => changeTheme('surface', input.target.value)}
                >
                  {Object.entries(landingThemes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </Field>
                <Field
                  label="Hero alignment"
                  as="select"
                  value={draft.theme.heroAlignment}
                  onChange={(input) => changeTheme('heroAlignment', input.target.value)}
                >
                  <option value="left">Left</option>
                  <option value="center">Centered</option>
                </Field>
              </div>
            </Card>

            <Card className="inspector-card">
              <div className="inspector-card-head">
                <h2><Layers size={16} /> Sections</h2>
              </div>
              <SectionEditor
                sections={draft.sections}
                onChange={(sections) => change('sections', sections)}
                activeId={activeBlock}
                onSelect={setActiveBlock}
              />
            </Card>
          </fieldset>
        </form>

        <Card className="builder-canvas-panel" aria-label="Live landing page preview">
          <div className="builder-canvas-toolbar">
            <span className="builder-canvas-title"><Eye size={15} /> Live preview</span>
            <div className="viewport-toggle" role="group" aria-label="Preview viewport">
              <button
                type="button"
                className={`viewport-btn ${viewport === 'desktop' ? 'is-active' : ''}`}
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
              >
                <Monitor size={13} /> Desktop
              </button>
              <button
                type="button"
                className={`viewport-btn ${viewport === 'mobile' ? 'is-active' : ''}`}
                aria-pressed={viewport === 'mobile'}
                onClick={() => setViewport('mobile')}
              >
                <Smartphone size={13} /> Mobile
              </button>
            </div>
          </div>
          <div className="builder-canvas-viewport">
            <div className={`builder-canvas-frame ${viewport === 'mobile' ? 'is-mobile' : ''}`}>
              <LandingPage event={previewEvent} configuration={draft} preview showEmpty={!previewOnly} />
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

export function LandingEditor() {
  const { eventId } = useParams();
  const { data, loading, error, retry } = useApiResource(`/events/${eventId}/landing-page`);
  if (loading) return <Loading label="Loading landing page." />;
  if (error) {
    return (
      <div className="dashboard-error">
        <Notice error>{error}</Notice>
        <Button variant="secondary" onClick={retry}>Try again</Button>
        <Button to="/events" variant="ghost">Back to My Events</Button>
      </div>
    );
  }
  return <Editor key={eventId} initial={data} />;
}
