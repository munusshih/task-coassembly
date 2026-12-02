import TaskClockIcon from './TaskClockIcon';
import { durationLabel } from '../time/trackingModel.mjs';

/** Shared time comparison for task cards and weekly logging. */
export default function TimeRatio({ seconds, totalSeconds, valueLabel = 'logged', totalLabel = 'selected' }) {
  const value = seconds > 0 ? durationLabel(seconds) : '0m';
  const total = totalSeconds > 0 ? durationLabel(totalSeconds) : '0m';
  const description = `${value} ${valueLabel} / ${total} ${totalLabel}`;
  return <span className="member-week-time" aria-label={description} title={description}>
    {value}<TaskClockIcon /><span>/ {total}</span>
  </span>;
}
