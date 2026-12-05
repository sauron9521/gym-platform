import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildPlan, issuePhase, milestoneCode, milestones } from './roadmap-milestones.mjs';

const issue = (number, labels, milestone = null) => ({
  number,
  labels: labels.map((name) => ({ name })),
  milestone,
});

describe('safe manual GitHub milestone sync', () => {
  it('recognizes all thirteen stable milestone codes and rejects other codes', () => {
    assert.deepEqual(
      milestones.map(([code]) => code),
      ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M12', 'M13'],
    );
    for (const [code, name] of milestones) {
      assert.equal(milestoneCode(code + ' — ' + name), code);
    }
    assert.equal(milestoneCode('M01x — Invalid'), null);
    assert.equal(milestoneCode('M14 — Unmanaged'), null);
    assert.equal(milestoneCode('M130 — Invalid'), null);
    assert.equal(milestoneCode(null), null);
  });

  it('does not assign roadmaps, pull requests, deferred AI or optional M08', () => {
    assert.equal(issuePhase(issue(353, ['type:roadmap', 'phase:M01'])), null);
    assert.equal(issuePhase({ ...issue(44, ['type:task', 'phase:M01']), pull_request: {} }), null);
    assert.equal(issuePhase(issue(358, ['type:epic', 'status:deferred'])), null);
    assert.equal(issuePhase(issue(357, ['type:epic', 'phase:M08'])), null);
    assert.equal(issuePhase(issue(357, ['type:epic', 'phase:M08']), true), 'M08');
  });

  it('reuses matching milestones and is idempotent', () => {
    const saved = { number: 5, title: 'M01 — Identity', state: 'open' };
    const plan = buildPlan(
      [
        issue(281, ['type:epic', 'phase:M01']),
        issue(288, ['type:task', 'phase:M01'], saved),
        issue(389, ['type:task', 'phase:M02']),
      ],
      [saved],
    );
    assert.deepEqual(plan.assign, [
      { issueNumber: 281, code: 'M01' },
      { issueNumber: 389, code: 'M02' },
    ]);
    assert.equal(plan.alreadyAssigned, 1);
    assert.equal(plan.create.length, 11);
  });

  it('creates the extended milestones by default, but only opts in to M08', () => {
    const standard = buildPlan([], []);
    assert.deepEqual(
      standard.create.map(([code]) => code),
      milestones.map(([code]) => code).filter((code) => code !== 'M08'),
    );
    assert.equal(buildPlan([], [], true).create.length, 13);
    assert.equal(Object.hasOwn(standard.counts, 'M08'), false);
  });

  it('reuses all thirteen existing milestones and assigns only missing issues', () => {
    // GitHub milestone numbers are identifiers, not the Mxx code.
    const existing = milestones.map(([code, name], index) => ({
      number: 101 + index,
      title: code + ' — ' + name,
      state: 'open',
    }));
    const assigned = milestones.map(([code], index) =>
      issue(200 + index, ['type:task', 'phase:' + code], existing[index]),
    );
    const pending = issue(500, ['type:epic', 'phase:M09']);
    const pendingAi = issue(501, ['type:task', 'phase:M08']);
    const standard = buildPlan([...assigned, pending, pendingAi], existing);
    assert.deepEqual(standard.create, []);
    assert.deepEqual(standard.assign, [{ issueNumber: 500, code: 'M09' }]);
    assert.equal(standard.alreadyAssigned, 12);
    const extended = buildPlan([...assigned, pending, pendingAi], existing, true);
    assert.deepEqual(extended.create, []);
    assert.deepEqual(extended.assign, [
      { issueNumber: 500, code: 'M09' },
      { issueNumber: 501, code: 'M08' },
    ]);
    assert.equal(extended.alreadyAssigned, 13);
    assert.equal(buildPlan(assigned, existing, true).assign.length, 0);
  });

  it('classifies each added phase and rejects unsupported or conflicting labels', () => {
    for (const code of ['M09', 'M10', 'M11', 'M12', 'M13']) {
      assert.equal(issuePhase(issue(42, ['type:task', 'phase:' + code])), code);
    }
    assert.throws(
      () => issuePhase(issue(42, ['type:task', 'phase:M03', 'phase:M13'])),
      /Conflicting/,
    );
    assert.throws(
      () => issuePhase(issue(42, ['type:task', 'phase:M08', 'phase:M09'])),
      /Conflicting/,
    );
    assert.throws(() => issuePhase(issue(42, ['type:task', 'phase:M14'])), /Unknown phase/);
    assert.throws(() => issuePhase(issue(42, ['phase:M13'])), /Invalid managed issue type/);
    assert.equal(issuePhase(issue(358, ['type:epic', 'status:deferred', 'phase:M13'])), null);
    assert.equal(issuePhase(issue(588, ['type:roadmap', 'phase:M13'])), null);
  });

  it('rejects a cross-milestone reassignment or closed/duplicate new milestone', () => {
    const m13 = { number: 45, title: 'M13 — Scale', state: 'open' };
    assert.throws(
      () => buildPlan([issue(921, ['type:task', 'phase:M03'], m13)], [m13]),
      /Unexpected/,
    );
    assert.throws(
      () => buildPlan([], [{ ...m13, state: 'closed' }]),
      /Existing milestone is closed/,
    );
    assert.throws(() => buildPlan([], [m13, { ...m13, number: 46 }]), /Duplicate/);
  });

  it('fails closed on conflicting state before writing', () => {
    assert.throws(
      () => issuePhase(issue(42, ['type:task', 'phase:M01', 'phase:M02'])),
      /Conflicting/,
    );
    assert.throws(
      () =>
        buildPlan(
          [
            issue(281, ['type:epic', 'phase:M01'], {
              title: 'M02 — Other',
              number: 2,
            }),
          ],
          [],
        ),
      /Unexpected/,
    );
    assert.throws(
      () =>
        buildPlan(
          [],
          [
            { title: 'M01 — A', number: 1, state: 'open' },
            { title: 'M01 — B', number: 2, state: 'open' },
          ],
        ),
      /Duplicate/,
    );
  });
});
