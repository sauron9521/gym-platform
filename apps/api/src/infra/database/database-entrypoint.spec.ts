import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import * as database from '#infra/database/index';
import * as legacyDatabase from '#src/infra/database/index';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

describe('Database infrastructure entrypoint', () => {
  it('exposes only the two existing DI contracts with identical runtime tokens', () => {
    expect(Object.keys(database).sort()).toEqual(['PrismaModule', 'PrismaService']);
    expect(database.PrismaModule).toBe(PrismaModule);
    expect(database.PrismaService).toBe(PrismaService);
    expect(legacyDatabase).toBe(database);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, PrismaModule)).toEqual([PrismaService]);
    expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS, PrismaModule)).toEqual([PrismaService]);
  });
});
