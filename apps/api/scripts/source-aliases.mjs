// Source roots for the native API package imports. These paths exclude the
// source root itself so static checks can compare aliases and relative imports.
const aliasRoots = new Map([
  ['#src', ''],
  ['#interfaces', 'interfaces/'],
  ['#core', 'core/'],
  ['#common', 'common/'],
  ['#infra', 'infra/'],
  ['#prisma', 'infra/database/generated/prisma/'],
]);

export function sourceAliasPath(specifier) {
  const separator = specifier.indexOf('/');
  if (separator === -1) return null;
  const root = aliasRoots.get(specifier.slice(0, separator));
  return root === undefined ? null : root + specifier.slice(separator + 1);
}
