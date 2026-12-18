import type { SelectedCount, ZeroTestVerdict } from '../common/exec.type.ts';

/** Guards against caching a false green: zero selected tests is `empty` unless the user passed a filter. */
export const zeroTestVerdict = (count: SelectedCount | undefined, hasFilter: boolean): ZeroTestVerdict => {
  if (count === undefined) return 'missing';

  if (count.selected > 0) return 'ok';

  if (hasFilter) return 'ok';

  return 'empty';
};
