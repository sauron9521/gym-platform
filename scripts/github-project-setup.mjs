import assert from 'node:assert/strict';
import {
  assertRepository,
  isRepositoryName,
  repositoryId,
  legacyRepository,
} from './repository-identity.mjs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OWNER = 'sauron9521';
const OWNER_ID = 56752092;
const PROJECT_TITLE = 'Gym Platform Delivery';
export const STAGES = [
  ['Backlog', 'GRAY', 'Not yet scheduled'],
  ['Ready', 'BLUE', 'Requirements and dependencies checked'],
  ['In Progress', 'YELLOW', 'Implementation underway'],
  ['In Review', 'PURPLE', 'Pull request review and checks'],
  ['Blocked', 'RED', 'Needs a dependency or decision'],
  ['Done', 'GREEN', 'Verified and merged or closed'],
];
const VIEWS = [
  ['Delivery Board', 'BOARD_LAYOUT'],
  ['Milestones', 'TABLE_LAYOUT'],
  ['Priority', 'TABLE_LAYOUT'],
  ['Areas', 'TABLE_LAYOUT'],
];

export function activeIssues(issues, repository = legacyRepository) {
  assert.ok(isRepositoryName(repository));
  const numbers = new Set();
  const ids = new Set();
  const result = [];
  for (const issue of issues) {
    if (issue.pull_request || issue.state !== 'open') continue;
    const labels = (issue.labels ?? []).map((label) =>
      typeof label === 'string' ? label : label.name,
    );
    if (labels.includes('type:roadmap') || labels.includes('status:deferred')) continue;
    if (!labels.some((label) => label === 'type:task' || label === 'type:epic')) continue;
    const phases = labels.filter((label) => /^phase:M0[1-8]$/.test(label));
    if (phases.length > 1) throw new Error('Issue #' + issue.number + ' has multiple phases');
    if (phases.length === 0 || phases[0] === 'phase:M08') continue;
    const phase = phases[0].slice('phase:'.length);
    if (!issue.milestone?.title?.startsWith(phase + ' — ')) {
      throw new Error('Issue #' + issue.number + ' has an unexpected milestone');
    }
    assert.ok(Number.isSafeInteger(issue.number) && issue.number > 0);
    assert.equal(issue.repository_url, 'https://api.github.com/repos/' + repository);
    assert.equal(issue.html_url, 'https://github.com/' + repository + '/issues/' + issue.number);
    requireNodeId(issue.node_id);
    assert.ok(
      !numbers.has(issue.number) && !ids.has(issue.node_id),
      'Duplicate selected Issue identity',
    );
    numbers.add(issue.number);
    ids.add(issue.node_id);
    result.push({ number: issue.number, phase, id: issue.node_id, url: issue.html_url });
  }
  return result.sort((a, b) => a.number - b.number);
}

export function statusOptions(existing) {
  if (!existing || !Array.isArray(existing.options)) throw new Error('Missing Status field');
  const current = existing.options.map(({ name }) => name);
  const wanted = STAGES.map(([name]) => name);
  if (JSON.stringify(current) === JSON.stringify(wanted)) return null;
  if (JSON.stringify(current) !== JSON.stringify(['Todo', 'In Progress', 'Done'])) {
    throw new Error('Status options have been customized; refusing to overwrite');
  }
  const aliases = { Backlog: 'Todo' };
  return STAGES.map(([name, color, description]) => ({
    name,
    color,
    description,
    ...(existing.options.find((option) => option.name === (aliases[name] ?? name))?.id
      ? { id: existing.options.find((option) => option.name === (aliases[name] ?? name)).id }
      : {}),
  }));
}

export function existingProject(projects) {
  const matches = projects.filter((project) => project.title === PROJECT_TITLE);
  if (matches.length > 1) throw new Error('More than one project has the canonical title');
  return matches[0] ?? null;
}

function requireNodeId(id) {
  assert.equal(typeof id, 'string');
  assert.match(id, /^[A-Za-z0-9_+=\/-]{1,256}$/);
  return id;
}

function assertLinkedRepository(repo, trusted) {
  requireNodeId(repo?.id);
  if (repo.id === trusted.node_id) {
    assert.ok(isRepositoryName(repo.nameWithOwner), 'Unexpected linked repository name');
    return true;
  }
  assert.ok(
    !isRepositoryName(repo.nameWithOwner),
    'Approved name has a different repository Node ID',
  );
  return false;
}

