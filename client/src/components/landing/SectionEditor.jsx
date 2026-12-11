import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { landingLimits, newLandingEntry, newLandingSection, sectionDefinitions, sectionTypes } from '../../../../shared/landingPage.mjs';
import { Badge, Button, Card, Field } from '../ui.jsx';

function ContentFields({ fields, values, onChange }) {
  return fields.map(([key, label, max, type]) => (
    <Field
      key={key}
      label={label}
      type={type}
      multiline={!type && max >= 450}
      rows={max >= 450 ? 2 : undefined}
      maxLength={max}
      value={values[key] || ''}
      onChange={(event) => onChange(key, event.target.value)}
    />
  ));
}

function SectionCard({ section, index, count, change, move, remove, active, onSelect }) {
  const [collapsed, setCollapsed] = useState(false);
  const definition = sectionDefinitions[section.type];
  const content = section.content;
  const items = content.items || [];

  function updateContent(key, value) {
    change({ ...section, content: { ...content, [key]: value } });
  }

  return (
    <Card
      id={`lp-inspector-${section.sectionId}`}
      className={`builder-section ${active ? 'is-highlighted' : ''}`}
      onClick={onSelect}
    >
      <div className="builder-section-bar">
        <button
          type="button"
          className="flex items-center gap-1.5 font-semibold text-left min-w-0"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
          <span className="truncate">{section.heading || definition.title}</span>
        </button>
        <div className="builder-icon-actions">
          <Badge tone="neutral">{definition.title}</Badge>
          <button
            type="button"
            className="icon-button"
            disabled={index === 0}
            aria-label={`Move ${section.heading} up`}
            onClick={(e) => { e.stopPropagation(); move(index, -1); }}
          >
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            disabled={index === count - 1}
            aria-label={`Move ${section.heading} down`}
            onClick={(e) => { e.stopPropagation(); move(index, 1); }}
          >
            <ArrowDown size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Remove ${section.heading}`}
            onClick={(e) => { e.stopPropagation(); remove(); }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="form-stack mt-3">
          <Field
            label="Section heading"
            required
            maxLength={160}
            value={section.heading}
            onChange={(event) => change({ ...section, heading: event.target.value })}
          />
          <ContentFields fields={definition.fields} values={content} onChange={updateContent} />
          {definition.entries && (
            <>
              {items.map((item, itemIndex) => (
                <div className="builder-entry form-stack" key={itemIndex}>
                  <div className="builder-section-bar">
                    <strong className="capitalize">{definition.item} {itemIndex + 1}</strong>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove ${definition.item} ${itemIndex + 1}`}
                      onClick={() => updateContent('items', items.filter((_, current) => current !== itemIndex))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <ContentFields
                    fields={definition.entries}
                    values={item}
                    onChange={(key, value) =>
                      updateContent(
                        'items',
                        items.map((entry, current) => (current === itemIndex ? { ...entry, [key]: value } : entry)),
                      )
                    }
                  />
                </div>
              ))}
              <Button
                variant="secondary"
                size="sm"
                disabled={items.length >= landingLimits.entries}
                onClick={() => updateContent('items', [...items, newLandingEntry(section.type)])}
              >
                <Plus size={15} /> Add {definition.item}
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

export function SectionEditor({ sections, onChange, activeId, onSelect }) {
  const [kind, setKind] = useState(sectionTypes[0]);

  function move(index, offset) {
    const reordered = [...sections];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    onChange(reordered);
  }

  return (
    <div className="form-stack">
      {sections.map((section, index) => (
        <SectionCard
          key={section.sectionId}
          section={section}
          index={index}
          count={sections.length}
          move={move}
          active={activeId === section.sectionId}
          onSelect={() => onSelect?.(section.sectionId)}
          change={(value) => onChange(sections.map((current, position) => (position === index ? value : current)))}
          remove={() => onChange(sections.filter((_, position) => position !== index))}
        />
      ))}
      <div className="builder-add-section">
        <Field label="Section type" as="select" value={kind} onChange={(event) => setKind(event.target.value)}>
          {sectionTypes.map((type) => <option key={type} value={type}>{sectionDefinitions[type].title}</option>)}
        </Field>
        <Button
          variant="secondary"
          disabled={sections.length >= landingLimits.sections}
          onClick={() => {
            const added = newLandingSection(kind, crypto.randomUUID());
            onChange([...sections, added]);
            onSelect?.(added.sectionId);
          }}
        >
          <Plus size={15} /> Add section
        </Button>
      </div>
    </div>
  );
}
