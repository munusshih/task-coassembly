import { planningProjectGroups, projectPriority } from '../projectPriority.mjs';

/** Categorized, priority-sorted project options shared by planning forms. */
export default function ProjectOptions({ projects = [] }) {
  return planningProjectGroups(projects).map(group => <optgroup key={group.key} label={group.label}>
    {group.projects.map(project => {
      const priority = projectPriority(project);
      return <option key={project.id} value={project.id}>{['Urgent', 'High'].includes(priority) ? `${priority}: ` : ''}{project.data?.name || project.id}</option>;
    })}
  </optgroup>);
}
