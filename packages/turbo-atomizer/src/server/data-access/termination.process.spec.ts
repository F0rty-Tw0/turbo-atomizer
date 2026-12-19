import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { takeOverTermination } from './termination.process.ts';

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;
const EXITS = [
  ['SIGINT', 130],
  ['SIGTERM', 143]
] as const;

const nextTurn = async (): Promise<void> => new Promise((resolve): void => void setImmediate(resolve));

describe('FEATURE: termination process', (): void => {
  const exit = vi.fn<(code?: number | string | null) => never>();
  const sentinel = vi.fn<() => void>();
  const onceListener = vi.fn<() => void>();
  let restore: (() => void) | undefined;
  let restores: (() => void)[];

  beforeEach((): void => {
    vi.spyOn(process, 'exit').mockImplementation(exit);
    restore = undefined;
    restores = [];

    for (const signal of SIGNALS) {
      process.on(signal, sentinel);
      process.once(signal, onceListener);
    }
  });

  afterEach((): void => {
    restore?.();
    restores.forEach((restoreOne): void => restoreOne());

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

  describe('GIVEN two takeovers at once', (): void => {
    const inOrder = (both: (() => void)[]): (() => void)[] => both;
    const reversed = (both: (() => void)[]): (() => void)[] => both.toReversed();

    it('WHEN SIGINT arrives THEN both stop, and it exits once after the slower one', async (): Promise<void> => {
      const stopping = Promise.withResolvers<undefined>();
      const slow = vi.fn(async (): Promise<void> => stopping.promise);
      const quick = vi.fn(async (): Promise<void> => Promise.resolve());

      restores.push(takeOverTermination(slow), takeOverTermination(quick));
      process.emit('SIGINT');
      await nextTurn();

      const exitsWhileStopping = exit.mock.calls.length;

      stopping.resolve(undefined);
      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(130));

      expect(exitsWhileStopping).toBe(0);
      expect(slow).toHaveBeenCalledOnce();
      expect(quick).toHaveBeenCalledOnce();
    });

    it('WHEN they come from two copies of this module THEN one signal stops both and exits once', async (): Promise<void> => {
      const stop = vi.fn(async (): Promise<void> => Promise.resolve());
      const otherStop = vi.fn(async (): Promise<void> => Promise.resolve());

      vi.resetModules();

      const copy = await import('./termination.process.ts');

      restores.push(takeOverTermination(stop), copy.takeOverTermination(otherStop));
      process.emit('SIGTERM');
      await nextTurn();

      expect(copy.takeOverTermination).not.toBe(takeOverTermination);
      expect(stop).toHaveBeenCalledOnce();
      expect(otherStop).toHaveBeenCalledOnce();
      expect(exit).toHaveBeenCalledExactlyOnceWith(143);
    });

    it.each([
      ['first', inOrder],
      ['last', reversed]
    ])(
      'WHEN the %s one is restored first THEN the other still works, and after both the listeners are as before',
      async (_name, order) => {
        const before = SIGNALS.map((signal) => process.rawListeners(signal));
        const stops = [vi.fn(async (): Promise<void> => Promise.resolve()), vi.fn(async (): Promise<void> => Promise.resolve())];
        const [restoreOne, restoreOther] = order(stops.map(takeOverTermination));

        restoreOne?.();
        process.emit('SIGINT');
        await nextTurn();

        const stopCalls = stops.flatMap((stop): unknown[] => stop.mock.calls);
        const olderCalls = sentinel.mock.calls.length;

        restoreOther?.();

        const after = SIGNALS.map((signal) => process.rawListeners(signal));

        expect(stopCalls).toHaveLength(1);
        expect(olderCalls).toBe(0);
        expect(exit).toHaveBeenCalledExactlyOnceWith(130);
        expect(after).toStrictEqual(before);
      }
    );

    it('WHEN both have the same stop and one is restored THEN older listeners stay aside', (): void => {
      const stop = async (): Promise<void> => Promise.resolve();

      restores.push(takeOverTermination(stop), takeOverTermination(stop));
      restores[0]?.();

      const listeners = process.listeners('SIGINT');

      expect(listeners).not.toContain(sentinel);
    });

    it('WHEN a listener was added between them THEN the second sets it aside too, and it is back after both', (): void => {
      const between = vi.fn<() => void>();
      const before = process.listeners('SIGINT');

      restores.push(takeOverTermination(async (): Promise<void> => Promise.resolve()));
      process.on('SIGINT', between);
      restores.push(takeOverTermination(async (): Promise<void> => Promise.resolve()));

      const during = process.listeners('SIGINT');

      for (const restoreOne of restores) restoreOne();

      const after = process.listeners('SIGINT');

      process.removeListener('SIGINT', between);

      expect(during).not.toContain(between);
      expect(after).toStrictEqual([...before, between]);
    });

    it('WHEN the second one starts while a signal is stopping the first THEN it is stopped too before the exit', async (): Promise<void> => {
      const stopping = Promise.withResolvers<undefined>();
      const late = vi.fn(async (): Promise<void> => Promise.resolve());

      restores.push(takeOverTermination(async (): Promise<void> => stopping.promise));
      process.emit('SIGINT');
      restores.push(takeOverTermination(late));
      stopping.resolve(undefined);
      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(130));

      expect(late).toHaveBeenCalledOnce();
    });
  });
});
