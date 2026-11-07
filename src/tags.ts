export const GROUP_PREFIX = 'group:';

// Inputs are `unknown` because tags come straight from a user-editable .ipynb.
function stringTags(tags: unknown): string[] {
  return Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string') : [];
}

export function groupFromTags(tags: unknown): string | undefined {
  const tag = stringTags(tags).find(t => t.startsWith(GROUP_PREFIX) && t.length > GROUP_PREFIX.length);
  return tag?.slice(GROUP_PREFIX.length);
}

export function withGroup(tags: unknown, group: string | undefined): string[] {
  const kept = stringTags(tags).filter(t => !t.startsWith(GROUP_PREFIX));
  return group === undefined ? kept : [...kept, GROUP_PREFIX + group];
}

// Matches InputBoxOptions.validateInput: a message means invalid.
export function validateGroupName(name: string): string | undefined {
  if (name === '') return 'Group name cannot be empty';
  // nbformat forbids commas in tags; Jupyter front-ends reject whitespace.
  if (/[\s,]/.test(name)) return 'Group name cannot contain spaces or commas';
  return undefined;
}
