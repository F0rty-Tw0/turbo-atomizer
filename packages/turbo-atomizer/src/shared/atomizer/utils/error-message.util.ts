import { inspect } from 'node:util';

const reasonOf = (error: unknown): unknown => {
  if (typeof error !== 'object' || error === null) return error;

  return 'message' in error ? error.message : error;
};

/** The message of a caught value or of an error that went through JSON, without the `Error: ` that `String(error)` puts in front. */
export const errorMessageOf = (error: unknown): string => {
  const reason = reasonOf(error);

  if (typeof reason === 'string') return reason;

  // A rejection can carry any value; `inspect` also copes with one that refers to itself
  return inspect(reason);
};
