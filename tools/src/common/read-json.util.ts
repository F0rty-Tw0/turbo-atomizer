import { readFileSync } from 'node:fs';

// The parsed value is not validated; callers read their own trusted workspace files.
const parseJson: <T>(text: string) => T = JSON.parse;

export const readJson = <T>(path: string): T => parseJson<T>(readFileSync(path, 'utf8'));
