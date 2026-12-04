import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  activeIssues,
  existingProject,
  missingIssues,
  statusOptions,
  STAGES,
  run,
} from './github-project-setup.mjs';

const issue = (number, phase, type = 'type:task', extra = {}) => ({
  number,
  state: 'open',
  labels: [type, 'phase:' + phase].map((name) => ({ name })),
  milestone: { title: phase + ' — Platform' },
  node_id: 'I_' + number,
  repository_url: 'https://api.github.com/repos/sauron9521/gym-platform',
  html_url: 'https://github.com/sauron9521/gym-platform/issues/' + number,
  ...extra,
});

describe('GitHub Projects setup safety', () => {
  it('loads only active, phase-assigned Issues, excluding AI and roadmaps', () => {
    const selected = activeIssues([
      issue(289, 'M01'),
      issue(381, 'M02', 'type:epic'),
      issue(379, 'M08'),
      issue(353, 'M03', 'type:roadmap'),
      issue(401, 'M02', 'type:task', { pull_request: {} }),
      issue(500, 'M01', 'type:task', { state: 'closed' }),
    ]);
    assert.deepEqual(
      selected.map(({ number }) => number),
      [289, 381],
    );
  });

  it('fails closed on bad or conflicting milestones', () => {
    assert.throws(
      () => activeIssues([issue(289, 'M01', 'type:task', { milestone: null })]),
      /milestone/,
    );
    const both = issue(290, 'M01');
    both.labels.push({ name: 'phase:M02' });
    assert.throws(() => activeIssues([both]), /multiple phases/);
  });

  it('preserves existing Status IDs before adding six ordered stages', () => {
    const field = {
      options: [
        { name: 'Todo', id: '1' },
        { name: 'In Progress', id: '2' },
        { name: 'Done', id: '3' },
      ],
    };
    const options = statusOptions(field);
    assert.deepEqual(
      options.map(({ name }) => name),
      STAGES.map(([name]) => name),
    );
    assert.equal(options[0].id, '1');
    assert.equal(options[2].id, '2');
    assert.equal(options[5].id, '3');
    assert.equal(statusOptions({ options }), null);
    assert.throws(() => statusOptions({ options: [{ name: 'Custom' }] }), /customized/);
  });

  it('never duplicates a board or an existing Issue item', () => {
    const projects = [{ title: 'Gym Platform Delivery', number: 5 }];
    assert.equal(existingProject(projects)?.number, 5);
    assert.throws(() => existingProject([...projects, ...projects]), /More than one/);
    const selected = activeIssues([issue(289, 'M01'), issue(290, 'M01')]);
    assert.deepEqual(
      missingIssues(selected, [item(289)], { node_id: 'R_trusted' }).map(({ number }) => number),
      [290],
    );
  });
});

