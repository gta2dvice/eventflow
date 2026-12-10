import { Registration } from '../models/Registration.js';
import { participantProjection, participantView } from './eventParticipants.js';

const fixedColumns = ['Registration ID', 'Participant name', 'Email', 'Phone', 'Ticket category', 'Registration timestamp (UTC)', 'Registration status'];
const formula = /^[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+\-@＝＋－＠]|^\p{Zs}*[\t\r\n]/u;

export function csvRow(values) {
  return values.map((value) => {
    let cell = Array.isArray(value) ? JSON.stringify(value) : String(value ?? '');
    if (typeof value === 'string' && formula.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  }).join(',') + '\r\n';
}

export function csvHeader(columns) {
  return csvRow([...fixedColumns, ...columns.map(({ _id, label }) => label ? `${label} [${_id}]` : _id)]);
}

export function participantCsvRow(row, columns, tickets) {
  const participant = participantView(row, tickets);
  const values = columns.map(({ _id }) => {
    if (row.responses instanceof Map) return row.responses.get(_id);
    return Object.hasOwn(row.responses ?? {}, _id) ? row.responses[_id] : undefined;
  });
  return csvRow([participant.registrationId, participant.name, participant.email, participant.phone, participant.ticket,
    participant.registeredAt?.toISOString(), participant.status, ...values]);
}

export function participantCsvColumns(match) {
  return Registration.aggregate([
    { $match: match },
    // Include response keys from old records even when their question snapshots are missing.
    { $project: { registeredAt: 1, fields: { $concatArrays: [
      { $map: { input: { $ifNull: ['$fieldSnapshot', []] }, as: 'field', in: { id: '$$field.fieldId', label: '$$field.label', snapshot: 1 } } },
      { $map: { input: { $objectToArray: { $ifNull: ['$responses', {}] } }, as: 'answer', in: { id: '$$answer.k', label: null, snapshot: 0 } } },
    ] } } },
    { $unwind: '$fields' },
    { $group: { _id: '$fields.id', label: { $top: { sortBy: { 'fields.snapshot': -1, registeredAt: -1, _id: -1 }, output: '$fields.label' } } } },
    { $sort: { _id: 1 } },
  ]).allowDiskUse(true);
}

export async function* participantCsv(match, sort, columns, tickets) {
  yield '\uFEFF' + csvHeader(columns);
  const cursor = Registration.find(match).select(`${participantProjection} responses`).sort(sort).lean().cursor();
  try {
    for await (const row of cursor) yield participantCsvRow(row, columns, tickets);
  } finally {
    await cursor.close();
  }
}
