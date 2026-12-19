type SignalExit = {
  readonly code: number;
  readonly signal: NodeJS.Signals;
};

const SIGNAL_EXITS: SignalExit[] = [
  { code: 130, signal: 'SIGINT' },
  { code: 143, signal: 'SIGTERM' }
];

const isSignalListener = (listener: unknown): listener is NodeJS.SignalsListener => typeof listener === 'function';

/** Replaces every listener of `signal` with `handler`; returns "put them back". The signal always has a listener, so it never kills the process. */
const replaceListeners = (signal: NodeJS.Signals, handler: () => void): (() => void) => {
  const saved = process.rawListeners(signal).filter(isSignalListener);

  process.on(signal, handler);
  saved.forEach((listener): NodeJS.Process => process.removeListener(signal, listener));

  return (): void => {
    saved.forEach((listener): NodeJS.Process => process.on(signal, listener));
    process.removeListener(signal, handler);
  };
};

/**
 * On SIGINT or SIGTERM, runs `stop` once and then ends the process with the signal's exit code, also when `stop` fails.
 * The listeners from before are set aside: vitest's own ends the process about 1 ms after the signal, before a server has
 * stopped. Returns "put the listeners back".
 */
export const takeOverTermination = (stop: () => Promise<void>): (() => void) => {
  let isEnding = false;

  const end = async (code: number): Promise<void> => {
    if (isEnding) return;

    isEnding = true;
    await Promise.allSettled([stop()]);
    process.exit(code);
  };

  const restores = SIGNAL_EXITS.map(({ code, signal }) => replaceListeners(signal, (): void => void end(code)));

  return (): void => restores.forEach((restore): void => restore());
};
