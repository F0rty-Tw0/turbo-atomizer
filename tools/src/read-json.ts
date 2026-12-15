import { readFileSync } from 'node:fs';

export const readJson = (path: string): unknown => {
  const text = readFileSync(path, 'utf8');
  const value: unknown = JSON.parse(text);

  return value;
};
