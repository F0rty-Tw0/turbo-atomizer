import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { PortRange } from '../common/port-range.type.ts';

const PACKAGE_DIR = join(import.meta.dirname, '../../..');

/** The folders that hold the specs of this package; their subfolders are not read. */
const SPEC_FOLDERS = ['src', 'src/test/utils'];

const SPEC_SUFFIX = '.spec.ts';

/** Ports come from 20000–31999, below Linux's ephemeral range (32768+), so no outgoing socket or `listen(0)` takes one between release and the fixture server's bind. */
const PORTS_START = 20_000;

const PORT_COUNT = 12_000;

const specsIn = (folder: string): string[] => {
  const names = readdirSync(join(PACKAGE_DIR, folder)).filter((name): boolean => name.endsWith(SPEC_SUFFIX));

  return names.map((name): string => `${folder}/${name}`);
};

/** Every spec file of this package, relative to it, with `/`, sorted. */
export const e2eSpecFiles = (): string[] => SPEC_FOLDERS.flatMap(specsIn).sort();

/** The ports of `specFile` alone: an equal part of the range for each of `specFiles`, so specs that run at the same time never share one. */
export const portRangeOf = (specFiles: string[], specFile: string): PortRange => {
  const path = specFile.replaceAll('\\', '/');
  const sorted = specFiles.toSorted();
  const index = sorted.indexOf(path);

  if (index === -1) throw new Error(`${path} is not one of the e2e spec files: ${specFiles.join(', ')}`);

  const size = Math.floor(PORT_COUNT / specFiles.length);
  const range: PortRange = { size, start: PORTS_START + index * size };

  return range;
};

/** The ports of the spec file at `testPath`, an absolute path. */
export const portRangeOfPath = (testPath: string): PortRange => portRangeOf(e2eSpecFiles(), relative(PACKAGE_DIR, testPath));