// Match immutable Issue IDs, never URL redirects or mutable repository names.
// A conflicting issue number within the same trusted repository fails closed.
export function missingIssues(issues, projectItems, trusted) {
  const selected = new Map(issues.map((issue) => [issue.id, issue]));
  const byNumber = new Map(issues.map((issue) => [issue.number, issue.id]));
  const seen = new Set();
  const itemIds = new Set();
  for (const item of projectItems) {
    requireNodeId(item?.id);
    assert.ok(!itemIds.has(item.id), 'Duplicate Project item');
    itemIds.add(item.id);
    const content = item.content;
    assert.ok(
      content && ['Issue', 'PullRequest', 'DraftIssue'].includes(content.__typename),
      'Inaccessible or unknown Project item',
    );
    if (content.__typename !== 'Issue') continue;
    requireNodeId(content.id);
    const belongs = assertLinkedRepository(content.repository, trusted);
    if (!belongs) {
      assert.ok(!selected.has(content.id), 'Conflicting Issue repository identity');
      continue;
    }
    assert.ok(Number.isSafeInteger(content.number) && content.number > 0);
    if (byNumber.has(content.number))
      assert.equal(content.id, byNumber.get(content.number), 'Conflicting Issue Node ID');
    if (selected.has(content.id)) assert.equal(content.number, selected.get(content.id).number);
    assert.ok(!seen.has(content.id), 'Duplicate Issue content in Project');
    seen.add(content.id);
  }
  return issues.filter((issue) => !seen.has(issue.id));
}

function command(args, input) {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    ...(input ? { input } : {}),
    maxBuffer: 12 * 1024 * 1024,
    timeout: 60_000,
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      'GitHub CLI command ' +
        args.slice(0, 2).join(' ') +
        ' failed. Check gh auth status and project scope.',
    );
  }
  return result.stdout;
}
const projectFields =
  'id,number,title,url,closed,owner{... on User{id,login}},' +
  'field(name:"Status"){... on ProjectV2SingleSelectField{id,options{id,name}}},' +
  'views(first:100){totalCount,pageInfo{hasNextPage},nodes{name,layout}},' +
  'repositories(first:100){totalCount,pageInfo{hasNextPage},nodes{id,nameWithOwner}}';
const itemFields =
  'id,content{__typename,... on Issue{id,number,repository{id,nameWithOwner}}},' +
  'fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{optionId}}';

function completeConnection(connection) {
  assert.ok(Array.isArray(connection?.nodes) && Number.isSafeInteger(connection.totalCount));
  assert.equal(connection.pageInfo?.hasNextPage, false, 'Truncated Project connection');
  assert.equal(connection.nodes.length, connection.totalCount, 'Incomplete Project connection');
  return connection.nodes;
}
function paginated(read) {
  const nodes = [];
  let cursor = null;
  let total;
  const seen = new Set();
  for (let page = 0; page < 40; page++) {
    const connection = read(cursor);
    assert.ok(
      Array.isArray(connection?.nodes) &&
        Number.isSafeInteger(connection.totalCount) &&
        connection.totalCount >= 0,
    );
    total ??= connection.totalCount;
    assert.equal(connection.totalCount, total, 'Project changed during pagination');
    nodes.push(...connection.nodes);
    if (connection.pageInfo?.hasNextPage === false) {
      assert.equal(nodes.length, total, 'Incomplete paginated Project connection');
      return nodes;
    }
    assert.equal(connection.pageInfo?.hasNextPage, true);
    cursor = connection.pageInfo.endCursor;
    assert.ok(
      typeof cursor === 'string' && cursor.length > 0 && !seen.has(cursor),
      'Invalid Project pagination cursor',
    );
    seen.add(cursor);
  }
  throw new Error('Too many Project pages');
}

