import test from 'node:test';
import assert from 'node:assert/strict';
import { meetingTimeEntry, meetingTimeRows, meetingTimeBatch, meetingProjectTotals, meetingDraftForWeek, weeklyLoggedSeconds, meetingTimeSeconds, validateLeave, leaveInRange, weekEndDate } from '../src/app/components/time/weeklyTime.mjs';

const week = '2026-11-30';
test('weekly meeting revisions and retries replace a total without adding hours twice', () => {
  const member = { weeklyMeetingTime: {} };
  const tasks = [{ data: { trackedSeconds: 3600 } }, { data: { completed: true, timeUnits: 40 } }];
  for (const hours of [2, 2, 1.5]) {
    member.weeklyMeetingTime[week] = meetingTimeEntry(week, hours);
    assert.equal(weeklyLoggedSeconds(tasks, member, week), (1 + hours) * 3600);
  }
  member.weeklyMeetingTime[week] = meetingTimeEntry(week, 0);
  assert.equal(weeklyLoggedSeconds(tasks, member, week), 3600);
  assert.equal(meetingTimeSeconds(member, '2026-12-07'), 0);
});

test('meeting hours accept fractional hours and reject invalid or excessive totals and invalid weeks', () => {
  assert.equal(meetingTimeEntry(week, '0.25').seconds, 900);
  for (const hours of ['', null, undefined, -1, 169, Infinity, 'nope']) assert.throws(() => meetingTimeEntry(week, hours));
  for (const invalidWeek of ['2026-12-01', '2026-02-30', 'bad']) assert.throws(() => meetingTimeEntry(invalidWeek, 1));
});

test('leave includes both boundary days, spans weeks and years, and ignores cancelled periods', () => {
  const period = { ...validateLeave('2026-12-30', '2027-01-04'), id: 'leave' };
  assert.equal(leaveInRange([period], '2026-12-30').length, 1);
  assert.equal(leaveInRange([period], '2027-01-04').length, 1);
  assert.equal(leaveInRange([period], '2027-01-05').length, 0);
  assert.equal(leaveInRange([period], '2026-12-28', weekEndDate('2026-12-28')).length, 1);
  assert.equal(leaveInRange([{ ...period, cancelled: true }], '2027-01-01').length, 0);
  assert.equal(weekEndDate('2026-12-28'), '2027-01-03');
});

test('leave rejects reversed and impossible dates but supports a single day off', () => {
  assert.deepEqual(validateLeave('2026-11-30', '2026-11-30'), { start: '2026-11-30', end: '2026-11-30' });
  for (const [start, end] of [['2026-12-01', '2026-11-30'], ['2026-02-30', '2026-03-01'], ['', ''], ['bad', '2026-11-30']]) assert.throws(() => validateLeave(start, end));
});


test('multiple meetings preserve project attribution and replace the weekly aggregate on edits and retries', () => {
  const rows = [{ id: 'one', projectId: 'project-a', hours: '1.5' }, { id: 'two', projectId: 'project-b', hours: '0.5' }, { id: 'three', projectId: 'project-a', hours: '1' }];
  const saved = meetingTimeBatch(week, rows);
  assert.equal(saved.seconds, 10800);
  assert.deepEqual(saved.entries.map(entry => [entry.projectId, entry.seconds]), [['project-a', 5400], ['project-b', 1800], ['project-a', 3600]]);
  assert.deepEqual(meetingTimeBatch(week, meetingTimeRows(saved)), saved);
  const member = { weeklyMeetingTime: { [week]: saved } };
  member.weeklyMeetingTime[week] = meetingTimeBatch(week, rows.slice(1));
  assert.equal(weeklyLoggedSeconds([], member, week), 5400);
  member.weeklyMeetingTime[week] = meetingTimeBatch(week, rows.slice(1));
  assert.equal(weeklyLoggedSeconds([], member, week), 5400);
  member.weeklyMeetingTime[week] = meetingTimeBatch(week, []);
  assert.equal(weeklyLoggedSeconds([], member, week), 0);
});

