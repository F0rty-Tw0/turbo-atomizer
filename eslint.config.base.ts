import { defineConfig, globalIgnores } from 'eslint/config';

export const workspaceConfig = defineConfig([globalIgnores(['**/dist', '**/fixtures/**', '**/tmp/**'], 'workspace/ignores')]);
