import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { createOutbox } from "./outbox";

const offline = () => new TypeError("Failed to fetch");
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A server that answers each send with the next outcome, and takes the batch when there are none left. */
function setup(...outcomes: (Error | null)[]) {
  const received: string[] = [];
  const send = vi.fn(async (batch: string) => {
    const error = outcomes.shift();
    if (error) throw error;
    received.push(batch);
  });
  const onRefused = vi.fn();
  return { outbox: createOutbox(send, onRefused), send, onRefused, received };
}

describe("an outbox keeps the answers that did not get through", () => {
  it("sends each batch when it arrives", async () => {
    const { outbox, received } = setup();
    outbox.add("a");
    await tick();
    expect([received, outbox.size]).toEqual([["a"], 0]);
  });

  it("without a connection it keeps them, and the next answer takes them all along, in order", async () => {
    const { outbox, received } = setup(offline(), offline());
    outbox.add("a");
    await tick();
    outbox.add("b");
    await tick();
    expect([received, outbox.size]).toEqual([[], 2]);
    outbox.add("c");
    await tick();
    expect([received, outbox.size]).toEqual([["a", "b", "c"], 0]);
  });

  it("without a connection it does not try the ones behind", async () => {
    const { outbox, send } = setup(offline(), offline());
    outbox.add("a");
    outbox.add("b");
    await tick();
    expect(send.mock.calls).toEqual([["a"]]);
  });

  it("a batch the server cannot take now does not hold back the others", async () => {
    const { outbox, received } = setup(new ApiError(500, "boom"));
    outbox.add("a");
    outbox.add("b");
    await tick();
    expect([received, outbox.size]).toEqual([["b"], 1]);
    await outbox.flush();
    expect([received, outbox.size]).toEqual([["b", "a"], 0]);
  });

  it("a batch the server will never take is dropped and reported", async () => {
    const { outbox, received, onRefused } = setup(new ApiError(422, "no such item"));
    outbox.add("a");
    outbox.add("b");
    await outbox.flush();
    expect([received, outbox.size]).toEqual([["b"], 0]);
    expect(onRefused).toHaveBeenCalledTimes(1);
  });

  it("flush waits for the batch on its way, then tries once more what stayed", async () => {
    let fail!: (e: Error) => void;
    const send = vi
      .fn<(batch: string) => Promise<unknown>>()
      .mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }))
      .mockResolvedValue(undefined);
    const outbox = createOutbox(send, () => undefined);
    outbox.add("a");
    const flushed = outbox.flush();
    await tick();
    expect(send).toHaveBeenCalledTimes(1); // one at a time: the same batch is not sent twice at once
    fail(offline());
    await flushed;
    expect([send.mock.calls, outbox.size]).toEqual([[["a"], ["a"]], 0]);
  });
});
