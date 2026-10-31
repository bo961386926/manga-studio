/** Serialize writes to prevent a slow older request from overwriting a newer snapshot. */
export function createProjectSaveQueue<T, R>(write: (snapshot:T)=>Promise<R>) {
  let tail:Promise<unknown> = Promise.resolve();
  return (snapshot:T):Promise<R> => {
    const result=tail.then(()=>write(snapshot));
    tail=result.catch(()=>undefined);
    return result;
  };
}

/** Ignore an autosave callback whose snapshot was superseded before it ran. */
export async function saveIfCurrent<T, R>(snapshot: T, current: () => T | null, save: (snapshot: T) => Promise<R>): Promise<boolean> {
  if (current() !== snapshot) return false;
  await save(snapshot);
  return true;
}
