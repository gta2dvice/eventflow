import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, ListChecks, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { choiceFieldTypes, participantPropertyForType, registrationFieldLabels, registrationFormLimits as limits } from '../../../shared/registrationForm.mjs';
import { RegistrationFields } from '../components/RegistrationFields.jsx';
import { EventLinks } from '../components/EventControls.jsx';
import { Button, Card, EmptyState, Field, Loading, Notice } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import './landingEditor.css';

const participantLabels = { name: 'Participant name', email: 'Participant email', phone: 'Participant phone' };

function QuestionEditor({ field, index, count, fields, onChange, onMove, onRemove }) {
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
    <Card className="builder-section form-stack" aria-label={`Question ${index + 1}`}>
      <div className="builder-section-bar">
        <h3 className="font-semibold">Question {index + 1}</h3>
        <div className="builder-icon-actions">
          <button type="button" className="icon-button" aria-label={`Move question ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={16} /></button>
          <button type="button" className="icon-button" aria-label={`Move question ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={16} /></button>
          <button type="button" className="icon-button" aria-label={`Remove question ${index + 1}`} onClick={onRemove}><Trash2 size={16} /></button>
        </div>
      </div>
      <Field label="Question label" required maxLength={limits.label} value={field.label} onChange={(event) => onChange({ label: event.target.value })} />
      <Field label="Answer type" as="select" value={field.type} onChange={(event) => changeType(event.target.value)}>
        {Object.entries(registrationFieldLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Field>
      {isChoice && (
        <Field label="Choices" multiline rows={3} required value={field.options.join('\n')}
          hint={`Enter 2 to ${limits.choices} different choices, one per line. Each can have up to ${limits.choice} characters.`}
          onChange={(event) => onChange({ options: event.target.value.split('\n') })} />
      )}
      {property && (
        <Field label="Use answer as" as="select" value={field.participantProperty ?? ''}
          onChange={(event) => onChange({ participantProperty: event.target.value || undefined })}>
          <option value="">Custom answer</option>
          <option value={property} disabled={propertyInUse}>{participantLabels[property]}</option>
        </Field>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={field.required}
        onChange={(event) => onChange({ required: event.target.checked })} /> Required question</label>
    </Card>
  );
}

function Editor({ initial, path }) {
  const [saved, setSaved] = useState(initial);
  const [fields, setFields] = useState(initial.fields);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [previewOnly, setPreviewOnly] = useState(false);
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

  function addQuestion() {
    setFields((current) => [...current, {
      fieldId: window.crypto.randomUUID(), label: '', type: 'short-text', required: false, options: [],
    }]);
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
      <Button to="/events" variant="ghost" className="mb-3"><ArrowLeft size={16} /> My Events</Button>
      <div className="page-heading">
        <div><h1>Registration form builder</h1><p>{saved.event.name}</p></div>
        <Button variant="secondary" onClick={() => setPreviewOnly((value) => !value)}>
          {previewOnly ? <><Pencil size={17} /> Back to editor</> : <><Eye size={17} /> Try form</>}
        </Button>
      </div>
      <EventLinks id={saved.event.id} current="registration-form" />
      {cancelled && <Notice>This cancelled event's registration form is read-only.</Notice>}
      <div className={`builder-layout${previewOnly ? ' builder-preview-only' : ''}`}>
        <form className="builder-form" onSubmit={submit} hidden={previewOnly}>
          {error && <Notice error>{error.message}{Object.entries(error.fields).map(([key, message]) => {
            const question = /^fields\.(\d+)\./.exec(key);
            return <p key={key}>{question ? `Question ${Number(question[1]) + 1}. ` : ''}{message}</p>;
          })}</Notice>}
          <fieldset className="builder-controls" disabled={busy || cancelled}>
            <Card className="settings-card form-stack">
              <h2>Questions</h2>
              {!fields.length && <p className="field-hint">Add a question to start building your form.</p>}
              {fields.map((field, index) => (
                <QuestionEditor key={field.fieldId} field={field} index={index} count={fields.length} fields={fields}
                  onMove={(direction) => move(index, direction)}
                  onChange={(changes) => setFields((current) => current.map((item) => item.fieldId === field.fieldId ? { ...item, ...changes } : item))}
                  onRemove={() => setFields((current) => current.filter((item) => item.fieldId !== field.fieldId))} />
              ))}
              {!cancelled && <Button variant="secondary" disabled={fields.length >= limits.fields} onClick={addQuestion}><Plus size={17} /> Add question</Button>}
            </Card>
          </fieldset>
          {!cancelled && <div className="builder-save items-center gap-3">
            <small className="field-hint" aria-live="polite">{dirty ? 'Unsaved changes' : 'All changes saved'}</small>
            <Button type="submit" loading={busy} disabled={!dirty}><Save size={17} /> Save form</Button>
          </div>}
        </form>
        <Card className="builder-preview settings-card form-stack" aria-label="Live registration form preview">
          <h2 className="flex items-center gap-2 font-semibold"><Eye size={17} /> Live form preview</h2>
          {fields.length ? <RegistrationFields fields={fields} /> : <EmptyState icon={ListChecks} title="No questions to preview" />}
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
  if (error) return <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button><Button to="/events" variant="ghost">Back to My Events</Button></div>;
  return <Editor key={eventId} initial={data} path={path} />;
}
