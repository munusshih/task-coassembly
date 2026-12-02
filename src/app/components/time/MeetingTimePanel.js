'use client';

import { useEffect, useRef, useState } from 'react';
import { saveMeetingTime } from '../../../lib/memberTime';
import { meetingTimeRows, meetingTimeBatch, meetingDraftForWeek, MEETING_HOUR_OPTIONS } from './weeklyTime.mjs';
import TimePanel from './TimePanel';
import TimeButton from '../ui/TimeButton';
import TimeRatio from '../ui/TimeRatio';
import AddTrigger from '../ui/AddTrigger';
import SelectField from '../ui/SelectField';
import CloseButton from '../ui/CloseButton';
import ProjectOptions from '../ui/ProjectOptions';

const firstRow = () => ({ id: 'meeting-1', projectId: '', hours: '' });
export default function MeetingTimePanel({ member, week, tasks, projects = [] }) {
  const current = member?.data?.weeklyMeetingTime?.[week];
  const signature = JSON.stringify({ current: current || null, defaults: meetingDraftForWeek(member?.data, week) });
  const [rows, setRows] = useState(() => { const defaults = meetingDraftForWeek(member?.data, week); return current || defaults.length ? defaults : [firstRow()]; });
  const [saved, setSaved] = useState(current);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const saving = useRef(false), dirty = useRef(false), baseline = useRef(current?.updatedAt || null);
  useEffect(() => {
    const { current: latest, defaults } = JSON.parse(signature);
    setSaved(latest);
    if (!dirty.current) {
      setRows(latest || defaults.length ? defaults : [firstRow()]);
      baseline.current = latest?.updatedAt || null;
    }
  }, [signature]);
  const draftSeconds = rows.reduce((sum, row) => sum + Math.max(0, Number(row.hours) || 0) * 3600, 0);
  const showSave = busy || ((!saved || dirty.current) && (rows.some(row => row.projectId || row.hours !== '') || saved?.seconds > 0));
  let valid = true;
  try { meetingTimeBatch(week, rows); } catch { valid = false; }
  function change(next) { dirty.current = true; setRows(next); setMessage(''); setError(''); }
  function patch(id, patch) { change(rows.map(row => row.id === id ? { ...row, ...patch } : row)); }
  async function submit(event) {
    event.preventDefault();
    if (saving.current) return;
    try { meetingTimeBatch(week, rows); }
    catch (failure) { setError(failure.message); return; }
    saving.current = true; setBusy(true); setMessage(''); setError('');
    try {
      const entry = await saveMeetingTime(member.id, week, rows, baseline.current);
      dirty.current = false; baseline.current = entry.updatedAt;
      setSaved(entry); setRows(meetingTimeRows(entry));
      setMessage('Meeting hours submitted.');
    } catch (failure) { setError(failure.message || 'Meeting time could not be saved. Try again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <TimePanel title="Meeting time" anchor="meeting-time" label="Weekly meeting time" className="time-meeting-panel" headerActions={<AddTrigger compact label="Add meeting" disabled={busy || !member || rows.length >= 100} onClick={() => change([...rows, { id: crypto.randomUUID(), projectId: '', hours: '' }])} />}>
    <form onSubmit={submit} className="time-meeting-form">
      <div className="time-meeting-fields">
      {rows.length > 0 && <div className="time-meeting-column-labels" aria-hidden="true"><span>Project</span><span>Hours</span><span /></div>}
      <div className="time-meeting-rows">{rows.map((row, index) => <fieldset className="time-meeting-row" key={row.id} disabled={busy || !member}>
        <legend className="sr-only">Meeting {index + 1}</legend>
        <SelectField aria-label={`Meeting ${index + 1} project`} required value={row.projectId} onChange={event => patch(row.id, { projectId: event.target.value })}>
          <option value="">Choose a project</option>
          {row.projectId && !projects.some(project => project.id === row.projectId) && <option value={row.projectId}>Previous project (unavailable)</option>}
          <ProjectOptions projects={projects} />
        </SelectField>
        <SelectField aria-label={`Meeting ${index + 1} hours`} required value={row.hours} onChange={event => patch(row.id, { hours: event.target.value })}>
          <option value="">Hours</option>
          {row.hours && !MEETING_HOUR_OPTIONS.includes(Number(row.hours)) && <option value={row.hours}>{Number(row.hours)}h</option>}
          {MEETING_HOUR_OPTIONS.map(hours => <option key={hours} value={String(hours)}>{hours}h</option>)}
        </SelectField>
        <CloseButton label={`Remove meeting ${index + 1}`} className="time-meeting-remove" onClick={() => change(rows.filter(entry => entry.id !== row.id))} />
      </fieldset>)}</div>

      </div>
      <div className="time-panel-controls">
      <TimeRatio seconds={saved?.seconds || 0} totalSeconds={draftSeconds} />
      <TimeButton type="submit" disabled={busy || !member || !valid || !showSave}>{busy ? 'Submitting…' : saved && !dirty.current ? 'Hours submitted' : saved ? 'Save changes' : 'Submit hours'}</TimeButton>
      {error && <p className="time-error" role="alert">{error}</p>}
      {message && <p className="time-panel-note" role="status">{message}</p>}
      </div>
    </form>
  </TimePanel>;
}
