'use client';

import { useState } from 'react';
import { durationLabel } from './trackingModel.mjs';
import TimePanel from './TimePanel';
import TimeButton from '../ui/TimeButton';
import FormField from '../ui/FormField';
import SelectField from '../ui/SelectField';
import { continuousTimeSessions } from './timeSessions.mjs';

export default function UnloggedTimeList({ tracker, tasks, fragments }) {
  const [selected, setSelected] = useState([]);
  const [taskId, setTaskId] = useState('');
  const sessions = continuousTimeSessions(fragments);
  const disabled = !tracker.owner || tracker.busy;
  const stopped = tracker.journal.automaticPaused;
  const status = stopped ? 'Stopped' : !tracker.owner ? 'Another tab' : tracker.journal.focus?.status === 'running' ? 'Focus is running' : 'Recording';
  const chosen = fragments.filter(fragment => selected.includes(fragment.id));
  const seconds = chosen.reduce((sum, fragment) => sum + fragment.seconds, 0);
  const incompatible = chosen.some(fragment => fragment.taskId && fragment.taskId !== taskId);
  const time = value => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = value => {
    const date = new Date(value), today = new Date(tracker.now);
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
    return date.toDateString() === today.toDateString() ? 'Today' : date.toDateString() === yesterday.toDateString() ? 'Yesterday' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  async function logSelected() {
    tracker.checkpoint();
    if (await tracker.log(chosen.map(fragment => fragment.id), taskId)) setSelected([]);
  }
  return <TimePanel anchor="unlogged-time" label="Unlogged hours" title="Unlogged hours" status={status}
    active={tracker.owner && !stopped && tracker.journal.focus?.status !== 'running'}
    statusAction={() => tracker.setAutomaticRecording(Boolean(stopped))}
    statusActionLabel={stopped ? 'Start automatic recording' : 'Pause automatic recording'} statusDisabled={disabled}
    className="time-pending-panel">
    <div className="time-pending-list time-unlogged-sessions" role="group" aria-label="Unlogged time blocks">
      {sessions.length ? sessions.map(session => {
        const ids = session.fragments.map(fragment => fragment.id);
        const checked = ids.every(id => selected.includes(id));
        return <label className="time-pending-row" key={session.id}>
          <input type="checkbox" checked={checked} disabled={disabled} aria-label={`Select ${day(session.start)}, ${time(session.start)} to ${time(session.end)}`} onChange={event => setSelected(previous => event.target.checked ? [...new Set([...previous, ...ids])] : previous.filter(id => !ids.includes(id)))} />
          <span><strong>{time(session.start)} – {time(session.end)}</strong><small>{day(session.start)}{day(session.start) !== day(session.end) ? ` – ${day(session.end)}` : ''}{session.taskId ? ` / ${tasks.find(task => task.id === session.taskId)?.data?.title || 'Focus session'}` : ''}</small></span>
          <span>{durationLabel(session.seconds)}</span>
        </label>;
      }) : <p className="time-panel-note">No unlogged time yet.</p>}
    </div>
    <div className="time-panel-controls">
      <FormField label="Task"><SelectField aria-label="Log selected time to task" value={taskId} onChange={event => setTaskId(event.target.value)} disabled={disabled}>
        <option value="">Choose a task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.data?.title}</option>)}
      </SelectField></FormField>
      {incompatible && <p className="time-error" role="alert">Focus time must stay with its original task.</p>}
      <TimeButton disabled={disabled || !chosen.length || chosen.length > 100 || !taskId || incompatible} onClick={logSelected}>{tracker.busy ? 'Saving…' : chosen.length ? `Log ${durationLabel(seconds)}` : 'Select time to log'}</TimeButton>
    </div>
  </TimePanel>;
}
