type GracefulShutdownOptions = {
  readonly signal: 'SIGINT' | 'SIGTERM';
  readonly timeout: number;
};

type WaitOptions = {
  readonly stderr?: RegExp | undefined;
  readonly stdout?: RegExp | undefined;
};

/** Playwright's `webServer` fields, declared here so that a vitest package does not need `@playwright/test`. */
export type WebServerOptions = {
  /** Shell command that starts the server. */
  readonly command: string;
  /** Working directory of the command, from the folder of the config file. Default: that folder. */
  readonly cwd?: string | undefined;
  /** Added to the environment of the vitest process. */
  readonly env?: Record<string, string> | undefined;
  /** How to stop the server before it is killed. Default: `SIGTERM`, then 5 seconds. Windows always kills it. */
  readonly gracefulShutdown?: GracefulShutdownOptions | undefined;
  readonly ignoreHTTPSErrors?: boolean | undefined;
  /** The server is ready when this port accepts connections. */
  readonly port?: number | undefined;
  /** Use a server that already answers on `url` or `port` instead of failing. File tasks always do. */
  readonly reuseExistingServer?: boolean | undefined;
  /** Milliseconds to wait until the server is ready. Default: 60000. */
  readonly timeout?: number | undefined;
  /** The server is ready when this url answers. */
  readonly url?: string | undefined;
  /** The server is ready when its output matches. Named groups reach the tests as upper-cased environment variables. */
  readonly wait?: WaitOptions | undefined;
};

export type AtomizerOptions = {
  /** One server or several; several start in order, each after the one before it is ready. */
  readonly webServer?: WebServerOptions | WebServerOptions[] | undefined;
};
