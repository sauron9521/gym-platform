import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

import { checkArchitecture } from './check-architecture.mjs';

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'gym-architecture-'));
  const write = (path, content) => {
    const target = join(root, path);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, content);
  };

  write(
    'src/core/example/example.module.ts',
    `
    import { ExampleController } from './controllers/example.controller.js';
    @Module({ controllers: [ExampleController] })
    export class ExampleModule {}
  `,
  );
  write(
    'src/core/example/controllers/example.controller.ts',
    `
    import { ExampleService } from '../services/example.service.js';
    export class ExampleController {}
  `,
  );
  write(
    'src/core/example/test/controllers/example.controller.spec.ts',
    `
    import { ExampleController } from '../../controllers/example.controller.js';
  `,
  );
  write(
    'src/core/example/test/controllers/example-controller-registry.spec.ts',
    `
    import { ExampleModule } from '../../example.module.js';
  `,
  );

  try {
    run({ root, write, check: () => checkArchitecture(root) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('accepts a properly registered, tested feature controller', () => {
  fixture(({ check }) => assert.deepEqual(check(), []));
});

test('rejects a second legacy business tree after the core directory migration', () => {
  fixture(({ write, check }) => {
    write('src/modules/old/old.module.ts', 'export class OldModule {}');
    assert.match(check().join('\n'), /Legacy src\/modules directory is not allowed/);
  });
});

test('requires controllers directly in controllers/', () => {
  fixture(({ write, check }) => {
    write('src/core/example/legacy.controller.ts', 'export class LegacyController {}');
    assert.match(check().join('\n'), /legacy.controller.ts: controller must live directly/);
  });
});

test('requires a controller spec and a registry spec', () => {
  fixture(({ write, check }) => {
    // Adding an extra controller without corresponding tests identifies both
    // an unregistered controller and its missing focused unit test.
    write('src/core/example/controllers/extra.controller.ts', 'export class ExtraController {}');
    assert.match(check().join('\n'), /missing controller unit test/);
    assert.match(check().join('\n'), /ExtraController not registered/);
  });
});

test('rejects phantom controller tests', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/test/controllers/phantom.controller.spec.ts',
      'test("unused", () => {});',
    );
    assert.match(check().join('\n'), /no matching controller/);
  });
});

test('rejects wrong module controller paths and registration drift', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/example.module.ts',
      `
      import { ExampleController } from './example.controller.js';
      @Module({ controllers: [UnknownController] })
      export class ExampleModule {}
    `,
    );
    const problems = check().join('\n');
    assert.match(problems, /import controller directly/);
    assert.match(problems, /ExampleController not registered/);
    assert.match(problems, /unrecognized registered controller/);
  });
});

test('rejects extensionless imports and TypeScript-only aliases', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/controllers/example.controller.ts',
      `
      import { Local } from '../services/example.service';
      import { Other } from '@src/core/accounts/accounts.module';
      export class ExampleController {}
    `,
    );
    const problems = check().join('\n');
    assert.match(problems, /relative ESM import needs \.js/);
    assert.match(problems, /use canonical native aliases/);
  });
});

test('NR011 rejects retired aliases across handwritten source, tests, seed and tools', () => {
  fixture(({ write, check }) => {
    const cases = [
      ['src/main.ts', "import '#src/app.module';"],
      ['src/common/nested/example.ts', "export type { T } from '#src/common/model';"],
      ['src/infra/health/example.mts', "const load = () => import('#src/infra/database/index');"],
      ['src/interfaces/shared/example.ts', "type T = import('#src/core/example/public-api').T;"],
      [
        'src/core/example/nested/example.cts',
        "import X = require('#src/core/example/public-api');",
      ],
      ['test/example.e2e-spec.ts', "import type { T } from '#src/common/model';"],
      ['prisma/seed.ts', "import '#src/common/model';"],
      ['scripts/example.mjs', "require('#src/common/model');"],
    ];
    for (const [file, source] of cases) write(file, source);
    write('src/infra/database/generated/prisma/client.ts', "import '#src/generated';");
    write(
      'src/common/comment.ts',
      "// import '#src/common/example';\nconst text = '#src/example';",
    );
    const errors = check().filter((error) => error.includes('retired #src/* alias'));
    assert.equal(errors.length, cases.length);
    for (const [file] of cases) assert.ok(errors.some((error) => error.startsWith(file + ':')));
  });
});

test('NR011 canonical aliases and relative root imports remain valid', () => {
  fixture(({ write, check }) => {
    write('src/main.ts', "import './app.module.js';");
    write('src/infra/openapi/export-openapi.ts', "import '../../app.module.js';");
    write('src/common/example.ts', "import '#core/example/public-api'; import '#prisma/client';");
    assert.deepEqual(check(), []);
  });
});

test('rejects cross-feature relative imports and .js suffixes on aliases', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/controllers/example.controller.ts',
      `
      import { Other } from '../../users/users.module.js';
      import { PrismaService } from '#infra/database/prisma.service.js';
      export class ExampleController {}
    `,
    );
    const problems = check().join('\n');
    assert.match(problems, /cross-feature relative import/);
    assert.match(problems, /native alias must omit \.js/);
  });
});

