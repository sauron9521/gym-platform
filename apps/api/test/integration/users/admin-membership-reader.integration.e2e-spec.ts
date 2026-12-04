import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountsModule } from '../../../src/core/accounts/accounts.module.js';
import {
  ADMIN_MEMBERSHIP_READER,
  ACCOUNT_CAPABILITIES_READER,
  type AccountCapabilitiesReader,
  type AdminMembershipReader,
} from '../../../src/core/accounts/public-api.js';
import { UsersService } from '../../../src/core/accounts/services/users.service.js';
import { PrismaModule, PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Persisted Admin membership reader (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let reader: AdminMembershipReader;
  let capabilities: AccountCapabilitiesReader;
  let grantor: string;
  const ids: string[] = [];
  async function account(role: 'ATHLETE' | 'TRAINER' | 'ADMIN') {
    const id = randomUUID();
    await prisma.user.create({
      data: { id, email: `staff-reader-${id}@example.test`, role, passwordHash: 'fixture-only' },
    });
    ids.push(id);
    return id;
  }
  async function activeMembership(
    userId: string,
    role: 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' = 'ADMIN',
  ) {
    return prisma.adminMembership.create({
      data: {
        userId,
        role,
        status: 'ACTIVE',
        origin: 'EXPLICIT_ASSIGNMENT',
        grantedAt: new Date(),
        grantedById: grantor,
      },
    });
  }
  beforeAll(async () => {
    useTestDatabase();
    const module = await Test.createTestingModule({
      imports: [await ConfigModule.forRoot({ isGlobal: true }), PrismaModule, AccountsModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    reader = app.get<AdminMembershipReader>(ADMIN_MEMBERSHIP_READER);
    capabilities = app.get<AccountCapabilitiesReader>(ACCOUNT_CAPABILITIES_READER);
    grantor = await account('ADMIN');
  }, 20_000);
  afterAll(async () => {
    try {
      if (prisma && ids.length) {
        await prisma.adminMembership.deleteMany({ where: { userId: { in: ids } } });
        await prisma.trainerProfile.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    } finally {
      await app?.close();
    }
  }, 20_000);
  it('reads only active membership independently of legacy role without switching live capabilities', async () => {
    const athlete = await account('ATHLETE');
    const legacy = await account('ADMIN');
    expect(await reader.readCurrentStaffRole(legacy)).toBeNull();
    await prisma.adminMembership.create({
      data: { userId: legacy, origin: 'LEGACY_ADMIN_INVENTORY' },
    });
    expect(await reader.readCurrentStaffRole(legacy)).toBeNull();
    for (const role of ['ADMIN', 'MODERATOR', 'SUPER_ADMIN'] as const) {
      const id = role === 'ADMIN' ? athlete : await account('ATHLETE');
      await activeMembership(id, role);
      expect(await reader.readCurrentStaffRole(id)).toBe(role);
      await expect(
        prisma.$transaction((tx) => reader.readCurrentStaffRoleForWrite(tx, id)),
      ).resolves.toBe(role);
      expect(await app.get(UsersService).getAccountCapabilities(id)).toEqual({
        athlete: true,
        trainer: false,
        admin: false,
      });
    }
    expect(await reader.readCurrentStaffRole(randomUUID())).toBeNull();
  });
  it.each([
    ['ATHLETE', null, true, false, false],
    ['ATHLETE', true, true, true, false],
    ['ATHLETE', false, true, false, false],
    ['TRAINER', null, true, true, false],
    ['TRAINER', true, true, true, false],
    ['TRAINER', false, true, false, false],
    ['ADMIN', null, false, false, true],
    ['ADMIN', true, false, false, true],
    ['ADMIN', false, false, false, true],
  ] as const)(
    'preserves read/write projection parity for role=%s profile=%s across staff lifecycle',
    async (role, profile, athlete, trainer, admin) => {
      const id = await account(role);
      if (profile !== null) {
        await prisma.trainerProfile.create({
          data: {
            userId: id,
            isActive: profile,
            ...(profile ? { approvedAt: new Date(), approvedById: grantor } : {}),
          },
        });
      }
      const expected = { athlete, trainer, admin };
      const assertParity = async () => {
        expect(await capabilities.getAccountCapabilities(id)).toEqual(expected);
        expect(
          await prisma.$transaction((tx) => capabilities.getAccountCapabilitiesForWrite(tx, id)),
        ).toEqual(expected);
        expect(
          await prisma.$transaction((tx) =>
            capabilities.getAccountCapabilitiesForWrite(tx, id, 'skip-locked'),
          ),
        ).toEqual(expected);
        expect(await app.get(UsersService).hasTrainerCapability(id)).toBe(trainer);
      };
      await assertParity();
      if (role === 'ADMIN') {
        await prisma.adminMembership.create({
          data: { userId: id, origin: 'LEGACY_ADMIN_INVENTORY' },
        });
        await assertParity();
        await prisma.adminMembership.delete({ where: { userId: id } });
      }
      const membership = await activeMembership(id, 'SUPER_ADMIN');
      await assertParity();
      await prisma.adminMembership.update({
        where: { userId: id },
        data: { role: 'MODERATOR' },
      });
      await assertParity();
      await prisma.adminMembership.update({
        where: { userId: id },
        data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor },
      });
      await assertParity();
    },
  );

  it('denies ineligible account snapshots regardless of membership or trainer approval', async () => {
    const id = await account('ATHLETE');
    await prisma.trainerProfile.create({
      data: { userId: id, isActive: true, approvedAt: new Date(), approvedById: grantor },
    });
    await activeMembership(id);
    const assertDenied = async (userId: string) => {
      await expect(capabilities.getAccountCapabilities(userId)).rejects.toMatchObject({
        status: 404,
      });
      await expect(
        prisma.$transaction((tx) => capabilities.getAccountCapabilitiesForWrite(tx, userId)),
      ).rejects.toMatchObject({ status: 404 });
      expect(await app.get(UsersService).hasTrainerCapability(userId)).toBe(false);
    };
    await assertDenied(randomUUID());
    await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
    await assertDenied(id);
    await prisma.user.update({ where: { id }, data: { status: 'ACTIVE', deletedAt: new Date() } });
    await assertDenied(id);
  });

  it('does not confuse a contested TrainerProfile with the legacy profile-less fallback', async () => {
    const id = await account('TRAINER');
    await prisma.trainerProfile.create({
      data: { userId: id, isActive: true, approvedAt: new Date(), approvedById: grantor },
    });
    await activeMembership(id);
    await prisma.$transaction(
      async (holder) => {
        await holder.trainerProfile.update({
          where: { userId: id },
          data: { isActive: false, revokedAt: new Date(), revokedById: grantor },
        });
        expect(await capabilities.getAccountCapabilities(id)).toEqual({
          athlete: true,
          trainer: true,
          admin: false,
        });
        await expect(
          prisma.$transaction((tx) =>
            capabilities.getAccountCapabilitiesForWrite(tx, id, 'skip-locked'),
          ),
        ).rejects.toMatchObject({ status: 404 });
      },
      { timeout: 10_000 },
    );
    expect(await capabilities.getAccountCapabilities(id)).toEqual({
      athlete: true,
      trainer: false,
      admin: false,
    });
    expect(
      await prisma.$transaction((tx) => capabilities.getAccountCapabilitiesForWrite(tx, id)),
    ).toEqual({ athlete: true, trainer: false, admin: false });
  });

  it('denies suspended, deleted and revoked persisted memberships', async () => {
    const id = await account('ADMIN');
    const membership = await activeMembership(id, 'SUPER_ADMIN');
    const deny = async () => {
      expect(await reader.readCurrentStaffRole(id)).toBeNull();
      expect(
        await prisma.$transaction((tx) => reader.readCurrentStaffRoleForWrite(tx, id)),
      ).toBeNull();
    };
    await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
    await deny();
    await prisma.user.update({ where: { id }, data: { status: 'ACTIVE', deletedAt: new Date() } });
    await deny();
    await prisma.user.update({ where: { id }, data: { deletedAt: null } });
    await prisma.adminMembership.update({
      where: { userId: id },
      data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor },
    });
    await deny();
  });
  it.each(['account', 'membership'] as const)(
    'fails closed on held %s lock and sees committed revocation',
    async (target) => {
      const id = await account('ATHLETE');
      const membership = await activeMembership(id, 'SUPER_ADMIN');
      await prisma.$transaction(
        async (holder) => {
          if (target === 'account')
            await holder.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
          else
            await holder.adminMembership.update({
              where: { userId: id },
              data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor },
            });
          // Ordinary read sees the last committed state, locked read must deny.
          expect(await reader.readCurrentStaffRole(id)).toBe('SUPER_ADMIN');
          await expect(
            prisma.$transaction((tx) => reader.readCurrentStaffRoleForWrite(tx, id, 'skip-locked')),
          ).resolves.toBeNull();
        },
        { timeout: 10_000 },
      );
      expect(await reader.readCurrentStaffRole(id)).toBeNull();
      expect(
        await prisma.$transaction((tx) => reader.readCurrentStaffRoleForWrite(tx, id)),
      ).toBeNull();
    },
  );
  it('checks the canonical cumulative permission map for current memberships, not legacy roles', async () => {
    const legacy = await account('ADMIN');
    expect(await reader.hasCurrentPermissions(legacy, ['admin.console.read'])).toBe(false);
    await prisma.adminMembership.create({
      data: { userId: legacy, origin: 'LEGACY_ADMIN_INVENTORY' },
    });
    expect(await reader.hasCurrentPermissions(legacy, ['admin.console.read'])).toBe(false);
    for (const role of ['ADMIN', 'MODERATOR', 'SUPER_ADMIN'] as const) {
      const id = await account('ATHLETE');
      await activeMembership(id, role);
      expect(await reader.hasCurrentPermissions(id, ['admin.console.read'])).toBe(
        role !== 'MODERATOR',
      );
      const required = ['admin.console.read', 'admin.accounts.manage'] as const;
      expect(await reader.hasCurrentPermissions(id, required)).toBe(role === 'SUPER_ADMIN');
      expect(
        await prisma.$transaction((tx) => reader.hasCurrentPermissionsForWrite(tx, id, required)),
      ).toBe(role === 'SUPER_ADMIN');
      expect(await reader.hasCurrentPermissions(id, [])).toBe(false);
      expect(await app.get(UsersService).getAccountCapabilities(id)).toEqual({
        athlete: true,
        trainer: false,
        admin: false,
      });
    }
  });
  it('denies contested permission checks and rechecks demotion, suspension and revocation after commit', async () => {
    const id = await account('ADMIN');
    const membership = await activeMembership(id, 'SUPER_ADMIN');
    const required = ['admin.console.read', 'admin.roles.assign'] as const;
    expect(await reader.hasCurrentPermissions(id, required)).toBe(true);
    await prisma.$transaction(
      async (holder) => {
        await holder.adminMembership.update({ where: { userId: id }, data: { role: 'ADMIN' } });
        expect(await reader.hasCurrentPermissions(id, required)).toBe(true);
        expect(
          await prisma.$transaction((tx) =>
            reader.hasCurrentPermissionsForWrite(tx, id, required, 'skip-locked'),
          ),
        ).toBe(false);
      },
      { timeout: 10_000 },
    );
    expect(await reader.hasCurrentPermissions(id, required)).toBe(false);
    expect(await reader.hasCurrentPermissions(id, ['admin.console.read'])).toBe(true);
    await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
    expect(await reader.hasCurrentPermissions(id, ['admin.console.read'])).toBe(false);
    await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });
    await prisma.adminMembership.update({
      where: { userId: id },
      data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor },
    });
    expect(await reader.hasCurrentPermissions(id, ['admin.console.read'])).toBe(false);
    expect(
      await prisma.$transaction((tx) =>
        reader.hasCurrentPermissionsForWrite(tx, id, ['admin.console.read']),
      ),
    ).toBe(false);
  });
  it('retains both row locks through the calling transaction', async () => {
    const id = await account('ATHLETE');
    await activeMembership(id);
    await prisma.$transaction(
      async (tx) => {
        expect(await reader.readCurrentStaffRoleForWrite(tx, id)).toBe('ADMIN');
        for (const table of ['users', 'admin_memberships'] as const) {
          // Separate transaction; NOWAIT proves the reader's row lock is held.
          await expect(
            prisma.$transaction(async (other) => {
              if (table === 'users')
                await other.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE NOWAIT`;
              else
                await other.$queryRaw`SELECT user_id FROM admin_memberships WHERE user_id = ${id} FOR UPDATE NOWAIT`;
            }),
          ).rejects.toThrow();
        }
      },
      { timeout: 10_000 },
    );
    expect(await reader.readCurrentStaffRole(id)).toBe('ADMIN');
  });
});