test('every meeting requires a project, positive hours and a unique row, with a weekly cap', () => {
  const row = { id: 'one', projectId: 'project-a', hours: 1 };
  for (const rows of [[{ ...row, projectId: '' }], [{ ...row, hours: 0 }], [{ ...row, hours: '' }], [row, row], [{ ...row, hours: 100 }, { ...row, id: 'two', hours: 100 }]]) assert.throws(() => meetingTimeBatch(week, rows));
});

test('legacy meeting hours remain visible and must be assigned before migration', () => {
  const legacy = meetingTimeEntry(week, 2);
  const rows = meetingTimeRows(legacy);
  assert.equal(rows[0].hours, '2');
  assert.throws(() => meetingTimeBatch(week, rows), /project/);
  assert.equal(meetingTimeBatch(week, [{ ...rows[0], projectId: 'project-a' }]).seconds, legacy.seconds);
});


test('a new week reuses the saved meeting pattern but counts no hours until submission', () => {
  const saved = meetingTimeBatch(week, [{ id: 'regular', projectId: 'project-a', hours: '1.5' }]);
  const member = { weeklyMeetingTime: { [week]: saved }, meetingTimeTemplate: { entries: saved.entries, sourceWeek: week } };
  const nextWeek = '2026-12-07';
  const draft = meetingDraftForWeek(member, nextWeek);
  assert.deepEqual(draft, [{ id: 'regular', projectId: 'project-a', hours: '1.5' }]);
  assert.equal(weeklyLoggedSeconds([], member, nextWeek), 0);
  member.weeklyMeetingTime[nextWeek] = meetingTimeBatch(nextWeek, draft);
  assert.equal(weeklyLoggedSeconds([], member, nextWeek), 5400);
  assert.equal(member.weeklyMeetingTime[week].seconds, 5400);
});

test('weekly records override defaults, including an explicitly empty week', () => {
  const template = meetingTimeBatch(week, [{ id: 'regular', projectId: 'project-a', hours: '2' }]);
  const nextWeek = '2026-12-07';
  const member = { meetingTimeTemplate: { entries: template.entries, sourceWeek: week }, weeklyMeetingTime: { [nextWeek]: meetingTimeBatch(nextWeek, []) } };
  assert.deepEqual(meetingDraftForWeek(member, nextWeek), []);
});

test('existing history supplies weekly defaults without pulling future meetings into earlier weeks', () => {
  const saved = meetingTimeBatch(week, [{ id: 'regular', projectId: 'project-a', hours: '1' }]);
  const future = meetingTimeBatch('2026-12-14', [{ id: 'other', projectId: 'project-b', hours: '3' }]);
  const member = { weeklyMeetingTime: { [week]: saved, '2026-12-14': future }, meetingTimeTemplate: { entries: future.entries, sourceWeek: '2026-12-14' } };
  assert.deepEqual(meetingDraftForWeek(member, '2026-12-07'), meetingTimeRows(saved));
  assert.deepEqual(meetingDraftForWeek(member, '2026-11-23'), []);
});


test('person meeting summaries group repeated projects within the selected week without changing logged totals', () => {
  const saved = meetingTimeBatch(week, [{ id: 'one', projectId: 'a', hours: '1' }, { id: 'two', projectId: 'b', hours: '0.5' }, { id: 'three', projectId: 'a', hours: '0.25' }]);
  const member = { weeklyMeetingTime: { [week]: saved } };
  assert.deepEqual(meetingProjectTotals(member, week), [{ projectId: 'a', seconds: 4500 }, { projectId: 'b', seconds: 1800 }]);
  assert.equal(meetingProjectTotals(member, week).reduce((sum, group) => sum + group.seconds, 0), meetingTimeSeconds(member, week));
  assert.deepEqual(meetingProjectTotals(member, '2026-12-07'), []);
  assert.deepEqual(meetingProjectTotals({ weeklyMeetingTime: { [week]: meetingTimeEntry(week, 2) } }, week), [{ projectId: '', seconds: 7200 }]);
});