test('fails clearly when feature modules are missing', () => {
  const root = mkdtempSync(join(tmpdir(), 'gym-architecture-missing-'));
  try {
    assert.match(checkArchitecture(root).join('\n'), /feature module directory is missing/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts optional domain layers, barrels, helpers and nested subfeatures', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/services/example.service.ts',
      "import type { Item } from '../types/example.types.js'; export class ExampleService {}",
    );
    write(
      'src/core/example/services/index.ts',
      "export { ExampleService } from './example.service.js';",
    );
    write(
      'src/core/example/repositories/example.repository.ts',
      "import { selectItem } from '../selects/example.select.js'; export class ExampleRepository {}",
    );
    write(
      'src/core/example/repositories/workout-locks.ts',
      'export const withLock = () => undefined;',
    );
    write('src/core/example/selects/example.select.ts', 'export const selectItem = { id: true };');
    write('src/core/example/types/example.types.ts', 'export type Item = { id: string };');
    write('src/core/example/avatar/avatar.service.ts', 'export class AvatarService {}');
    assert.deepEqual(check(), []);
  });
});

test('requires domain role files to live in their matching folders', () => {
  fixture(({ write, check }) => {
    write('src/core/example/wrong.service.ts', 'export class WrongService {}');
    write('src/core/example/services/wrong.repository.ts', 'export class WrongRepository {}');
    write('src/core/example/types/wrong.select.ts', 'export const select = {};');
    write('src/core/example/repositories/wrong.types.ts', 'export type Wrong = string;');

    const errors = check().join('\n');
    assert.match(errors, /wrong.service.ts: \.service\.ts file must live in services\//);
    assert.match(errors, /wrong.repository.ts: \.repository\.ts file must live in repositories\//);
    assert.match(errors, /wrong.select.ts: \.select\.ts file must live in selects\//);
    assert.match(errors, /wrong.types.ts: \.types\.ts file must live in types\//);
  });
});

test('checks native ESM imports in domain files including barrel exports', () => {
  fixture(({ write, check }) => {
    const badAlias = '@' + 'src/common/example';
    write(
      'src/core/example/services/example.service.ts',
      "import { Bad } from '" +
        badAlias +
        "';\nimport { Broken } from '../types/example.types';\nexport class ExampleService {}",
    );
    write(
      'src/core/example/repositories/index.ts',
      "export { ExampleRepository } from './example.repository';",
    );
    write(
      'src/core/example/types/example.types.ts',
      "import { Prisma } from '" + '#prisma' + "/client.js'; export type Item = string;",
    );

    const errors = check().join('\n');
    assert.match(errors, /use canonical native aliases/);
    assert.match(errors, /relative ESM import needs \.js/);
    assert.match(errors, /native alias must omit \.js\/\.ts/);
  });
});

test('disallows domain-to-controller and persistence-to-service dependencies', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/services/example.service.ts',
      "import { ExampleController } from '../controllers/example.controller.js';",
    );
    write(
      'src/core/example/repositories/example.repository.ts',
      "import { ExampleService } from '../services/example.service.js';",
    );
    write(
      'src/core/example/selects/example.select.ts',
      "import { ExampleService } from '#core/example/services/example.service';",
    );
    write(
      'src/core/example/types/example.types.ts',
      "import type { ExampleController } from '../controllers/example.controller.js';",
    );

    const errors = check().join('\n');
    assert.match(errors, /services\/ must not import controllers\//);
    assert.match(errors, /repositories\/ must not import services\//);
    assert.match(errors, /selects\/ must not import services\//);
    assert.match(errors, /types\/ must not import controllers\//);
  });
});

test('rejects cross-feature relative imports from repositories', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/repositories/example.repository.ts',
      "import { Other } from '../../other/repositories/other.repository.js';",
    );
    assert.match(check().join('\n'), /cross-feature relative import/);
  });
});

test('type-only controller import does not satisfy required runtime registration', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/example.module.ts',
      "import type { ExampleController } from './controllers/example.controller.js';\n" +
        '@Module({ controllers: [ExampleController] }) export class ExampleModule {}',
    );
    assert.match(check().join('\n'), /import controller directly/);
  });
});

test('rejects wrong ESM extensions in re-exports from domain barrels', () => {
  fixture(({ write, check }) => {
    write('src/core/example/services/index.ts', "export * from './example.service';");
    assert.match(check().join('\n'), /relative ESM import needs \.js/);
  });
});

test('rejects computed dynamic imports and ignores commented-out imports', () => {
  fixture(({ write, check }) => {
    write(
      'src/core/example/services/example.service.ts',
      "const note = 'import(\\'../controllers/example.controller\\')';\n" +
        "// import { X } from '../controllers/missing.controller';\n" +
        'export const load = (name) => import(name);',
    );
    const violations = check().join('\n');
    assert.match(violations, /computed dynamic import cannot be checked statically/);
    assert.doesNotMatch(violations, /missing.controller/);
    assert.doesNotMatch(violations, /relative ESM import needs \.js/);
  });
});

