import type { ServerMessage, SupervisorState } from './server-protocol.type.ts';
import type { GracefulShutdown, LaunchOptions } from './server.type.ts';

/** Delays before the first server probes; later ones wait `PROBE_STEADY_MS`. */
export const PROBE_BACKOFF_MS: number[] = [100, 250, 500];

export const PROBE_STEADY_MS = 1000;

export const STARTING_MESSAGE: ServerMessage = { state: 'starting' };

export const INITIAL_SUPERVISOR_STATE: SupervisorState = { phase: 'starting', leases: 0, message: STARTING_MESSAGE };

/** Playwright's defaults for a webServer process (`runner/index.js` DEFAULT_ENVIRONMENT_VARIABLES). */
export const SERVER_DEFAULT_ENV: Record<string, string> = { BROWSER: 'none', ['DEBUG_COLORS']: '1', ['FORCE_COLOR']: '1' };

export const DEFAULT_SERVER_TIMEOUT_MS = 60_000;

export const DEFAULT_GRACEFUL_SHUTDOWN: GracefulShutdown = { signal: 'SIGTERM', timeout: 5000 };

/** How long an exiting process waits for `taskkill`, per server; a `taskkill` that hangs must not keep it from ending. */
export const EXIT_TASKKILL_TIMEOUT_MS = 5000;

/** For servers shared between file tasks. */
export const DEFAULT_LAUNCH_OPTIONS: LaunchOptions = { allowUnprobed: false, reuseExisting: true };

export const LOG_TAIL_LINES = 50;

/** How often the supervisor tells waiting file tasks that the servers are still starting. */
export const STARTING_INTERVAL_MS = 5000;

/** A file task gives up when the supervisor sends nothing for this long. */
export const CLIENT_SILENCE_MS = 30_000;

/** How long a file task tries to reach a supervisor before it fails. */
export const SUPERVISOR_CONNECT_MS = 10_000;

export const SUPERVISOR_RESPAWN_MS = 2000;

export const SUPERVISOR_SPAWNS = 3;

export const LEASE_ATTEMPTS = 3;

export const PROBE_REQUEST_TIMEOUT_MS = 5000;

export const MAX_PROBE_REDIRECTS = 10;

export const SERVER_LOG_FILE = 'server.log';

export const RENDEZVOUS_TOKEN_FILE = 'turbo-atomizer.token';

export const RENDEZVOUS_TOKEN_BYTES = 16;

export const RENDEZVOUS_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export const NONCE_BYTES = 16;

export const NONCE_TIMEOUT_MS = 5000;

export const MAX_NONCE_LINE_LENGTH = 256;

/** Marks the short-lived Windows launcher run of the supervisor entry, which only spawns the real supervisor and exits. */
export const SUPERVISOR_SPAWN_FLAG = '--spawn';
