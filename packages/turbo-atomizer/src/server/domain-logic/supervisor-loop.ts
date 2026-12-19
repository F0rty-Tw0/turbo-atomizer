import type { Socket } from 'node:net';

import { startWebServers, stopWebServers } from './web-servers.ts';
import type { ServerMessage, SupervisorEffect, SupervisorEvent, SupervisorState } from '../common/server-protocol.type.ts';
import { INITIAL_SUPERVISOR_STATE, NONCE_TIMEOUT_MS, STARTING_INTERVAL_MS, STARTING_MESSAGE } from '../common/server.const.ts';
import type { RunningServer, SupervisorLoopOptions } from '../common/server.type.ts';
import { readNonce, sendMessage, sendProof } from '../data-access/rendezvous.socket.ts';
import { stopWithProcess } from '../data-access/server.process.ts';
import { proofOf } from '../utils/rendezvous-proof.util.ts';
import { reduceSupervisor } from '../utils/supervisor-state.util.ts';

const CONNECT: SupervisorEvent = { type: 'connect' };
const DISCONNECT: SupervisorEvent = { type: 'disconnect' };
const IDLE_TIMEOUT: SupervisorEvent = { type: 'idleTimeout' };
const SERVERS_EXITED: SupervisorEvent = { type: 'serversExited' };

const ignoreSocketError = (): void => undefined;

/**
 * Runs the effects `reduceSupervisor` returns against real sockets, timers and servers.
 * Every connected client is a lease; `done` settles once the supervisor has stopped its servers and dropped its clients.
 */
export class SupervisorLoop {
  public readonly done: Promise<void>;
  private readonly options: SupervisorLoopOptions;
  private readonly clients = new Set<Socket>();
  private readonly finish: () => void;
  private state: SupervisorState = INITIAL_SUPERVISOR_STATE;
  private isEnding = false;
  /** Every server that was spawned and not stopped yet, with the function that releases its guard. */
  private servers = new Map<RunningServer, () => void>();
  private stopping: Promise<void> = Promise.resolve();
  private idleTimer: NodeJS.Timeout | undefined;
  private heartbeat: NodeJS.Timeout | undefined;

  public constructor(options: SupervisorLoopOptions) {
    const { promise, resolve } = Promise.withResolvers<undefined>();

    this.options = options;
    this.done = promise;
    this.finish = (): void => resolve(undefined);
  }

  public readonly onConnection = (socket: Socket): void => {
    socket.on('error', ignoreSocketError);
    void this.admit(socket);
  };

  public start(): void {
    const failure = this.options.startupFailure;

    this.heartbeat = setInterval(this.onHeartbeat, STARTING_INTERVAL_MS);

    if (failure === undefined) return void this.startServers();

    this.dispatch({ type: 'serverFailed', message: failure, logTail: '' });
  }

  /**
   * For a signal, which stops the servers through their guards and then ends the process. Until then every waiting or new
   * client only hears `starting`; the end hangs up on it, and its task tries again. `done` need not settle for it.
   */
  public abandon(): void {
    this.isEnding = true;
    this.state = { ...this.state, phase: 'stopping', message: STARTING_MESSAGE };
  }

  /** Spec §7 handshake: no reply and no lease until the client's nonce arrives; the proof is then the first line it reads. */
  private async admit(socket: Socket): Promise<void> {
    const nonce = await readNonce(socket, NONCE_TIMEOUT_MS);
    const isStopped = this.state.phase === 'stopped';

    if (nonce === undefined || isStopped || socket.destroyed) return void socket.destroy();

    const proof = proofOf(this.options.token, nonce);

    sendProof(socket, proof);
    this.clients.add(socket);
    socket.once('close', (): void => {
      this.clients.delete(socket);
      this.dispatch(DISCONNECT);
    });
    this.dispatch(CONNECT, socket);
  }

  private readonly onHeartbeat = (): void => {
    const { phase } = this.state;
    const isWaiting = phase === 'starting' || phase === 'stopping';

    if (isWaiting) this.broadcast(STARTING_MESSAGE);
  };

  private dispatch(event: SupervisorEvent, client?: Socket): void {
    if (this.isEnding && event.type !== 'connect') return;

    const transition = reduceSupervisor(this.state, event);

    this.state = transition.state;

    for (const effect of transition.effects) this.apply(effect, client);
  }

  private apply(effect: SupervisorEffect, client: Socket | undefined): void {
    switch (effect.type) {
      case 'reply':
        if (client !== undefined) sendMessage(client, effect.message);

        return;
      case 'broadcast':
        return void this.broadcast(effect.message);
      case 'scheduleIdle':
        clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout((): void => this.dispatch(IDLE_TIMEOUT), this.options.idleMs);

        return;
      case 'cancelIdle':
        return void clearTimeout(this.idleTimer);
      case 'startServers':
        return void this.startServers();
      case 'stopServers':
        this.stopping = this.stopServers();

        return;
      case 'exit':
        return void this.exit();
    }
  }

  private broadcast(message: ServerMessage): void {
    for (const client of this.clients) sendMessage(client, message);
  }

  /** Without it, a supervisor that gets a signal would leave its servers running with nothing left to stop them. */
  private readonly guard = (server: RunningServer): void => {
    const release = stopWithProcess(server);

    this.servers.set(server, release);
  };

  private async startServers(): Promise<void> {
    const { configFile, log, packageDir, runner } = this.options;
    const outcome = await startWebServers({ configFile, log, onSpawn: this.guard, packageDir, runner });

    if (!outcome.ok) return void this.dispatch({ type: 'serverFailed', message: outcome.message, logTail: outcome.logTail });

    for (const server of outcome.servers) this.watchExit(server);

    this.dispatch({ type: 'serversReady', env: outcome.env });
  }

  /** A server that dies after `ready` fails the supervisor, so no later lease is handed a dead port; one being stopped is ignored. */
  private watchExit(server: RunningServer): void {
    const { child, fact } = server;

    const onClose = (code: number | null, signal: NodeJS.Signals | null): void => {
      const isCurrent = this.servers.has(server);

      if (!isCurrent) return;

      const byCode = `code ${String(code)}`;
      const bySignal = `signal ${String(signal)}`;
      const exit = signal === null ? byCode : bySignal;
      const message = `webServer "${fact.command}" exited with ${exit} after it was ready; see .atomizer/server.log`;

      this.dispatch({ type: 'serverFailed', message, logTail: '' });
    };

    const hasExited = child.exitCode !== null || child.signalCode !== null;

    if (hasExited) return void onClose(child.exitCode, child.signalCode);

    child.once('close', onClose);
  }

  private async stopServers(): Promise<void> {
    const servers = this.servers;
    const running = servers.keys();

    this.servers = new Map();

    try {
      await stopWebServers([...running]);
    } catch (error) {
      this.options.log.write(`[turbo-atomizer] stopping the web servers failed: ${String(error)}\n`);
    } finally {
      servers.forEach((release): void => release());
    }

    this.dispatch(SERVERS_EXITED);
  }

  private async exit(): Promise<void> {
    clearInterval(this.heartbeat);
    clearTimeout(this.idleTimer);
    await this.stopping;

    for (const client of this.clients) client.destroy();

    this.finish();
  }
}
