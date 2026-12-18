import { globalIgnores } from 'eslint/config';
import type { ConfigObject } from 'eslint/config';
import { recommended, vitest } from 'lint-suite/eslint';
import type { ConfigArray } from 'typescript-eslint';

const specRules: ConfigObject = {
  name: 'workspace/specs',
  files: ['**/*.spec.ts'],
  rules: {
    // Vitest's expect takes a failure message as its second argument.
    'vitest/valid-expect': ['error', { maxArgs: 2 }]
  }
};

export const workspaceConfig: ConfigArray = [
  ...recommended,
  ...vitest,
  globalIgnores(['**/dist', '**/fixtures/**', '**/tmp/**', '**/.turbo', '**/.vitest'], 'workspace/ignores'),
  specRules
];
