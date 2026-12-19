/** The message of a caught value, without the `Error: ` that `String(error)` puts in front. */
export const errorMessageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message;

  return String(error);
};
