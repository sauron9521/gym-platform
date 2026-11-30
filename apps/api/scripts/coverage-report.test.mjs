import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import { renderCoverageSummary } from './coverage-report.mjs';

function entry(covered, total) {
  return Object.fromEntries(
    ['statements', 'branches', 'functions', 'lines'].map((metric) => [
      metric,
      { covered, total, pct: total ? (covered / total) * 100 : 100 },
    ]),
  );
}

describe('renderCoverageSummary', () => {
  it('aggregates covered/total counts across source files instead of averaging percentages', () => {
    const report = renderCoverageSummary({
      total: entry(17, 20),
      '/runner/src/core/auth/auth.service.ts': entry(1, 2),
      '/runner/src/core/auth/auth.store.ts': entry(9, 10),
      '/runner/src/core/workouts/workouts.service.ts': entry(7, 8),
      '/runner/src/core/training-programs/program.service.ts': entry(6, 8),
    });

    assert.match(report, /All measured source \| 85\.00% \|/);
    assert.match(report, /auth \| 83\.33% \| 83\.33%/);
    assert.match(report, /workouts \| 87\.50%/);
    assert.match(report, /training-programs \| 75\.00%/);
  });

  it('includes migrated adapters in their critical feature coverage totals', () => {
    const report = renderCoverageSummary({
      total: entry(14, 20),
      'src/core/authentication/auth.service.ts': entry(2, 4),
      '/runner/src/interfaces/admin/authentication/controllers/admin-auth.controller.ts': entry(
        4,
        4,
      ),
      'C:\\repo\\src\\api\\shared\\auth\\controllers\\auth.controller.ts': entry(2, 4),
      'src/interfaces/admin/users/controllers/admin-users.controller.ts': entry(0, 4),
      'src/core/workouts/workouts.service.ts': entry(2, 2),
      'src/core/training-programs/program.service.ts': entry(2, 2),
    });

    assert.match(report, /auth \| 66\.67%/);
    assert.match(report, /workouts \| 100\.00%/);
  });

  it('handles Windows-style paths and zero-total metrics', () => {
    const report = renderCoverageSummary({
      total: entry(0, 0),
      'C:\\repo\\src\\core\\auth\\auth.service.ts': entry(0, 0),
      'C:\\repo\\src\\core\\workouts\\workouts.service.ts': entry(0, 0),
      'C:\\repo\\src\\core\\training-programs\\program.service.ts': entry(0, 0),
    });

    assert.match(report, /auth \| 100\.00%/);
  });

  it('fails if a critical module disappears from the coverage report', () => {
    assert.throws(
      () =>
        renderCoverageSummary({
          total: entry(1, 2),
          '/runner/src/core/auth/auth.service.ts': entry(1, 2),
          '/runner/src/core/workouts/workouts.service.ts': entry(1, 2),
        }),
      /Missing coverage entries for critical module: training-programs/,
    );
  });
});