function audienceFixture(write) {
  write('src/core/example/api-interfaces.json', '{"audiences":["admin"]}');
  write(
    'src/interfaces/admin/example/controllers/admin-example.controller.ts',
    'export class AdminExampleController {}',
  );
  write(
    'src/interfaces/admin/example/admin-example-api.module.ts',
    "import { AdminExampleController } from './controllers/admin-example.controller.js';\n" +
      '@Module({ controllers: [AdminExampleController] }) export class AdminExampleApiModule {}',
  );
  write('src/interfaces/admin/example/test/controllers/admin-example.controller.spec.ts', '');
  write(
    'src/interfaces/admin/example/test/controllers/admin-example-controller-registry.spec.ts',
    '',
  );
}

test('ADR-010 accepts an explicitly owned audience controller alongside legacy controllers', () => {
  fixture(({ write, check }) => {
    audienceFixture(write);
    assert.deepEqual(check(), []);
  });
});

test('ADR-010 accepts controller-free core only after explicit audience ownership', () => {
  fixture(({ root, write, check }) => {
    audienceFixture(write);
    rmSync(join(root, 'src/core/example/controllers'), { recursive: true });
    rmSync(join(root, 'src/core/example/test/controllers'), { recursive: true });
    write(
      'src/core/example/example.module.ts',
      '@Module({ controllers: [] }) export class ExampleModule {}',
    );
    assert.deepEqual(check(), []);
    rmSync(join(root, 'src/core/example/api-interfaces.json'));
    assert.match(check().join('\n'), /expected controllers\/\*\.controller\.ts/);
    assert.match(check().join('\n'), /missing feature API interface ownership declaration/);
  });
});

test('ADR-010 does not accept an empty or stale ownership declaration', () => {
  fixture(({ write, check }) => {
    write('src/core/example/api-interfaces.json', '{"audiences":["admin","admin"]}');
    assert.match(check().join('\n'), /invalid API interface ownership declaration/);
    write('src/core/example/api-interfaces.json', '{"audiences":["admin"]}');
    assert.match(check().join('\n'), /declared API audience admin has no controller/);
  });
});

test('ADR-010 requires the owning module and both audience test files', () => {
  fixture(({ root, write, check }) => {
    audienceFixture(write);
    rmSync(join(root, 'src/interfaces/admin/example/admin-example-api.module.ts'));
    rmSync(join(root, 'src/interfaces/admin/example/test'), { recursive: true });
    const errors = check().join('\n');
    assert.match(errors, /missing owning API module/);
    assert.match(errors, /missing controller unit test/);
    assert.match(errors, /controller-registry\.spec\.ts/);
  });
});

test('ADR-010 rejects double and foreign controller registration', () => {
  fixture(({ write, check }) => {
    audienceFixture(write);
    write(
      'src/interfaces/admin/example/admin-example-api.module.ts',
      "import { AdminExampleController } from './controllers/admin-example.controller.js';\n" +
        '@Module({ controllers: [AdminExampleController, AdminExampleController] }) export class AdminExampleApiModule {}',
    );
    write(
      'src/app.module.ts',
      "import { AdminExampleController as Duplicate } from './interfaces/admin/example/controllers/admin-example.controller.js';\n" +
        '@Module({ controllers: [Duplicate] }) export class AppModule {}',
    );
    const errors = check().join('\n');
    assert.match(errors, /must be registered exactly once/);
    assert.match(errors, /duplicate API controller registration/);
  });
});

test('ADR-010 rejects type-only and computed audience registrations', () => {
  fixture(({ write, check }) => {
    audienceFixture(write);
    write(
      'src/interfaces/admin/example/admin-example-api.module.ts',
      "import type { AdminExampleController } from './controllers/admin-example.controller.js';\n" +
        '@Module({ controllers: [...controllers] }) export class AdminExampleApiModule {}',
    );
    const errors = check().join('\n');
    assert.match(errors, /registration must be a literal array/);
    assert.match(errors, /import controller directly/);
    assert.match(errors, /must be registered exactly once/);
  });
});

test('ADR-010 rejects misplaced controllers, phantom tests and root controller registration', () => {
  fixture(({ write, check }) => {
    audienceFixture(write);
    write(
      'src/interfaces/admin/example/misplaced.controller.ts',
      'export class MisplacedController {}',
    );
    write('src/interfaces/admin/example/test/controllers/phantom.controller.spec.ts', '');
    write(
      'src/interfaces/api.module.ts',
      '@Module({ controllers: [UnknownController] }) export class ApiModule {}',
    );
    const errors = check().join('\n');
    assert.match(errors, /expected interfaces\/<audience>\/<feature>\/controllers/);
    assert.match(errors, /no matching API controller/);
    assert.match(errors, /unrecognized registered API controller/);
  });
});
