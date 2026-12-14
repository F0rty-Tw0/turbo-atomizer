export const soleReleaseProject = (packages: string[]): string => {
  const [project] = packages;
  const isSole = packages.length === 1;

  if (!isSole || project === undefined) throw new Error(`Release expects exactly one public package, got ${packages.length}.`);

  return project;
};
