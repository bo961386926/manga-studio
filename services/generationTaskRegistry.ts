const activeTaskCounts = new Map<string, number>();

export function registerGenerationTask(taskId: string): () => void {
  activeTaskCounts.set(taskId, (activeTaskCounts.get(taskId) || 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = activeTaskCounts.get(taskId) || 0;
    if (count <= 1) activeTaskCounts.delete(taskId);
    else activeTaskCounts.set(taskId, count - 1);
  };
}

export function isGenerationTaskActive(taskId: string): boolean {
  return (activeTaskCounts.get(taskId) || 0) > 0;
}
