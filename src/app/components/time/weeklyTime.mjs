import { weekStartForDateKey } from '../taskBoardRules.js';

export function validDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function meetingTimeSeconds(member, week) {
  return Math.max(0, Number(member?.weeklyMeetingTime?.[week]?.seconds) || 0);
}

export function weeklyLoggedSeconds(tasks, member, week) {
  return tasks.reduce((sum, task) => sum + Math.max(0, Number(task.data?.trackedSeconds) || 0), 0) + meetingTimeSeconds(member, week);
}

export function meetingTimeEntry(week, hours) {
  if (!validDateKey(week) || weekStartForDateKey(week) !== week) throw new Error('Choose a Monday–Sunday week.');
  if (hours === '' || hours === null || hours === undefined) throw new Error('Enter your meeting hours.');
  const amount = Number(hours);
  if (!Number.isFinite(amount) || amount < 0 || amount > 168 || Math.abs(amount * 60 - Math.round(amount * 60)) > 0.000001) {
    throw new Error('Enter meeting hours between 0 and 168, to the nearest minute.');
  }
  return { source: 'meeting', week, seconds: Math.round(amount * 3600) };
}

export function meetingTimeRows(saved) {
  if (Array.isArray(saved?.entries)) return saved.entries.map(entry => ({ id: entry.id, projectId: entry.projectId, hours: String(entry.seconds / 3600) }));
  return saved?.seconds > 0 ? [{ id: 'legacy', projectId: '', hours: String(saved.seconds / 3600) }] : [];
}

export function meetingProjectTotals(member, week) {
  const totals = new Map();
  for (const row of meetingTimeRows(member?.weeklyMeetingTime?.[week])) {
    const seconds = Math.round(Number(row.hours) * 3600);
    if (!(seconds > 0)) continue;
    totals.set(row.projectId, (totals.get(row.projectId) || 0) + seconds);
  }
  return [...totals].map(([projectId, seconds]) => ({ projectId, seconds }));
}

export function meetingDraftForWeek(member, week) {
  const history = member?.weeklyMeetingTime || {};
  if (Object.prototype.hasOwnProperty.call(history, week)) return meetingTimeRows(history[week]);
  const template = member?.meetingTimeTemplate;
  if (template && template.sourceWeek <= week) return meetingTimeRows(template);
  const previousWeek = Object.keys(history).filter(key => validDateKey(key) && key < week).sort().at(-1);
  return previousWeek ? meetingTimeRows(history[previousWeek]) : [];
}

export const MEETING_HOUR_OPTIONS = Array.from({ length: 48 }, (_, index) => (index + 1) / 4);

export function meetingTimeBatch(week, rows) {
  meetingTimeEntry(week, 0);
  if (!Array.isArray(rows) || rows.length > 100) throw new Error('Save up to 100 meetings at a time.');
  const ids = new Set();
  const entries = rows.map(row => {
    if (typeof row.id !== 'string' || !row.id || row.id.includes('/') || ids.has(row.id)) throw new Error('Each meeting needs a unique ID.');
    ids.add(row.id);
    if (typeof row.projectId !== 'string' || !row.projectId.trim() || row.projectId.includes('/')) throw new Error('Choose a project for every meeting.');
    const entry = meetingTimeEntry(week, row.hours);
    if (!entry.seconds) throw new Error('Enter more than zero hours for every meeting, or remove the row.');
    return { id: row.id, projectId: row.projectId, seconds: entry.seconds };
  });
  const seconds = entries.reduce((sum, entry) => sum + entry.seconds, 0);
  if (seconds > 168 * 3600) throw new Error('Total meeting time cannot exceed 168 hours in a week.');
  return { source: 'meeting', week, seconds, entries };
}

export function validateLeave(start, end) {
  if (!validDateKey(start) || !validDateKey(end) || end < start) throw new Error('Choose a valid leave date range.');
  return { start, end };
}

export function leaveInRange(periods = [], start, end = start) {
  return periods.filter(period => !period.cancelled && validDateKey(period.start) && validDateKey(period.end) && period.start <= end && period.end >= start);
}

export function weekEndDate(week) {
  const date = new Date(`${week}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}
