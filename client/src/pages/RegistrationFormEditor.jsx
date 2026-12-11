import { DemoFill } from '../components/DemoFill.jsx';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  ListChecks,
  Monitor,
  Pencil,
  Plus,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import {
  choiceFieldTypes,
  participantPropertyForType,
  registrationFieldLabels,
  registrationFieldTypes,
  registrationFormLimits as limits,
} from '../../../shared/registrationForm.mjs';
import { RegistrationFields } from '../components/RegistrationFields.jsx';
import { EventLinks } from '../components/EventControls.jsx';
import { Badge, Button, Card, EmptyState, Field, Loading, Notice, PageHeader } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import './landingEditor.css';

const participantLabels = { name: 'Participant name', email: 'Participant email', phone: 'Participant phone' };

function QuestionEditor({ field, index, count, fields, onChange, onMove, onRemove, active, onSelect }) {
  const property = participantPropertyForType[field.type];
  const isChoice = choiceFieldTypes.includes(field.type);
  const propertyInUse = fields.some((other) => other.fieldId !== field.fieldId && other.participantProperty === property);

  function changeType(type) {
    onChange({
      type,
      options: choiceFieldTypes.includes(type) ? field.options : [],
      participantProperty: participantPropertyForType[type] === field.participantProperty ? field.participantProperty : undefined,
    });
  }

  return (
    <Card
      id={`rf-question-${field.fieldId}`}
      className={`builder-section form-stack ${active ? 'is-highlighted' : ''}`}
      aria-label={`Question ${index + 1}`}
      onClick={onSelect}
    >
      <div className="builder-section-bar">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">Question {index + 1}</h3>
          <Badge tone="neutral">{registrationFieldLabels[field.type]}</Badge>
          {field.required && <Badge tone="indigo">Required</Badge>}
        </div>
        <div className="builder-icon-actions">
          <button
            type="button"
            className="icon-button"
            aria-label={`Move question ${index + 1} up`}
            disabled={index === 0}
            onClick={(e) => { e.stopPropagation(); onMove(-1); }}
          >
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Move question ${index + 1} down`}
            disabled={index === count - 1}
            onClick={(e) => { e.stopPropagation(); onMove(1); }}
          >
            <ArrowDown size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Remove question ${index + 1}`}
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <Field
        label="Question label"
        required
        maxLength={limits.label}
        value={field.label}
        onChange={(event) => onChange({ label: event.target.value })}
      />
      <div className={property ? 'form-grid' : ''}>
        <Field label="Answer type" as="select" value={field.type} onChange={(event) => changeType(event.target.value)}>
          {Object.entries(registrationFieldLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </Field>
        {property && (
          <Field
            label="Use answer as"
            as="select"
            value={field.participantProperty ?? ''}
            onChange={(event) => onChange({ participantProperty: event.target.value || undefined })}
          >
            <option value="">Custom answer</option>
            <option value={property} disabled={propertyInUse}>{participantLabels[property]}</option>
          </Field>
        )}
      </div>

      {isChoice && (
        <Field
          label="Choices"
          multiline
          rows={3}
          required
          value={field.options.join('\n')}
          hint={`Enter 2 to ${limits.choices} different choices, one per line. Each can have up to ${limits.choice} characters.`}
          onChange={(event) => onChange({ options: event.target.value.split('\n') })}
        />
      )}

      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer w-fit">
        <input
          type="checkbox"
          checked={field.required}
          onChange={(event) => onChange({ required: event.target.checked })}
        />
        <span>Required question</span>
      </label>
    </Card>
  );
}

function Editor({ initial, path }) {
  const [saved, setSaved] = useState(initial);
  const [fields, setFields] = useState(initial.fields);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [viewport, setViewport] = useState('desktop');
  const [activeId, setActiveId] = useState(initial.fields[0]?.fieldId ?? null);
  const toast = useToast();
  const cancelled = saved.event.publishingStatus === 'cancelled';
  const dirty = JSON.stringify(fields) !== JSON.stringify(saved.fields);

  function move(index, direction) {
    setFields((current) => {
      const next = [...current];
      const [question] = next.splice(index, 1);
      next.splice(index + direction, 0, question);
      return next;
    });
  }

  function addQuestion(type = 'short-text') {
    if (fields.length >= limits.fields) return;
    const fieldId = window.crypto.randomUUID();
    setFields((current) => [
      ...current,
      {
        fieldId,
        label: '',
        type,
        required: false,
        options: choiceFieldTypes.includes(type) ? ['Option 1', 'Option 2'] : [],
      },
    ]);
    setActiveId(fieldId);
  }

  function jumpToQuestion(fieldId) {
    setActiveId(fieldId);
    document.getElementById(`rf-question-${fieldId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || cancelled || !dirty) return;
    setError(null);
    const payload = {
      revision: saved.revision,
      fields: fields.map((field) => ({ ...field, options: field.options.map((option) => option.trim()).filter(Boolean) })),
    };
    if (new TextEncoder().encode(JSON.stringify(payload)).length > limits.bytes) {
      setError({ message: 'This form is too large. Shorten some questions or choices and try again.', fields: {} });
      return;
    }
    setBusy(true);
    try {
      const result = await api.patch(path, payload);
      setSaved(result);
      setFields(result.fields);
      toast('Registration form saved.');
    } catch (failure) {
      setError(getError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        backTo="/events"
        backLabel={<><ArrowLeft size={15} /> My Events</>}
        title="Registration form builder"
        subtitle={saved.event.name}
        actions={
          <Button variant="secondary" onClick={() => setPreviewOnly((value) => !value)}>
            {previewOnly ? <><Pencil size={16} /> Back to editor</> : <><Eye size={16} /> Try form</>}
          </Button>
        }
      />

      <EventLinks id={saved.event.id} current="registration-form" />
      {cancelled && <Notice tone="warning" className="mb-4">This cancelled event's registration form is read-only.</Notice>}

      <div className="builder-studio-bar">
        <div className="builder-studio-status">
          <Badge tone={dirty ? 'amber' : 'green'} aria-live="polite">{dirty ? 'Unsaved changes' : 'All changes saved'}</Badge>
          <span className="ef-tabular">{fields.length} / {limits.fields} questions</span>
        </div>
        {!cancelled && (
          <div className="builder-studio-actions">
            {!busy && <DemoFill hasValues={fields.length > 0} onFill={() => {
              setFields(registrationFieldTypes.map(type => ({
                fieldId: crypto.randomUUID(), type, required: true,
                label: ({ 'short-text': 'Full name', email: 'Email address', phone: 'Phone number',
                  'long-text': 'What would you like to learn?', number: 'Years of experience', date: 'Arrival date',
                  dropdown: 'Preferred track', radio: 'Session format', checkbox: 'Topics of interest' })[type],
                options: ({ dropdown: ['Engineering', 'Design'], radio: ['Talk', 'Workshop'], checkbox: ['Web', 'Cloud'] })[type] ?? [],
                participantProperty: participantPropertyForType[type]
              })));
              setError(null);
            }} />}
            <Button variant="secondary" size="sm" disabled={fields.length >= limits.fields || busy} onClick={() => addQuestion('short-text')}>
              <Plus size={15} /> Add question
            </Button>
            <Button type="submit" form="registration-form-builder" size="sm" loading={busy} disabled={!dirty}>
              <Save size={15} /> Save form
            </Button>
          </div>
        )}
      </div>

      <div className={`builder-three-panel ${previewOnly ? 'builder-preview-only' : ''}`}>
        {!previewOnly && (
          <Card className="builder-outline-panel" aria-label="Form field palette and outline">
            <div className="builder-outline-group">
              <p className="builder-outline-label">Question outline ({fields.length})</p>
              {fields.length ? fields.map((field, index) => (
                <button
                  key={field.fieldId}
                  type="button"
                  className={`builder-outline-item ${activeId === field.fieldId ? 'is-active' : ''}`}
                  onClick={() => jumpToQuestion(field.fieldId)}
                >
                  <span className="builder-outline-title">
                    <span className="ef-tabular text-xs muted">{index + 1}.</span>
                    <span>{field.label.trim() || 'Untitled question'}</span>
                  </span>
                  {field.required && <span className="required-mark" aria-hidden="true">*</span>}
                </button>
              )) : <p className="field-hint px-1">No questions yet.</p>}
            </div>

            {!cancelled && (
              <div className="builder-outline-group">
                <p className="builder-outline-label">Quick add field type</p>
                <div className="palette-grid">
                  {registrationFieldTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      className="palette-chip"
                      disabled={fields.length >= limits.fields || busy}
                      onClick={() => addQuestion(type)}
                    >
                      <span>{registrationFieldLabels[type]}</span>
                      <Plus size={13} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}

        <form id="registration-form-builder" className="builder-form" onSubmit={submit} hidden={previewOnly}>
          {error && (
            <Notice error>
              {error.message}
              {Object.entries(error.fields).map(([key, message]) => {
                const question = /^fields\.(\d+)\./.exec(key);
                return <p key={key}>{question ? `Question ${Number(question[1]) + 1}. ` : ''}{message}</p>;
              })}
            </Notice>
          )}
          <fieldset className="builder-controls" disabled={busy || cancelled}>
            <Card className="inspector-card">
              <div className="inspector-card-head">
                <h2><ListChecks size={16} /> Questions</h2>
                {!cancelled && (
                  <Button variant="secondary" size="sm" disabled={fields.length >= limits.fields} onClick={() => addQuestion('short-text')}>
                    <Plus size={15} /> Add question
                  </Button>
                )}
              </div>
              {!fields.length && <p className="field-hint">Add a question from the field palette or click Add question to start building your form.</p>}
              {fields.map((field, index) => (
                <QuestionEditor
                  key={field.fieldId}
                  field={field}
                  index={index}
                  count={fields.length}
                  fields={fields}
                  active={activeId === field.fieldId}
                  onSelect={() => setActiveId(field.fieldId)}
                  onMove={(direction) => move(index, direction)}
                  onChange={(changes) => setFields((current) => current.map((item) => (item.fieldId === field.fieldId ? { ...item, ...changes } : item)))}
                  onRemove={() => setFields((current) => current.filter((item) => item.fieldId !== field.fieldId))}
                />
              ))}
            </Card>
          </fieldset>
        </form>

        <Card className="builder-canvas-panel" aria-label="Live registration form preview">
          <div className="builder-canvas-toolbar">
            <span className="builder-canvas-title"><Eye size={15} /> Live form preview</span>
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
            <div className={`builder-canvas-frame p-5 ${viewport === 'mobile' ? 'is-mobile' : ''}`}>
              <div className="mb-4 pb-3 border-b border-slate-200">
                <p className="text-xs font-bold uppercase tracking-wider muted">Attendee view</p>
                <h2 className="text-lg font-bold mt-0.5">{saved.event.name}</h2>
              </div>
              {fields.length ? (
                <div className="form-stack">
                  <RegistrationFields fields={fields} />
                </div>
              ) : (
                <EmptyState icon={ListChecks} title="No questions to preview">
                  Add questions on the left to preview the attendee registration experience.
                </EmptyState>
              )}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

export function RegistrationFormEditor() {
  const { eventId } = useParams();
  const path = `/events/${eventId}/registration-form`;
  const { data, loading, error, retry } = useApiResource(path);
  if (loading || (!error && data?.event.id !== eventId.toLowerCase())) return <Loading label="Loading registration form." />;
  if (error) {
    return (
      <div className="dashboard-error">
        <Notice error>{error}</Notice>
        <Button variant="secondary" onClick={retry}>Try again</Button>
        <Button to="/events" variant="ghost">Back to My Events</Button>
      </div>
    );
  }
  return <Editor key={eventId} initial={data} path={path} />;
}