const legacy = 'sauron9521/gym-platform';
const canonical = 'sauron9521/ovranto';
const owner = { id: 56752092, login: 'sauron9521', node_id: 'U_owner' };
const repoNode = (nameWithOwner = legacy, id = 'R_trusted') => ({ id, nameWithOwner });
const item = (number, name = legacy, id = 'I_' + number, repoId = 'R_trusted') => ({
  id: 'PVTI_' + number,
  content: { __typename: 'Issue', number, id, repository: repoNode(name, repoId) },
  fieldValueByName: { optionId: 'STATUS_DONE' },
});
const connection = (nodes) => ({
  nodes,
  totalCount: nodes.length,
  pageInfo: { hasNextPage: false, endCursor: null },
});
const views = [
  { name: 'Delivery Board', layout: 'BOARD_LAYOUT' },
  { name: 'Milestones', layout: 'TABLE_LAYOUT' },
  { name: 'Priority', layout: 'TABLE_LAYOUT' },
  { name: 'Areas', layout: 'TABLE_LAYOUT' },
];
function fixture(repository = canonical, failure, initial = [item(289)]) {
  const repo = { id: 1455816474, full_name: repository, node_id: 'R_trusted', owner };
  const selected = [289, 290].map((n) =>
    issue(n, 'M01', 'type:task', {
      repository_url: 'https://api.github.com/repos/' + repository,
      html_url: 'https://github.com/' + repository + '/issues/' + n,
    }),
  );
  const project = {
    id: 'PVT_delivery',
    number: 5,
    title: 'Gym Platform Delivery',
    url: 'https://github.com/users/sauron9521/projects/5',
    owner: { id: owner.node_id, login: owner.login },
    closed: false,
    field: {
      id: 'PVTSSF_status',
      options: STAGES.map(([name], i) => ({ id: 'status_' + i, name })),
    },
    views: connection(failure === 'missing-views' ? [] : views),
    repositories: connection([repoNode(legacy)]),
  };
  let board = structuredClone(initial);
  let created = false;
  let listCount = 0,
    repoCount = 0,
    itemReads = 0;
  const calls = [],
    writes = [];
  const execute = (args, input) => {
    calls.push([args, input]);
    assert.deepEqual(args.slice(0, 3), ['api', '--hostname', 'github.com']);
    const path = args[3];
    if (path === 'user') return JSON.stringify(failure === 'owner' ? { ...owner, id: 1 } : owner);
    if (path === 'repositories/1455816474') {
      repoCount++;
      return JSON.stringify(
        failure === 'repo-id'
          ? { ...repo, id: 1 }
          : failure === 'repo-name'
            ? { ...repo, full_name: 'other/ovranto' }
            : failure === 'repo-race' && repoCount > 1
              ? { ...repo, full_name: legacy }
              : repo,
      );
    }
    if (path.startsWith('repos/')) {
      assert.equal(path, 'repos/' + repository + '/issues?state=open&per_page=100&page=1');
      return JSON.stringify(
        failure === 'issue-url'
          ? [{ ...selected[0], repository_url: 'https://api.github.com/repos/other/repo' }]
          : selected,
      );
    }
    assert.equal(path, 'graphql');
    const { query, variables } = JSON.parse(input);
    let data;
    if (query.startsWith('query') && query.includes('projectsV2(first:')) {
      listCount++;
      const entry = {
        id: project.id,
        number: project.number,
        title: project.title,
        url: project.url,
        closed: false,
      };
      const entries =
        (failure === 'missing-project' || failure === 'create-project') && !created
          ? []
          : failure === 'duplicate-project'
            ? [entry, { ...entry, id: 'PVT_other' }]
            : failure === 'project-race' && listCount > 1
              ? [{ ...entry, id: 'PVT_other' }]
              : [entry];
      data = { user: { id: owner.node_id, login: owner.login, projectsV2: connection(entries) } };
      if (failure === 'project-page')
        data.user.projectsV2.pageInfo = { hasNextPage: true, endCursor: 'same' };
    } else if (query.startsWith('query') && query.includes('items(first:')) {
      itemReads++;
      assert.equal(variables.id, project.id);
      if (failure === 'item-page') {
        data = {
          node: { id: project.id, items: { ...connection(board), totalCount: board.length + 1 } },
        };
      } else if (failure === 'item-pagination' && variables.cursor === null) {
        data = {
          node: {
            id: project.id,
            items: {
              nodes: [],
              totalCount: board.length,
              pageInfo: { hasNextPage: true, endCursor: 'next' },
            },
          },
        };
      } else {
        if (failure === 'concurrent-item' && itemReads === 3) board.push(item(290, canonical));
        data = { node: { id: project.id, items: connection(board) } };
      }
    } else if (query.startsWith('query') && query.includes('field(name:')) {
      assert.equal(variables.id, project.id);
      data = { node: structuredClone(project) };
      if (failure === 'project-closed') data.node.closed = true;
      if (failure === 'duplicate-link')
        data.node.repositories = connection([repoNode(legacy), repoNode(canonical)]);
      if (failure === 'project-owner') data.node.owner.id = 'U_other';
      if (failure === 'repo-link')
        data.node.repositories = connection([repoNode(canonical, 'R_other')]);
      if (failure === 'missing-link') data.node.repositories = connection([]);
      if (failure === 'view-page') data.node.views.pageInfo.hasNextPage = true;
      if (failure === 'duplicate-view') data.node.views = connection([...views, views[0]]);
    } else if (query.startsWith('mutation')) {
      writes.push({ query, input: variables.input });
      if (query.includes('createProjectV2(')) {
        assert.deepEqual(variables.input, {
          ownerId: owner.node_id,
          title: 'Gym Platform Delivery',
        });
        created = true;
        data = { createProjectV2: { projectV2: { id: project.id } } };
      } else if (query.includes('linkProjectV2ToRepository')) {
        assert.deepEqual(variables.input, { projectId: project.id, repositoryId: 'R_trusted' });
        project.repositories = connection([repoNode(repository)]);
        data = { linkProjectV2ToRepository: { repository: { id: 'R_trusted' } } };
        failure = undefined;
      } else if (query.includes('createProjectV2View')) {
        const { name, layout, projectId } = variables.input;
        assert.equal(projectId, project.id);
        assert.equal(layout, views.find((view) => view.name === name)?.layout);
        project.views = connection([...project.views.nodes, { name, layout }]);
        data = { createProjectV2View: { projectV2View: { id: 'PVTV_created', name } } };
      } else if (query.includes('addProjectV2ItemById')) {
        assert.deepEqual(variables.input, { projectId: project.id, contentId: 'I_290' });
        const added = item(290, repository);
        if (failure !== 'preexisting-status') added.fieldValueByName = null;
        board.push(added);
        data = { addProjectV2ItemById: { item: added } };
      } else if (query.includes('updateProjectV2ItemFieldValue')) {
        assert.deepEqual(variables.input, {
          projectId: project.id,
          itemId: 'PVTI_290',
          fieldId: 'PVTSSF_status',
          value: { singleSelectOptionId: 'status_0' },
        });
        board.at(-1).fieldValueByName = { optionId: 'status_0' };
        data = { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'PVTI_290' } } };
      } else throw Error('Unexpected mutation');
    } else throw Error('Unexpected query: ' + query);
    return JSON.stringify({ data });
  };
  return { execute, calls, writes };
}

