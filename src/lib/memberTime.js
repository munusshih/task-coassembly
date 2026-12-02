import { doc, runTransaction } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { meetingTimeBatch, validateLeave, leaveInRange } from '../app/components/time/weeklyTime.mjs';

async function editOwnMember(memberId, edit) {
  const user = auth?.currentUser;
  if (!user || !db || !memberId) throw new Error('Sign in before updating your time.');
  const ref = doc(db, 'members', memberId);
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists() || snapshot.data().authUid !== user.uid) throw new Error('Your signed-in member could not be verified.');
    return edit(transaction, ref, snapshot.data(), user.uid);
  });
}

export function saveMeetingTime(memberId, week, rows, expectedUpdatedAt = null) {
  const entry = meetingTimeBatch(week, rows);
  return editOwnMember(memberId, async (transaction, ref, member, uid) => {
    const previous = member.weeklyMeetingTime?.[week];
    if ((previous?.updatedAt || null) !== expectedUpdatedAt) {
      if (JSON.stringify(previous?.entries) === JSON.stringify(entry.entries)) return previous;
      throw new Error('Meeting time changed in another tab. Reload to see the latest entries before saving.');
    }
    const projects = await Promise.all([...new Set(entry.entries.map(row => row.projectId))].map(id => transaction.get(doc(db, 'projects', id))));
    if (projects.some(project => !project.exists())) throw new Error('A selected project no longer exists. Choose another project.');
    const saved = { ...entry, updatedAt: Date.now(), createdBy: uid };
    // Replace all entries together under a stable week key so retries cannot add hours twice.
    const update = { [`weeklyMeetingTime.${week}`]: saved };
    if (!member.meetingTimeTemplate?.sourceWeek || week >= member.meetingTimeTemplate.sourceWeek) {
      update.meetingTimeTemplate = { entries: entry.entries, sourceWeek: week, updatedAt: saved.updatedAt };
    }
    transaction.update(ref, update);
    transaction.set(doc(ref, 'timeEntries', `meeting-${week}`), { ...saved, memberId });
    return saved;
  });
}

export function addLeave(memberId, id, start, end) {
  const range = validateLeave(start, end);
  return editOwnMember(memberId, (transaction, ref, member, uid) => {
    const periods = member.leavePeriods || [];
    if (periods.some(period => period.id === id)) return;
    if (leaveInRange(periods, start, end).length) throw new Error('You already have leave in this date range.');
    transaction.update(ref, { leavePeriods: [...periods, { ...range, id, createdAt: Date.now(), createdBy: uid }] });
  });
}

export function cancelLeave(memberId, id) {
  return editOwnMember(memberId, (transaction, ref, member) => {
    transaction.update(ref, { leavePeriods: (member.leavePeriods || []).map(period => period.id === id ? { ...period, cancelled: true, cancelledAt: Date.now() } : period) });
  });
}
