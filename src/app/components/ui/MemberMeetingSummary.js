import { meetingProjectTotals, meetingTimeSeconds } from '../time/weeklyTime.mjs';
import { durationLabel } from '../time/trackingModel.mjs';
import TaskClockIcon from './TaskClockIcon';
import MetadataPill from './MetadataPill';

/** Submitted weekly meetings are a compact part of each person's task overview. */
export default function MemberMeetingSummary({ member, week, projects = [] }) {
  const total = meetingTimeSeconds(member.data, week);
  if (!total) return null;
  const groups = meetingProjectTotals(member.data, week);
  return <section className="member-meeting-summary" aria-label={`${member.data?.name || 'Member'} meeting time`}>
    <div className="member-meeting-heading"><TaskClockIcon /><span>Meetings</span><strong>{durationLabel(total)}</strong></div>
    <ul className="member-meeting-projects">{groups.map(group => {
      const name = group.projectId ? projects.find(project => project.id === group.projectId)?.data?.name || 'Unavailable project' : 'Unassigned project';
      return <li key={group.projectId || 'unassigned'}><MetadataPill tone="project"><span>{name}</span><strong>{durationLabel(group.seconds)}</strong></MetadataPill></li>;
    })}</ul>
  </section>;
}
