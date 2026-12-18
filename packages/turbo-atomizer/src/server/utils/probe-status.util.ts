/** Which HTTP statuses count as a running server: 200 to 403. */
export const isReadyStatus = (status: number): boolean => {
  return status >= 200 && status <= 403;
};
