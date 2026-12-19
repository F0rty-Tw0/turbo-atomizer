const hasMessage = (error: unknown): error is Pick<Error, 'message'> => {
  if (typeof error !== 'object' || error === null) return false;

  return 'message' in error && typeof error.message === 'string';
};

/** The message of a caught value or of an error that went through JSON, without the `Error: ` that `String(error)` puts in front. */
export const errorMessageOf = (error: unknown): string => {
  if (hasMessage(error)) return error.message;

  return String(error);
};
