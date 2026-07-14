/** Returns a readable message from a thrown error, or the fallback. */
export function getCallableErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const message = String((err as { message: unknown }).message ?? '').trim();
    if (message) return message;
  }
  return fallback;
}
