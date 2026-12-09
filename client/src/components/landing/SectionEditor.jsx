import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { landingLimits, newLandingEntry, newLandingSection, sectionDefinitions, sectionTypes } from '../../../../shared/landingPage.mjs';
import { Button, Card, Field } from '../ui.jsx';

function ContentFields({ fields, values, onChange }) {
  return fields.map(([key, label, max, type]) => (
    <Field key={key} label={label} type={type} multiline={!type && max >= 450} rows={max >= 450 ? 2 : undefined}
      maxLength={max} value={values[key] || ''} onChange={(event) => onChange(key, event.target.value)} />
  ));
}

function SectionCard({ section, index, count, change, move, remove }) {
  const definition = sectionDefinitions[section.type];
  const content = section.content;
  const items = content.items || [];

  function updateContent(key, value) {
    change({ ...section, content: { ...content, [key]: value } });
  }

  return (
    <Card className="builder-section">
      <div className="builder-section-bar">
        <strong>{definition.title}</strong>
        <div className="builder-icon-actions">
          <button type="button" className="icon-button" disabled={index === 0} aria-label={`Move ${section.heading} up`} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
          <button type="button" className="icon-button" disabled={index === count - 1} aria-label={`Move ${section.heading} down`} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
          <button type="button" className="icon-button" aria-label={`Remove ${section.heading}`} onClick={remove}><Trash2 size={16} /></button>
        </div>
      </div>
      <div className="form-stack">
        <Field label="Section heading" required maxLength={160} value={section.heading}
          onChange={(event) => change({ ...section, heading: event.target.value })} />
        <ContentFields fields={definition.fields} values={content} onChange={updateContent} />
        {definition.entries && <>
          {items.map((item, itemIndex) => (
            <div className="builder-entry form-stack" key={itemIndex}>
              <div className="builder-section-bar">
                <strong className="capitalize">{definition.item} {itemIndex + 1}</strong>
                <button type="button" className="icon-button" aria-label={`Remove ${definition.item} ${itemIndex + 1}`}
                  onClick={() => updateContent('items', items.filter((_, current) => current !== itemIndex))}><Trash2 size={16} /></button>
              </div>
              <ContentFields fields={definition.entries} values={item} onChange={(key, value) =>
                updateContent('items', items.map((entry, current) => current === itemIndex ? { ...entry, [key]: value } : entry))} />
            </div>
          ))}
          <Button variant="secondary" disabled={items.length >= landingLimits.entries}
            onClick={() => updateContent('items', [...items, newLandingEntry(section.type)])}><Plus size={16} /> Add {definition.item}</Button>
        </>}
      </div>
    </Card>
  );
}

export function SectionEditor({ sections, onChange }) {
  const [kind, setKind] = useState(sectionTypes[0]);

  function move(index, offset) {
    const reordered = [...sections];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    onChange(reordered);
  }

  return (
    <div className="form-stack">
      {sections.map((section, index) => (
        <SectionCard key={section.sectionId} section={section} index={index} count={sections.length} move={move}
          change={(value) => onChange(sections.map((current, position) => position === index ? value : current))}
          remove={() => onChange(sections.filter((_, position) => position !== index))} />
      ))}
      <div className="builder-add-section">
        <Field label="Section type" as="select" value={kind} onChange={(event) => setKind(event.target.value)}>
          {sectionTypes.map((type) => <option key={type} value={type}>{sectionDefinitions[type].title}</option>)}
        </Field>
        <Button variant="secondary" disabled={sections.length >= landingLimits.sections}
          onClick={() => onChange([...sections, newLandingSection(kind, crypto.randomUUID())])}><Plus size={16} /> Add section</Button>
      </div>
    </div>
  );
}
