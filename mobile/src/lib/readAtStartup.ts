// Wait for one complete startup read. A timeout ends this attempt only.
// The store is untouched. Its eventual result cannot win a later retry.
export async function readAtStartup<T>(pending: Promise<T>, waitMs = 12_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Reading saved sign-in took too long")), waitMs);
  });
  try {
    return await Promise.race([pending, expired]);
  } finally {
    clearTimeout(timer);
  }
}
