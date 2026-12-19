import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { takeOverTermination } from './termination.process.ts';

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;
const EXITS = [
  ['SIGINT', 130],
  ['SIGTERM', 143]
] as const;

describe('FEATURE: termination process', (): void => {
  const exit = vi.fn<(code?: number | string | null) => never>();
  const sentinel = vi.fn<() => void>();
  const onceListener = vi.fn<() => void>();
  let restore: (() => void) | undefined;

  beforeEach((): void => {
    vi.spyOn(process, 'exit').mockImplementation(exit);
    restore = undefined;

    for (const signal of SIGNALS) {
      process.on(signal, sentinel);
      process.once(signal, onceListener);
    }
  });

  afterEach((): void => {
    restore?.();

    for (const signal of SIGNALS) {
      process.removeListener(signal, sentinel);
      process.removeListener(signal, onceListener);
    }

    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('GIVEN a takeover', (): void => {
    it.each(EXITS)(
      'WHEN %s arrives twice THEN it stops once, exits %i after that, and skips older listeners',
      async (signal, code): Promise<void> => {
        const stopping = Promise.withResolvers<undefined>();
        const stop = vi.fn(async (): Promise<void> => stopping.promise);

        restore = takeOverTermination(stop);
        process.emit(signal);
        process.emit(signal);

        const exitsWhileStopping = exit.mock.calls.length;

        stopping.resolve(undefined);
        await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(code));

        expect(exitsWhileStopping).toBe(0);
        expect(stop).toHaveBeenCalledOnce();
        expect(sentinel).not.toHaveBeenCalled();
        expect(onceListener).not.toHaveBeenCalled();
      }
    );

    it('WHEN SIGTERM follows SIGINT THEN it stops once and exits with the code of the first', async (): Promise<void> => {
      const stop = vi.fn(async (): Promise<void> => Promise.resolve());

      restore = takeOverTermination(stop);
      process.emit('SIGINT');
      process.emit('SIGTERM');
      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(130));

      expect(stop).toHaveBeenCalledOnce();
    });

    it('WHEN stopping fails THEN it still exits with the code of the signal', async (): Promise<void> => {
      restore = takeOverTermination(async (): Promise<void> => Promise.reject(new Error('cannot stop')));
      process.emit('SIGTERM');

      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(143));
    });

    it('WHEN it is restored THEN both signals have exactly the listeners from before', (): void => {
      const before = SIGNALS.map((signal) => process.rawListeners(signal));

      restore = takeOverTermination(async (): Promise<void> => Promise.resolve());

      const duringCounts = SIGNALS.map((signal): number => process.listenerCount(signal));

      restore();
      restore = undefined;

      const after = SIGNALS.map((signal) => process.rawListeners(signal));

      expect(duringCounts).toStrictEqual([1, 1]);
      expect(after).toStrictEqual(before);
    });

    it('WHEN a listener is added during it THEN that listener survives the restore', (): void => {
      const late = vi.fn<() => void>();

      restore = takeOverTermination(async (): Promise<void> => Promise.resolve());
      process.on('SIGINT', late);
      restore();
      restore = undefined;

      const listeners = process.listeners('SIGINT');

      process.removeListener('SIGINT', late);

      expect(listeners).toContain(late);
    });
  });
});
