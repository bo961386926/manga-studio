import type { ProjectState } from '../types';
export type ProjectUpdate = Partial<ProjectState> | ((previous: ProjectState) => ProjectState);
/** Keep imperative snapshots and React's next render on the same ordered state. */
export function commitProjectUpdate(
  ref: {current: ProjectState | null},
  publish: (next: ProjectState | null) => void,
  update: (previous: ProjectState | null) => ProjectState | null,
): ProjectState | null {
  const previous = ref.current;
  const next = update(previous);
  if (next !== previous) {
    ref.current = next;
    publish(next);
  }
  return next;
}
/** Bind async callbacks to the project that initiated them. */
export function updateForProject(projectId: string, update: ProjectUpdate) {
  return (previous: ProjectState | null): ProjectState | null => {
    if (!previous || previous.id !== projectId) return previous;
    return typeof update === 'function' ? update(previous) : { ...previous, ...update };
  };
}