function client(execute) {
  const json = (args, input) => JSON.parse(execute(args, input));
  const api = (path) => json(['api', '--hostname', 'github.com', path]);
  const graphql = (query, variables) => {
    const result = json(
      ['api', '--hostname', 'github.com', 'graphql', '--input', '-'],
      JSON.stringify({ query, variables }),
    );
    if (result.errors?.length || !result.data)
      throw new Error('GitHub GraphQL rejected the Project operation');
    return result.data;
  };
  return { api, graphql };
}
function listIssues(api, repository) {
  const issues = [];
  for (let page = 1; page <= 20; page++) {
    const batch = api('repos/' + repository + '/issues?state=open&per_page=100&page=' + page);
    if (!Array.isArray(batch)) throw new Error('Expected an Issues page');
    issues.push(...batch);
    if (batch.length < 100) return issues;
  }
  throw new Error('Too many Issues pages');
}
function listProjects(graphql, user) {
  return paginated((cursor) => {
    const data = graphql(
      'query($owner:String!,$cursor:String){user(login:$owner){id,login,projectsV2(first:100,after:$cursor){totalCount,pageInfo{hasNextPage,endCursor},nodes{id,number,title,url,closed}}}}',
      { owner: OWNER, cursor },
    );
    assert.equal(data.user?.id, user.node_id);
    assert.equal(data.user.login, OWNER);
    return data.user.projectsV2;
  });
}
function details(graphql, id, user) {
  requireNodeId(id);
  const result = graphql('query($id:ID!){node(id:$id){... on ProjectV2{' + projectFields + '}}}', {
    id,
  });
  const project = result.node;
  assert.equal(project?.id, id);
  assert.equal(project.title, PROJECT_TITLE);
  assert.equal(project.closed, false, 'Existing delivery Project is closed');
  assert.equal(project.owner?.id, user.node_id);
  assert.equal(project.owner.login, OWNER);
  completeConnection(project.views);
  completeConnection(project.repositories);
  return project;
}
function items(graphql, id) {
  return paginated((cursor) => {
    const result = graphql(
      'query($id:ID!,$cursor:String){node(id:$id){... on ProjectV2{id,items(first:100,after:$cursor){totalCount,pageInfo{hasNextPage,endCursor},nodes{' +
        itemFields +
        '}}}}}',
      { id, cursor },
    );
    assert.equal(result.node?.id, id);
    return result.node.items;
  });
}
function setupStatuses(graphql, project) {
  const options = statusOptions(project.field);
  if (!options) return;
  const mutation =
    'mutation($input:UpdateProjectV2FieldInput!){updateProjectV2Field(input:$input)' +
    '{projectV2Field{... on ProjectV2SingleSelectField{id}}}}';
  graphql(mutation, { input: { fieldId: project.field.id, singleSelectOptions: options } });
  console.log('Configured six Status stages');
}
function createViews(graphql, project) {
  const mutation =
    'mutation($input:CreateProjectV2ViewInput!){createProjectV2View(input:$input)' +
    '{projectV2View{id,name}}}';
  for (const [name, layout] of VIEWS) {
    const existing = project.views.nodes.find((view) => view.name === name);
    if (existing) {
      if (existing.layout !== layout) throw new Error('Wrong layout for view ' + name);
      continue;
    }
    graphql(mutation, { input: { projectId: project.id, name, layout } });
    console.log('Created view ' + name);
  }
}

