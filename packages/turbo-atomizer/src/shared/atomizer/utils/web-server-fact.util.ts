import type { RegexFact, WaitFact, WebServerFact } from '../common/atomizer.type.ts';
import type { WebServerOptions } from '../common/web-server.type.ts';

const toRegexFact = (pattern: RegExp | undefined): RegexFact | undefined => {
  if (pattern === undefined) return undefined;

  const fact: RegexFact = { flags: pattern.flags, source: pattern.source };

  return fact;
};

const toWaitFact = (wait: WebServerOptions['wait']): WaitFact | undefined => {
  if (wait === undefined) return undefined;

  const stderr = toRegexFact(wait.stderr);
  const stdout = toRegexFact(wait.stdout);
  const fact: WaitFact = { stderr, stdout };

  return fact;
};

/** The server in a form that survives JSON: each `wait` pattern becomes its source and flags. */
export const toWebServerFact = (server: WebServerOptions): WebServerFact => {
  const wait = toWaitFact(server.wait);
  const fact: WebServerFact = {
    command: server.command,
    cwd: server.cwd,
    env: server.env,
    gracefulShutdown: server.gracefulShutdown,
    ignoreHTTPSErrors: server.ignoreHTTPSErrors,
    port: server.port,
    timeout: server.timeout,
    url: server.url,
    wait
  };

  return fact;
};
