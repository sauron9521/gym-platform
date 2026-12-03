import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AccountsModule } from '../../../src/core/accounts/accounts.module.js';
import { UsersService } from '../../../src/core/accounts/services/users.service.js';
import { PrismaModule, PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('AdminMembership expand-only storage (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let users: UsersService;
  const ids: string[] = [];

  beforeAll(async () => {
    useTestDatabase();
    const module = await Test.createTestingModule({
      imports: [await ConfigModule.forRoot({ isGlobal: true }), PrismaModule, AccountsModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    users = app.get(UsersService);
  }, 20_000);

  afterAll(async () => {
    try {
      if (prisma && ids.length) {
        await prisma.adminMembership.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    } finally {
      await app?.close();
    }
  }, 20_000);

  async function account(role: 'ATHLETE' | 'ADMIN') {
    const user = await prisma.user.create({
      data: {
        email: `membership-${randomUUID()}@example.test`,
        passwordHash: 'fixture-hash',
        role,
      },
      select: { id: true },
    });
    ids.push(user.id);
    return user.id;
  }

  it('keeps pending legacy inventory unique and without a fabricated grant', async () => {
    const userId = await account('ADMIN');
    const row = await prisma.adminMembership.create({
      data: { userId, origin: 'LEGACY_ADMIN_INVENTORY' },
    });
    expect(row).toMatchObject({
      userId,
      role: 'ADMIN',
      status: 'PENDING_REVIEW',
      grantedAt: null,
      grantedById: null,
      revokedAt: null,
      revokedById: null,
    });
    await expect(
      prisma.adminMembership.create({
        data: { userId, origin: 'LEGACY_ADMIN_INVENTORY' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(await users.getAccountCapabilities(userId)).toEqual({
      athlete: false,
      trainer: false,
      admin: true,
    });
  });

  it('rejects elevated pending rows, missing grant evidence, self grants and invalid revocation', async () => {
    const userId = await account('ATHLETE');
    const grantorId = await account('ADMIN');
    const grantedAt = new Date();
    const base = { userId, origin: 'EXPLICIT_ASSIGNMENT' as const, role: 'SUPER_ADMIN' as const };
    await expect(
      prisma.adminMembership.create({ data: { ...base, origin: 'LEGACY_ADMIN_INVENTORY' } }),
    ).rejects.toThrow();
    await expect(
      prisma.adminMembership.create({ data: { ...base, status: 'ACTIVE' } }),
    ).rejects.toThrow();
    await expect(
      prisma.adminMembership.create({
        data: { ...base, status: 'ACTIVE', grantedAt, grantedById: userId },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.adminMembership.create({
        data: { ...base, status: 'REVOKED', grantedAt, grantedById: grantorId },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.adminMembership.create({
        data: {
          ...base,
          status: 'REVOKED',
          grantedAt,
          grantedById: grantorId,
          revokedAt: new Date(grantedAt.getTime() - 1000),
          revokedById: grantorId,
        },
      }),
    ).rejects.toThrow();
    expect(await prisma.adminMembership.findUnique({ where: { userId } })).toBeNull();
  });

  it('supports a reviewed grant and revocation record without changing live capabilities', async () => {
    const userId = await account('ATHLETE');
    const grantorId = await account('ADMIN');
    const grantedAt = new Date();
    const row = await prisma.adminMembership.create({
      data: {
        userId,
        origin: 'EXPLICIT_ASSIGNMENT',
        role: 'MODERATOR',
        status: 'ACTIVE',
        grantedAt,
        grantedById: grantorId,
      },
    });
    expect(row.status).toBe('ACTIVE');
    expect(await users.getAccountCapabilities(userId)).toEqual({
      athlete: true,
      trainer: false,
      admin: false,
    });
    await expect(prisma.user.delete({ where: { id: grantorId } })).rejects.toMatchObject({
      code: 'P2003',
    });
    const revoked = await prisma.adminMembership.update({
      where: { userId },
      data: { status: 'REVOKED', revokedAt: grantedAt, revokedById: grantorId },
    });
    expect(revoked).toMatchObject({
      status: 'REVOKED',
      grantedById: grantorId,
      revokedById: grantorId,
    });
    expect(await users.getAccountCapabilities(userId)).toEqual({
      athlete: true,
      trainer: false,
      admin: false,
    });
  });
});
