import { describe, expect, it } from 'vitest';

import { toSpecFiles } from './vitest-spec-files.util.ts';
import type { VitestProject, VitestSpecification } from '../common/vitest-list.type.ts';

const projectNamed = (name: string, isBrowser: boolean): VitestProject => {
  const project: VitestProject = { name, isBrowserEnabled: (): boolean => isBrowser };

  return project;
};

const NODE_PROJECT = projectNamed('node', false);

const specificationOf = (moduleId: string, project: VitestProject, pool = 'forks'): VitestSpecification => {
  const specification: VitestSpecification = { moduleId, pool, project };

  return specification;
};

describe('FEATURE: vitest spec files', (): void => {
  describe('GIVEN no specifications', (): void => {
    it('WHEN they are merged THEN there is no file', (): void => {
      const files = toSpecFiles([]);

      expect(files).toStrictEqual([]);
    });
  });

  describe('GIVEN one file in two projects and a file that sorts before it', (): void => {
    it('WHEN they are merged THEN each file is listed once, by path, with its projects sorted', (): void => {
      const other = projectNamed('other', false);

      const files = toSpecFiles([
        specificationOf('/p/b.spec.ts', other),
        specificationOf('/p/a.spec.ts', NODE_PROJECT),
        specificationOf('/p/b.spec.ts', NODE_PROJECT)
      ]);

      expect(files).toStrictEqual([
        { absPath: '/p/a.spec.ts', projects: ['node'] },
        { absPath: '/p/b.spec.ts', projects: ['node', 'other'] }
      ]);
    });
  });

  describe('GIVEN a file in a Node project and in a browser project', (): void => {
    it('WHEN they are merged THEN the browser project is left out', (): void => {
      const browser = projectNamed('chromium', true);

      const files = toSpecFiles([specificationOf('/p/a.spec.ts', NODE_PROJECT), specificationOf('/p/a.spec.ts', browser)]);

      expect(files).toStrictEqual([{ absPath: '/p/a.spec.ts', projects: ['node'] }]);
    });
  });

  describe('GIVEN a typecheck specification', (): void => {
    it('WHEN it is merged THEN the file is left out', (): void => {
      const files = toSpecFiles([specificationOf('/p/a.test-d.ts', NODE_PROJECT, 'typescript')]);

      expect(files).toStrictEqual([]);
    });
  });
});
