type StopServers = () => Promise<void>;

/** Adds one `stop` to the takeover of this process; returns "leave it". */
type JoinTakeover = (stop: StopServers) => () => void;

type SignalTakeover = {
  readonly putBack: () => void;
  readonly setAside: () => void;
};

type SignalExit = {
  readonly code: number;
  readonly signal: NodeJS.Signals;
};

const SIGNAL_EXITS: SignalExit[] = [
  { code: 130, signal: 'SIGINT' },
  { code: 143, signal: 'SIGTERM' }
];

/**
 * Where the one takeover of this process is. vitest can load this module once per project, so a variable of the module
 * is not shared by every `takeOverTermination`; the global object is.
 */
const TAKEOVER_KEY = Symbol.for('turbo-atomizer.termination');

const isSignalListener = (listener: unknown): listener is NodeJS.SignalsListener => typeof listener === 'function';

const isJoinTakeover = (value: unknown): value is JoinTakeover => typeof value === 'function';

/**
 * From here until `putBack`, `signal` runs `handler`. `setAside` removes every other listener it has at that time.
 * The signal always has a listener, so it never kills the process.
 */
const takeOverSignal = (signal: NodeJS.Signals, handler: () => void): SignalTakeover => {
  const saved: NodeJS.SignalsListener[] = [];

  const setAside = (): void => {
    const raw = process.rawListeners(signal);
    const listeners = raw.filter(isSignalListener);
    const others = listeners.filter((listener): boolean => listener !== handler);

    others.forEach((listener): NodeJS.Process => process.removeListener(signal, listener));
    saved.push(...others);
  };

  const putBack = (): void => {
    saved.forEach((listener): NodeJS.Process => process.on(signal, listener));
    process.removeListener(signal, handler);
  };

  process.on(signal, handler);

  const takeover: SignalTakeover = { putBack, setAside };

  return takeover;
};

/** Calls every `stop` once and waits for all of them, also for one that is added while the others are still stopping. */
const stopAll = async (stops: Set<StopServers>): Promise<void> => {
  const called = new Set<StopServers>();
  let pending = [...stops];

  while (pending.length > 0) {
    await Promise.allSettled(pending.map(async (stop): Promise<void> => stop()));
    pending.forEach((stop): Set<StopServers> => called.add(stop));

    const current = [...stops];

    pending = current.filter((stop): boolean => !called.has(stop));
  }
};

const startTakeover = (): JoinTakeover => {
  const stops = new Set<StopServers>();
  let isEnding = false;

  const end = async (code: number): Promise<void> => {
    if (isEnding) return;

    isEnding = true;
    await stopAll(stops);
    process.exit(code);
  };

  const signals = SIGNAL_EXITS.map(({ code, signal }): SignalTakeover => takeOverSignal(signal, (): void => void end(code)));

  const join: JoinTakeover = (stop) => {
    // Two takeovers may pass the same function, and each has to be restored
    const ownStop: StopServers = async () => stop();

    signals.forEach(({ setAside }): void => setAside());
    stops.add(ownStop);

    return (): void => {
      const hasLeft = stops.delete(ownStop);

      if (!hasLeft || stops.size > 0) return;

      Reflect.deleteProperty(globalThis, TAKEOVER_KEY);
      signals.forEach(({ putBack }): void => putBack());
    };
  };

  Reflect.set(globalThis, TAKEOVER_KEY, join);

  return join;
};

const activeTakeover = (): JoinTakeover => {
  const active: unknown = Reflect.get(globalThis, TAKEOVER_KEY);

  if (isJoinTakeover(active)) return active;

  return startTakeover();
};

/**
 * On SIGINT or SIGTERM, runs `stop` once and then ends the process with the signal's exit code, also when `stop` fails.
 * The listeners from before are set aside: vitest's own ends the process about 1 ms after the signal, before a server has
 * stopped. All takeovers of the process that are still active share one signal: it runs the `stop` of each, then exits once.
 * Returns "restore"; the listeners are back after the last takeover is restored, in any order.
 */
export const takeOverTermination = (stop: StopServers): (() => void) => {
  const join = activeTakeover();

  return join(stop);
};
