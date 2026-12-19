import type { Runner } from '../../runner/common/runner.type.ts';
import {
  PLAYWRIGHT_MIN_VERSION,
  TURBO_MIN_VERSION,
  TURBO_UNTESTED_VERSION,
  VITEST_MIN_VERSION,
  VITEST_UNTESTED_VERSION
} from '../common/workspace.const.ts';
import type { PeerName, PeerVersionFinding, PeerVersionLevel } from '../common/workspace.type.ts';

type PeerRange = {
  readonly minimum: string;
  /** The first version outside the tested range; `undefined` when there is no upper limit. */
  readonly untested: string | undefined;
};

const PLAYWRIGHT_RANGE: PeerRange = { minimum: PLAYWRIGHT_MIN_VERSION, untested: undefined };

const TURBO_RANGE: PeerRange = { minimum: TURBO_MIN_VERSION, untested: TURBO_UNTESTED_VERSION };

const VITEST_RANGE: PeerRange = { minimum: VITEST_MIN_VERSION, untested: VITEST_UNTESTED_VERSION };

const PEER_RANGES: Record<PeerName, PeerRange> = {
  '@playwright/test': PLAYWRIGHT_RANGE,
  turbo: TURBO_RANGE,
  vitest: VITEST_RANGE
};

const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)/;

const versionParts = (version: string): number[] | undefined => {
  const match = VERSION_PATTERN.exec(version);

  if (match === null) return undefined;

  const parts = match.slice(1).map(Number);

  return parts;
};

const compareParts = (left: number[], right: number[]): number => {
  for (const [index, part] of left.entries()) {
    const difference = part - (right[index] ?? 0);

    if (difference !== 0) return difference;
  }

  return 0;
};

const finding = (peer: PeerName, version: string, message: string, level: PeerVersionLevel): PeerVersionFinding => {
  const result: PeerVersionFinding = { level, peer, version, message };

  return result;
};

const isBelow = (parts: number[], limit: string): boolean => {
  const limitParts = versionParts(limit) ?? [];

  return compareParts(parts, limitParts) < 0;
};

const rangeFindings = (peer: PeerName, version: string, parts: number[]): PeerVersionFinding[] => {
  const { minimum, untested } = PEER_RANGES[peer];
  const isBelowMinimum = isBelow(parts, minimum);

  if (isBelowMinimum) return [finding(peer, version, `${peer} ${version} is below the minimum ${minimum}; upgrade ${peer}.`, 'error')];

  if (untested === undefined) return [];

  const isTested = isBelow(parts, untested);

  if (isTested) return [];

  const message = `${peer} ${version} is outside the tested range >=${minimum} <${untested}; turbo-atomizer may not work with it.`;

  return [finding(peer, version, message, 'warning')];
};

const peerFindings = (peer: PeerName, version: string): PeerVersionFinding[] => {
  const parts = versionParts(version);

  if (parts === undefined) return [finding(peer, version, `${peer} version "${version}" is not a semver version.`, 'error')];

  return rangeFindings(peer, version, parts);
};

export const checkPlaywrightVersion = (version: string): PeerVersionFinding[] => peerFindings('@playwright/test', version);

export const checkVitestVersion = (version: string): PeerVersionFinding[] => peerFindings('vitest', version);

/** Checks the installed turbo and test tool versions against the peer ranges (init step 2, doctor). */
export const checkPeerVersions = (
  turbo: string,
  runnerVersion: string,
  runner: Pick<Runner, 'checkVersion'>
): PeerVersionFinding[] => {
  const turboResults = peerFindings('turbo', turbo);
  const runnerResults = runner.checkVersion(runnerVersion);

  return [...turboResults, ...runnerResults];
};
