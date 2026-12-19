import type { WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';

/** What the readiness probe asks, worded for messages; undefined when there is nothing to probe. The url wins, as in `probeServer`. */
export const probeTargetOf = (fact: WebServerFact): string | undefined => {
  if (fact.url !== undefined) return fact.url;

  if (fact.port !== undefined) return `port ${String(fact.port)}`;

  return undefined;
};
