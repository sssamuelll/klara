import { ApiError } from "../api/client";

/**
 * Sends batches one at a time, in order, and keeps what did not get through for the next try: with the
 * next batch, or when someone asks with `flush`.
 */
export function createOutbox<T>(send: (batch: T) => Promise<unknown>, onRefused: () => void) {
  const waiting: T[] = [];
  let running: Promise<void> | null = null;

  const drain = async () => {
    let i = 0;
    while (i < waiting.length) {
      try {
        await send(waiting[i]);
      } catch (e) {
        if (!(e instanceof ApiError)) return; // no connection: the ones behind would fail too
        if (e.status !== 422) {
          i++; // the server may take it later, and meanwhile it holds nobody back
          continue;
        }
        onRefused(); // a 422 will be a 422 next time too
      }
      waiting.splice(i, 1);
    }
  };
  const run = () => (running ??= drain().finally(() => { running = null; }));

  return {
    add(batch: T) {
      waiting.push(batch);
      void run();
    },
    /** Waits for what is on its way, then tries once more what stayed. */
    async flush() {
      await running;
      await run();
    },
    get size() {
      return waiting.length;
    },
  };
}
