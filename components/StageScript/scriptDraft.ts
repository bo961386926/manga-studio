import type { ProjectState } from '../../types';

export function saveScriptDraft(value: string, setLocal: (value: string) => void, updateProject: (update: Partial<ProjectState>) => void): void {
  setLocal(value);
  updateProject({ rawScript: value });
}
