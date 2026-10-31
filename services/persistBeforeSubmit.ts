/** A failed durable write must prevent submission of an untraceable task. */
export async function persistBeforeSubmit<T>(persist: () => Promise<void>, submit: () => Promise<T>): Promise<T> {
  await persist();
  return submit();
}
