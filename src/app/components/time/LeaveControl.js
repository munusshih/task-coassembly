'use client';

import { useRef, useState } from 'react';
import { addLeave, cancelLeave } from '../../../lib/memberTime';
import { dateKey } from '../../lib/noteCalendar.mjs';
import { leaveInRange, validateLeave } from './weeklyTime.mjs';
import ModalShell from '../ui/ModalShell';
import TimeButton from '../ui/TimeButton';
import FormField from '../ui/FormField';
import InputField from '../ui/InputField';

const dateLabel = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function LeaveControl({ member }) {
  const [open, setOpen] = useState(false);
  const today = dateKey(new Date());
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const saving = useRef(false);
  const requestId = useRef(null);
  const periods = member?.data?.leavePeriods || [];
  const onLeave = leaveInRange(periods, today).length > 0;
  const upcoming = periods.filter(period => !period.cancelled && period.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  async function run(action, success) {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (failure) { setError(failure.message || 'Leave could not be saved. Try again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  function save(event) {
    event.preventDefault();
    try { validateLeave(start, end); }
    catch (failure) { setError(failure.message); return; }
    requestId.current ||= crypto.randomUUID();
    run(async () => { await addLeave(member.id, requestId.current, start, end); requestId.current = null; }, 'Leave saved. Your team can see your availability.');
  }
  return <>
    <TimeButton quiet disabled={!member} onClick={() => { setOpen(true); setError(''); setMessage(''); }}>{onLeave ? 'On leave (OOO)' : 'Set leave / OOO'}</TimeButton>
    {open && <ModalShell title="Leave / out of office" onClose={busy ? undefined : () => setOpen(false)} size="sm" className="time-leave-dialog">
      <p className="time-panel-note">Let your team know when you’re away. Leave dates include the first and last day. Leave does not add logged hours.</p>
      <form onSubmit={save} className="time-leave-form">
        <FormField label="First day"><InputField type="date" aria-label="First day of leave" value={start} required disabled={busy} onChange={event => { setStart(event.target.value); if (end < event.target.value) setEnd(event.target.value); requestId.current = null; setMessage(''); }} /></FormField>
        <FormField label="Last day"><InputField type="date" aria-label="Last day of leave" min={start} value={end} required disabled={busy} onChange={event => { setEnd(event.target.value); requestId.current = null; setMessage(''); }} /></FormField>
        <TimeButton type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save leave'}</TimeButton>
      </form>
      {error && <p className="time-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="time-leave-list"><h3>Current &amp; upcoming leave</h3>{upcoming.length ? upcoming.map(period => <div className="time-leave-row" key={period.id}><span><strong>On leave</strong><span>{dateLabel(period.start)} – {dateLabel(period.end)}</span></span><TimeButton quiet disabled={busy} onClick={() => run(() => cancelLeave(member.id, period.id), 'Leave cancelled.')}>Cancel leave</TimeButton></div>) : <p className="time-panel-note">No leave scheduled.</p>}</div>
    </ModalShell>}
  </>;
}
