import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PrismaService } from '../../../src/infra/database/index.js';
import { PersistedAdminSessionAuthorityService } from '../../../src/core/authentication/services/persisted-admin-session-authority.service.js';
import { persistedAdminTotpMetadata } from '../../../src/core/authentication/policies/persisted-admin-session.policy.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Persisted Admin session authority (internal PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let service: PersistedAdminSessionAuthorityService;
  const ids: string[] = [];
  let grantorId: string;
  const required = ['admin.console.read', 'admin.roles.assign'] as const;

  async function account(role: 'ATHLETE' | 'ADMIN') {
    const id = randomUUID();
    await prisma.user.create({
      data: { id, email: `session-fence-${id}@example.test`, role, passwordHash: 'fixture-only' },
    });
    ids.push(id);
    return id;
  }

  async function fixture(role: 'ATHLETE' | 'ADMIN' = 'ATHLETE') {
    const userId = await account(role);
    const membership = await prisma.adminMembership.create({
      data: {
        userId,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        origin: 'EXPLICIT_ASSIGNMENT',
        grantedAt: new Date(),
        grantedById: grantorId,
      },
    });
    // Synthetic persisted assurance fixture, not actual TOTP proof or live issuance.
    await prisma.mfaAuthenticator.create({
      data: { userId, secret: 'fixture-only', confirmed: true },
    });
    const token = randomBytes(32).toString('base64url');
    const sessionId = createHash('sha256').update(token).digest('base64url');
    const now = new Date();
    await prisma.session.create({
      data: {
        id: sessionId,
        userId,
        createdAt: now,
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
        mfa: 'verified',
        metadata: persistedAdminTotpMetadata(membership.sessionEpoch),
      },
    });
    return { userId, sessionId, token, membership };
  }

  beforeAll(async () => {
    useTestDatabase();
    const { AppModule } = await import('../../../src/app.module.js');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    app
      .get(ConfigService)
      .set('MFA_ENCRYPTION_KEYS', createHash('sha256').update('fixture key').digest('base64url'));
    service = app.get(PersistedAdminSessionAuthorityService);
    grantorId = await account('ADMIN');
  }, 30_000);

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

  const permits = (principal: { userId: string; sessionId: string }) =>
    prisma.$transaction((tx) => service.permits(tx, principal, required));

  it('requires current persisted authority and the exact stored verified session', async () => {
    const principal = await fixture();
    expect(await permits(principal)).toBe(true);
    expect(await permits({ ...principal, userId: grantorId })).toBe(false);
    expect(await permits({ ...principal, sessionId: randomUUID() })).toBe(false);
    await prisma.mfaAuthenticator.update({
      where: { userId: principal.userId },
      data: { confirmed: false },
    });
    expect(await permits(principal)).toBe(false);
    await prisma.mfaAuthenticator.update({
      where: { userId: principal.userId },
      data: { confirmed: true },
    });
    await prisma.session.update({
      where: { id: principal.sessionId },
      data: {
        metadata: { purpose: 'admin', adminMfaFlow: 'challenge-v1', adminMfaMethod: 'totp' },
      },
    });
    expect(await permits(principal)).toBe(false);
  });

  it('invalidates an old session even on same-role raw updates and regrant', async () => {
    const principal = await fixture('ADMIN');
    expect(await permits(principal)).toBe(true);
    await prisma.$executeRaw`UPDATE admin_memberships SET role = role WHERE user_id = ${principal.userId}`;
    const afterUpdate = await prisma.adminMembership.findUniqueOrThrow({
      where: { userId: principal.userId },
    });
    expect(afterUpdate.sessionEpoch).not.toBe(principal.membership.sessionEpoch);
    expect(await permits(principal)).toBe(false);
    await prisma.adminMembership.update({
      where: { userId: principal.userId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedById: grantorId,
      },
    });
    expect(await permits(principal)).toBe(false);
    const regrant = await prisma.adminMembership.update({
      where: { userId: principal.userId },
      data: {
        status: 'ACTIVE',
        revokedAt: null,
        revokedById: null,
        sessionEpoch: principal.membership.sessionEpoch,
      },
    });
    expect(regrant.sessionEpoch).not.toBe(principal.membership.sessionEpoch);
    expect(await permits(principal)).toBe(false);
  });

  it('never reuses an explicitly supplied epoch when replacing a row', async () => {
    const principal = await fixture();
    await prisma.adminMembership.delete({ where: { userId: principal.userId } });
    const replacement = await prisma.adminMembership.create({
      data: {
        userId: principal.userId,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        origin: 'EXPLICIT_ASSIGNMENT',
        grantedAt: new Date(),
        grantedById: grantorId,
        sessionEpoch: principal.membership.sessionEpoch,
      },
    });
    expect(replacement.sessionEpoch).not.toBe(principal.membership.sessionEpoch);
    expect(await permits(principal)).toBe(false);
  });

  it('rejects current account suspension and credential fence', async () => {
    const principal = await fixture();
    await prisma.user.update({ where: { id: principal.userId }, data: { status: 'SUSPENDED' } });
    expect(await permits(principal)).toBe(false);
    await prisma.user.update({
      where: { id: principal.userId },
      data: {
        status: 'ACTIVE',
        authInvalidatedAt: new Date(),
      },
    });
    expect(await permits(principal)).toBe(false);
  });

  it('retains owner, membership and exact session locks and denies contention', async () => {
    const principal = await fixture();
    await prisma.$transaction(
      async (tx) => {
        expect(await service.permits(tx, principal, required)).toBe(true);
        for (const table of ['users', 'admin_memberships', 'sessions'] as const) {
          await expect(
            prisma.$transaction(async (other) => {
              if (table === 'users')
                await other.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId} FOR UPDATE NOWAIT`;
              else if (table === 'admin_memberships')
                await other.$queryRaw`SELECT user_id FROM admin_memberships WHERE user_id = ${principal.userId} FOR UPDATE NOWAIT`;
              else
                await other.$queryRaw`SELECT id FROM sessions WHERE id = ${principal.sessionId} FOR UPDATE NOWAIT`;
            }),
          ).rejects.toThrow();
        }
      },
      { timeout: 10_000 },
    );
    await prisma.$transaction(
      async (holder) => {
        await holder.$queryRaw`SELECT id FROM sessions WHERE id = ${principal.sessionId} FOR UPDATE`;
        expect(
          await prisma.$transaction((tx) =>
            service.permits(tx, principal, required, 'skip-locked'),
          ),
        ).toBe(false);
        await holder.session.delete({ where: { id: principal.sessionId } });
      },
      { timeout: 10_000 },
    );
    expect(await permits(principal)).toBe(false);
  });

  it('keeps future-format sessions out of both live cookie realms', async () => {
    const principal = await fixture('ADMIN');
    expect(await permits(principal)).toBe(true);
    const admin = await request(app.getHttpServer())
      .get('/auth/admin-session')
      .set('Cookie', `__Host-admin-sid=${principal.token}`);
    expect(admin.status).toBe(401);
    const ordinary = await request(app.getHttpServer())
      .get('/users/me')
      .set('Cookie', `__Host-sid=${principal.token}`);
    expect(ordinary.status).toBe(401);
  });
});
