import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clientBoundaryConfig, clientProfiles } from '../tooling/config/client-boundaries.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const bin = resolve(root, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const contracts = JSON.parse(
  readFileSync(new URL('../tooling/config/client-peer-contracts.json', import.meta.url), 'utf8'),
);
const sliced = /^apps\/([^/]+)\/src\/(entities|features|widgets|views|pages|screens)\/([^/]+)\//;
const reasons = new Set([
  'verified-session',
  'workout-preference',
  'site-analytics',
  'verified-profile',
  'exercise-catalog',
]);
const retiredRootAliasApps = new Set(['athlete', 'website']);
const normalize = (path) => path.replaceAll('\\', '/');
const key = ({ from, to, kind }) => JSON.stringify([from, to, kind]);

export function validatePeerContracts(entries) {
  if (!Array.isArray(entries)) throw new Error('Invalid client peer contracts');
  const approved = new Map();
  for (const entry of entries) {
    const { from, to, kind, reason } = entry;
    const a = typeof from === 'string' && from.match(sliced);
    const b = typeof to === 'string' && to.match(sliced);
    if (
      !a ||
      !b ||
      a[1] !== b[1] ||
      a[2] !== b[2] ||
      a[3] === b[3] ||
      !['type', 'value'].includes(kind) ||
      !reasons.has(reason) ||
      approved.has(key(entry))
    ) {
      throw new Error('Invalid or duplicate client peer contract: ' + JSON.stringify(entry));
    }
    approved.set(key(entry), entry);
  }
  return approved;
}

export function inspectClientGraph(graph, config, app, approved) {
  if (
    !Array.isArray(graph?.modules) ||
    !Array.isArray(graph?.summary?.violations) ||
    !Number.isInteger(graph.summary.error) ||
    graph.summary.error < 0
  ) {
    throw new Error('Invalid client dependency graph');
  }
  const prefix = 'apps/' + app + '/src/';
  const owned = graph.modules.filter(({ source }) => normalize(source).startsWith(prefix));
  if (!owned.length) throw new Error('Empty client source graph: ' + app);
  const surfaces = config.forbidden
    .filter(({ name }) => name.endsWith('-public-entrypoint'))
    .map(({ to }) => new RegExp(to.path));
  const violations = graph.summary.violations
    .filter(({ rule }) => rule.severity === 'error')
    .map(({ from, to, rule }) => rule.name + ': ' + from + ' -> ' + to);
  if (violations.length !== graph.summary.error)
    throw new Error('Inconsistent client graph error summary');
  const seen = new Set();
  let edges = 0;
  for (const module of owned) {
    const from = normalize(module.source);
    const a = from.match(sliced);
    if (
      (a && !surfaces.some((surface) => surface.test(from))) ||
      (!a && /^apps\/[^/]+\/src\/(entities|features|widgets|views|pages|screens)\//.test(from))
    )
      violations.push('unregistered-slice: ' + from);
    if (!Array.isArray(module.dependencies)) throw new Error('Missing dependencies: ' + from);
    for (const edge of module.dependencies) {
      edges++;
      if (retiredRootAliasApps.has(app) && (edge.module === '@' || edge.module.startsWith('@/'))) {
        violations.push('retired-root-alias: ' + from + ' -> ' + edge.module);
      }
      const to = normalize(edge.resolved);
      const b = to.match(sliced);
      if (!a || !b || a[1] !== b[1] || a[2] !== b[2] || a[3] === b[3]) continue;
      const kind = edge.dependencyTypes.includes('type-only') ? 'type' : 'value';
      const record = key({ from, to, kind });
      if (approved.has(record)) seen.add(record);
      else violations.push('unapproved-peer: ' + from + ' -> ' + to + ' (' + kind + ')');
    }
  }
  return { modules: owned.length, edges, seen, violations: [...new Set(violations)].sort() };
}

export function cruiseClient(rootDirectory, config, app) {
  if (!existsSync(join(rootDirectory, 'apps', app, 'src')))
    throw new Error('Missing client source: ' + app);
  const temporary = mkdtempSync(join(tmpdir(), 'ovranto-client-boundaries-'));
  try {
    const file = join(temporary, 'config.cjs');
    writeFileSync(file, 'module.exports = ' + JSON.stringify(config));
    const result = spawnSync(
      process.execPath,
      [bin, '--config', file, '--output-type', 'json', 'apps/' + app + '/src'],
      {
        cwd: rootDirectory,
        encoding: 'utf8',
        timeout: 120_000,
        maxBuffer: 32 * 1024 * 1024,
        shell: false,
      },
    );
    if (result.error) throw result.error;
    if (result.status !== 0 && result.status !== 1)
      throw new Error('dependency-cruiser failed: ' + (result.stderr || result.stdout));
    const graph = JSON.parse(result.stdout);
    // The JSON reporter intentionally exits zero even for rule violations.
    // The validated summary, not its exit status, drives the architecture gate.
    if (result.status === 1 && !(graph.summary?.error > 0))
      throw new Error('Inconsistent dependency-cruiser exit status');
    return graph;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

// A removed edge must remove its exception, so the list cannot silently grow.
export function stalePeerContracts(approved, seen) {
  return [...approved]
    .filter(([record]) => !seen.has(record))
    .map(
      ([, entry]) =>
        'stale-peer-contract: ' + entry.from + ' -> ' + entry.to + ' (' + entry.kind + ')',
    );
}

export function checkClientBoundaries(rootDirectory = root) {
  const approved = validatePeerContracts(contracts);
  const seen = new Set();
  const errors = [];
  const metrics = [];
  for (const { app, runtime } of clientProfiles) {
    const config = clientBoundaryConfig(app, runtime);
    const graph = cruiseClient(rootDirectory, config, app);
    const report = inspectClientGraph(graph, config, app, approved);
    for (const record of report.seen) seen.add(record);
    errors.push(...report.violations.map((violation) => app + '/' + runtime + ': ' + violation));
    metrics.push({
      app,
      runtime,
      modules: report.modules,
      edges: report.edges,
      peer: report.seen.size,
      errors: report.violations.length,
    });
  }
  errors.push(...stalePeerContracts(approved, seen));
  return { metrics, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { metrics, errors } = checkClientBoundaries();
    console.table(metrics);
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else
      console.log(
        'Client public entrypoints, layer direction, cycles, resolution and peer ratchet: OK',
      );
  } catch (error) {
    console.error('[architecture:cruise:clients]', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
