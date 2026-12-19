import type { SpecFile } from '../../playwright/common/spec-listing.type.ts';
import type { VitestSpecification } from '../common/vitest-list.type.ts';

type FileProjects = [string, string[]];

/** Vitest's pool for `typecheck` files, which run no test code. */
const TYPECHECK_POOL = 'typescript';

/** False for what turbo-atomizer does not run: `typecheck` files and browser projects. */
export const isNodeSpecification = (specification: VitestSpecification): boolean => {
  if (specification.pool === TYPECHECK_POOL) return false;

  return !specification.project.isBrowserEnabled();
};

const byPath = (left: SpecFile, right: SpecFile): number => {
  if (left.absPath < right.absPath) return -1;

  return 1;
};

const toSpecFile = ([absPath, projects]: FileProjects): SpecFile => {
  const file: SpecFile = { absPath, projects: projects.sort() };

  return file;
};

/**
 * One entry per file, with the names of its projects. An unnamed project is `''`.
 * Files and names are sorted, because vitest globs the projects in parallel and returns them in any order.
 */
export const toSpecFiles = (specifications: VitestSpecification[]): SpecFile[] => {
  const projectsByPath = new Map<string, string[]>();

  for (const specification of specifications.filter(isNodeSpecification)) {
    const projects = projectsByPath.get(specification.moduleId) ?? [];

    projects.push(specification.project.name);
    projectsByPath.set(specification.moduleId, projects);
  }

  const files = Array.from(projectsByPath, toSpecFile);

  return files.sort(byPath);
};
