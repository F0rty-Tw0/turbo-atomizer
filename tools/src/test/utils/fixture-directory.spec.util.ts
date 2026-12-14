import { resolve } from 'node:path';

export const fixtureDirectory = (name: string): string => resolve(import.meta.dirname, '../fixtures', name);