describe('Repository rename continuity', () => {
  it.each([legacy, canonical])(
    'preview on %s uses stable ID and retains historical items',
    (repository) => {
      const f = fixture(repository);
      const result = run(['preview'], f.execute);
      assert.equal(result.repository, repository);
      assert.equal(result.alreadyInBoard, 1);
      assert.equal(result.toImport, 1);
      assert.equal(f.writes.length, 0);
    },
  );
  it('reads the complete paginated item inventory', () => {
    const f = fixture(canonical, 'item-pagination');
    assert.equal(run([], f.execute).alreadyInBoard, 1);
    assert.equal(f.writes.length, 0);
  });
  it.each([
    'owner',
    'repo-id',
    'repo-name',
    'issue-url',
    'missing-project',
    'duplicate-project',
    'project-page',
    'item-page',
    'project-owner',
    'project-closed',
    'duplicate-link',
    'repo-link',
    'view-page',
    'duplicate-view',
    'repo-race',
    'project-race',
  ])('rejects %s before mutation', (failure) => {
    const f = fixture(canonical, failure);
    assert.throws(() => run(['apply', 'APPLY_PROJECT'], f.execute));
    assert.equal(f.writes.length, 0);
  });
  it('rejects mismatched identity, duplicate issue, or inaccessible item', () => {
    for (const board of [
      [item(289, legacy, 'I_wrong')],
      [item(289, legacy, 'I_289', 'R_other')],
      [item(289), { ...item(289), id: 'PVTI_duplicate' }],
      [{ id: 'PVTI_redacted', content: null }],
    ]) {
      const f = fixture(canonical, undefined, board);
      assert.throws(() => run(['apply', 'APPLY_PROJECT'], f.execute));
      assert.equal(f.writes.length, 0);
    }
  });
  it('does not conflate foreign Issue numbers or PRs with selected Issues', () => {
    const other = item(290, 'other/repo', 'I_other', 'R_other');
    const pr = { id: 'PVTI_pr', content: { __typename: 'PullRequest' } };
    const f = fixture(canonical, undefined, [item(289), other, pr]);
    assert.equal(run([], f.execute).toImport, 1);
  });
  it('applies only missing items by stable node ID and preserves existing statuses', () => {
    const f = fixture();
    assert.equal(run(['apply', 'APPLY_PROJECT'], f.execute).verified, 2);
    assert.equal(f.writes.length, 2);
    assert.ok(f.writes[0].query.includes('addProjectV2ItemById'));
    assert.ok(f.writes[1].query.includes('updateProjectV2ItemFieldValue'));
    f.writes.length = 0;
    assert.equal(run(['apply', 'APPLY_PROJECT'], f.execute).toImport, 0);
    assert.equal(f.writes.length, 0);
  });
  it('creates missing views using the live GitHub layout enum values', () => {
    const f = fixture(legacy, 'missing-views');
    assert.equal(run(['apply', 'APPLY_PROJECT'], f.execute).verified, 2);
    assert.equal(f.writes.filter((write) => write.query.includes('createProjectV2View')).length, 4);
  });
  it('links only the trusted repository by node ID if absent', () => {
    const f = fixture(canonical, 'missing-link');
    run(['apply', 'APPLY_PROJECT'], f.execute);
    assert.ok(f.writes[0].query.includes('linkProjectV2ToRepository'));
  });
  it('retains populated status on item returned from add and skips concurrently added item', () => {
    for (const failure of ['preexisting-status', 'concurrent-item']) {
      const f = fixture(canonical, failure);
      assert.equal(run(['apply', 'APPLY_PROJECT'], f.execute).verified, 2);
      assert.ok(!f.writes.some((w) => w.query.includes('updateProjectV2ItemFieldValue')));
    }
  });
  it('requires explicit apply and separate first-time creation consent', () => {
    const f = fixture(legacy, 'missing-project');
    assert.throws(() => run(['apply'], f.execute));
    assert.throws(() => run(['apply', 'APPLY_PROJECT'], f.execute), /CREATE_PROJECT/);
    assert.equal(f.writes.length, 0);
  });
});

it('creates a legacy delivery Project only with separate explicit consent', () => {
  const f = fixture(legacy, 'create-project');
  const result = run(['apply', 'APPLY_PROJECT', 'CREATE_PROJECT'], f.execute);
  assert.equal(result.verified, 2);
  assert.ok(f.writes[0].query.includes('createProjectV2('));
  const canonicalMissing = fixture(canonical, 'missing-project');
  assert.throws(() => run(['apply', 'APPLY_PROJECT', 'CREATE_PROJECT'], canonicalMissing.execute));
  assert.equal(canonicalMissing.writes.length, 0);
});
