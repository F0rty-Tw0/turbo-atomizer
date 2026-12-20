import { once } from 'node:events';
import type { Server } from 'node:net';
import { createServer } from 'node:net';

import { expect } from 'vitest';

import type { PortRange } from '../common/port-range.type.ts';
import { portRangeOfPath } from './port-range.spec.util.ts';

const randomPortIn = (range: PortRange): number => range.start + Math.floor(Math.random() * range.size);

/** Binds a random port in `range`, trying another one while the bind fails (EADDRINUSE). */
const listenOnFreePort = async (range: PortRange): Promise<Server> => {
  const server = createServer();

  server.listen(randomPortIn(range), '127.0.0.1');

  try {
    await once(server, 'listening');
  } catch {
    return listenOnFreePort(range);
  }

  return server;
};

const releasePort = async (server: Server): Promise<number> => {
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;

  server.close();
  await once(server, 'close');

  return port;
};

/** The ports of the spec file that runs now. Vitest sets its path while a test or a hook runs, so this is not read at import. */
export const currentPortRange = (): PortRange => {
  const { testPath } = expect.getState();

  if (testPath === undefined) throw new Error('The port range of a spec file is known only while a test or a hook runs');

  return portRangeOfPath(testPath);
};

/** `count` distinct free ports of the running spec file, bound and then released; all are held until each is allocated, so none repeats. */
export const freePorts = async (count: number): Promise<number[]> => {
  const range = currentPortRange();
  const servers = await Promise.all(Array.from({ length: count }, async (): Promise<Server> => listenOnFreePort(range)));

  return Promise.all(servers.map(releasePort));
};