export function run(args = process.argv.slice(2), execute = command) {
  const mode = args[0] ?? 'preview';
  if (!['preview', 'apply'].includes(mode)) throw new Error('Expected preview or apply');
  if (mode === 'apply' && args[1] !== 'APPLY_PROJECT')
    throw new Error('Apply requires confirmation APPLY_PROJECT');
  assert.ok(
    mode === 'preview'
      ? args.length <= 1
      : args.length === 2 || (args.length === 3 && args[2] === 'CREATE_PROJECT'),
    'Unexpected Project arguments',
  );
  const { api, graphql } = client(execute);
  const user = api('user');
  assert.equal(user?.login, OWNER);
  assert.equal(user.id, OWNER_ID);
  requireNodeId(user.node_id);
  const trusted = api('repositories/' + repositoryId);
  const repository = assertRepository(trusted, trusted?.full_name);
  requireNodeId(trusted.node_id);
  assert.equal(trusted.owner?.id, OWNER_ID);
  assert.equal(trusted.owner.login, OWNER);
  const selected = activeIssues(listIssues(api, repository), repository);
  const existing = existingProject(listProjects(graphql, user));
  // After rename this is a continuation, never an implicit board recreation.
  if (!existing && repository !== legacyRepository)
    throw new Error('Existing delivery Project not found after rename; refusing to create another');
  if (existing) {
    requireNodeId(existing.id);
    assert.equal(existing.closed, false, 'Existing delivery Project is closed');
  }
  const current = existing ? details(graphql, existing.id, user) : null;
  const projectItems = current ? items(graphql, current.id) : [];
  const missing = missingIssues(selected, projectItems, trusted);
  const checkProject = (project) => {
    requireNodeId(project.field?.id);
    statusOptions(project.field);
    for (const option of project.field.options) requireNodeId(option.id);
    assert.equal(
      new Set(project.field.options.map((option) => option.id)).size,
      project.field.options.length,
      'Duplicate Status option ID',
    );
    for (const [name, layout] of VIEWS) {
      const present = project.views.nodes.filter((view) => view.name === name);
      assert.ok(present.length <= 1, 'Duplicate view ' + name);
      if (present[0] && present[0].layout !== layout)
        throw new Error('Existing view mismatch: ' + name);
    }
    const links = project.repositories.nodes;
    assert.equal(
      new Set(links.map((link) => link?.id)).size,
      links.length,
      'Duplicate repository link',
    );
    for (const linked of links) assertLinkedRepository(linked, trusted);
  };
  if (current) checkProject(current);
  const summary = {
    mode,
    repository,
    repositoryId,
    project: existing?.url ?? '(new project)',
    selectedIssues: selected.length,
    alreadyInBoard: selected.length - missing.length,
    toImport: missing.length,
    deferredAiExcluded: true,
    views: VIEWS.map(([name]) => name),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (mode === 'preview') return summary;
  if (!current && args[2] !== 'CREATE_PROJECT')
    throw new Error('First-time Project creation requires explicit CREATE_PROJECT confirmation');
  // Re-read stable repository identity before the first write. Mutations use
  // node IDs; no slug- or issue-URL-based mutation can target a replacement repo.
  const refreshed = api('repositories/' + repositoryId);
  assertRepository(refreshed, repository);
  assert.equal(refreshed.node_id, trusted.node_id);
  assert.equal(refreshed.owner?.id, OWNER_ID);
  assert.equal(refreshed.owner.login, OWNER);
  const freshExisting = existingProject(listProjects(graphql, user));
  assert.equal(freshExisting?.id, existing?.id, 'Project changed since planning; preview again');
  const created =
    current ??
    graphql(
      'mutation($input:CreateProjectV2Input!){createProjectV2(input:$input){projectV2{id}}}',
      { input: { ownerId: user.node_id, title: PROJECT_TITLE } },
    ).createProjectV2?.projectV2;
  let project = details(graphql, created?.id, user);
  checkProject(project);
  // Refresh the complete returned item inventory before writes.
  const pending = missingIssues(selected, items(graphql, project.id), trusted);
  if (!project.repositories.nodes.some((repo) => assertLinkedRepository(repo, trusted))) {
    graphql(
      'mutation($input:LinkProjectV2ToRepositoryInput!){linkProjectV2ToRepository(input:$input){repository{id}}}',
      { input: { projectId: project.id, repositoryId: trusted.node_id } },
    );
    project = details(graphql, project.id, user);
    assert.ok(
      project.repositories.nodes.some((repo) => assertLinkedRepository(repo, trusted)),
      'Repository link verification failed',
    );
    console.log('Linked repository');
  }
  setupStatuses(graphql, project);
  project = details(graphql, project.id, user);
  assert.equal(statusOptions(project.field), null);
  createViews(graphql, project);
  project = details(graphql, project.id, user);
  checkProject(project);
  assert.equal(statusOptions(project.field), null);
  assert.ok(
    VIEWS.every(([name, layout]) =>
      project.views.nodes.some((view) => view.name === name && view.layout === layout),
    ),
    'Project views not verified',
  );
  const backlog = project.field.options.find((option) => option.name === 'Backlog');
  requireNodeId(backlog?.id);
  for (const issue of pending) {
    // Re-read immediately before adding to preserve items added by an operator.
    if (!missingIssues([issue], items(graphql, project.id), trusted).length) continue;
    const result = graphql(
      'mutation($input:AddProjectV2ItemByIdInput!){addProjectV2ItemById(input:$input){item{' +
        itemFields +
        '}}}',
      { input: { projectId: project.id, contentId: issue.id } },
    );
    const item = result.addProjectV2ItemById?.item;
    assert.equal(missingIssues([issue], [item], trusted).length, 0);
    // GitHub returns the existing item if another operator added it first.
    // Never overwrite a populated status. Run apply with one operator only.
    if (item.fieldValueByName === null) {
      graphql(
        'mutation($input:UpdateProjectV2ItemFieldValueInput!){updateProjectV2ItemFieldValue(input:$input){projectV2Item{id}}}',
        {
          input: {
            projectId: project.id,
            itemId: item.id,
            fieldId: project.field.id,
            value: { singleSelectOptionId: backlog.id },
          },
        },
      );
    }
    console.log('Imported #' + issue.number + ' (' + issue.phase + ')');
  }
  const after = items(graphql, project.id);
  if (missingIssues(selected, after, trusted).length)
    throw new Error('Post-import verification failed');
  console.log('Verified ' + selected.length + ' active Issues in ' + project.url);
  return { ...summary, project: project.url, verified: selected.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    run();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Project setup failed');
    process.exitCode = 1;
  }
}
