import { createHash, randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AppConfigService } from '../../../src/common/config/app-config.types.js';
import {
  ADMIN_MEMBERSHIP_READER,
  type AdminMembershipReader,
} from '../../../src/core/accounts/public-api.js';
import { AdminMfaEnrollmentService } from '../../../src/core/authentication/services/admin-mfa-enrollment.service.js';
import { AuthAccountThrottleService } from '../../../src/core/authentication/services/auth-account-throttle.service.js';
import { PersistedAdminMfaChallengeService } from '../../../src/core/authentication/services/persisted-admin-mfa-challenge.service.js';
import { PersistedAdminSessionAuthorityService } from '../../../src/core/authentication/services/persisted-admin-session-authority.service.js';
import { PersistedAdminChallengeSessionStore } from '../../../src/core/authentication/stores/persisted-admin-challenge-session.store.js';
import { PrismaMfaStore } from '../../../src/core/authentication/stores/prisma-mfa.store.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';
import { codeAt } from '../../utility/totp-code.js';

const domain = `membership-mfa-${randomUUID()}.test`;
const password = 'Test-only membership MFA password';
const keyring = createHash('sha256').update('membership MFA integration key').digest('base64url');

describe('Persisted Admin MFA challenge (internal PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let service: PersistedAdminMfaChallengeService;
  let grantorId: string;
  let hash: string;

  async function account() {
    const id = randomUUID();
    await prisma.user.create({
      data: { id, email: `${id}@${domain}`, passwordHash: hash, role: 'ADMIN' },
    });
    return id;
  }

  async function enrolled() {
    const userId = await account();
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
    const sessionId = randomUUID();
    const now = new Date();
    await prisma.session.create({
      data: {
        id: sessionId,
        userId,
        createdAt: now,
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + 3_600_000),
        metadata: { purpose: 'admin' },
      },
    });
    const enrollment = app.get(AdminMfaEnrollmentService);
    const principal = { userId, sessionId };
    const result = await enrollment.begin(principal, password);
    const step = Math.floor(Date.now() / 30_000) - 1;
    const confirmed = await enrollment.confirm(principal, codeAt(result.secret, step));
    if (!confirmed) throw new Error('Test enrollment failed');
    return { userId, secret: result.secret, membership };
  }

  function successCount(userId: string) {
    return prisma.mfaLifecycleAudit.count({
      where: { userId, action: 'ADMIN_TOTP_CHALLENGE_VERIFIED' },
    });
  }

  beforeAll(async () => {
    useTestDatabase();
    const { AppModule } = await import('../../../src/app.module.js');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const config = app.get<AppConfigService>(ConfigService);
    config.set('MFA_ENCRYPTION_KEYS', keyring);
    const passwords = app.get(PasswordHasher);
    hash = await passwords.hash(password);
    grantorId = await account();
    service = new PersistedAdminMfaChallengeService(
      prisma,
      app.get<AdminMembershipReader>(ADMIN_MEMBERSHIP_READER),
      app.get(PrismaMfaStore),
      passwords,
      app.get(AuthAccountThrottleService),
      config,
    );
  }, 30_000);

  afterAll(async () => {
    try {
      if (prisma) {
        const users = await prisma.user.findMany({
          where: { email: { endsWith: `@${domain}` } },
          select: { id: true },
        });
        const ids = users.map((user) => user.id);
        await prisma.outboxEvent.deleteMany({ where: { actorUserId: { in: ids } } });
        await prisma.mfaLifecycleAudit.deleteMany({ where: { userId: { in: ids } } });
        await prisma.adminMembership.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    } finally {
      await app?.close();
    }
  }, 20_000);

  it('issues pending and verified records using actual password and TOTP proof', async () => {
    const owner = await enrolled();
    expect(await service.begin(owner.userId, 'incorrect')).toBeNull();
    const pending = (await service.begin(owner.userId, password))!;
    expect(pending.session.mfa).toBe('pending');
    const digest = createHash('sha256').update(pending.token).digest('base64url');
    expect(pending.session.id).toBe(digest);
    expect(pending.session.metadata).toMatchObject({
      purpose: 'admin',
      adminMfaFlow: 'membership-v2',
      adminMembershipEpoch: owner.membership.sessionEpoch,
    });
    const verified = (await service.complete(pending.token, codeAt(owner.secret)))!;
    expect(verified.session.id).not.toBe(pending.session.id);
    expect(verified.session.createdAt).toEqual(pending.session.createdAt);
    expect(verified.session.metadata).toMatchObject({ adminMfaMethod: 'totp' });
    expect(await prisma.session.findUnique({ where: { id: pending.session.id } })).toBeNull();
    expect(await prisma.session.findUnique({ where: { id: verified.session.id } })).toMatchObject({
      mfa: 'verified',
      userId: owner.userId,
    });
    const authority = app.get(PersistedAdminSessionAuthorityService);
    const principal = { userId: owner.userId, sessionId: verified.session.id };
    expect(
      await prisma.$transaction((tx) => authority.permits(tx, principal, ['admin.console.read'])),
    ).toBe(true);
    expect(await service.complete(pending.token, codeAt(owner.secret))).toBeNull();
    expect(await successCount(owner.userId)).toBe(1);

    const admin = await request(app.getHttpServer())
      .get('/auth/admin-session')
      .set('Cookie', `__Host-admin-sid=${verified.token}`);
    expect(admin.status).toBe(401);
    const ordinary = await request(app.getHttpServer())
      .get('/users/me')
      .set('Cookie', `__Host-sid=${verified.token}`);
    expect(ordinary.status).toBe(401);
  });

  it('allows only one TOTP step across two concurrent pending tokens', async () => {
    const owner = await enrolled();
    const first = (await service.begin(owner.userId, password))!;
    const second = (await service.begin(owner.userId, password))!;
    const step = Math.floor(Date.now() / 30_000);
    const code = codeAt(owner.secret, step);
    const results = await Promise.all([
      service.complete(first.token, code),
      service.complete(second.token, code),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const loser = results[0] ? second : first;
    expect(await service.complete(loser.token, code)).toBeNull();
    expect(await prisma.session.findUnique({ where: { id: loser.session.id } })).toMatchObject({
      mfa: 'pending',
    });
    expect(
      await prisma.mfaAuthenticator.findUniqueOrThrow({ where: { userId: owner.userId } }),
    ).toMatchObject({ lastUsedStep: step });
    expect(await successCount(owner.userId)).toBe(1);
    const verified = await prisma.session.count({
      where: { userId: owner.userId, mfa: 'verified' },
    });
    expect(verified).toBe(1);
  });

  it('rejects old pending tokens after membership revocation and regrant', async () => {
    const owner = await enrolled();
    const pending = (await service.begin(owner.userId, password))!;
    await prisma.adminMembership.update({
      where: { userId: owner.userId },
      data: { status: 'REVOKED', revokedAt: new Date(), revokedById: grantorId },
    });
    expect(await service.begin(owner.userId, password)).toBeNull();
    expect(await service.complete(pending.token, codeAt(owner.secret))).toBeNull();
    const regrant = await prisma.adminMembership.update({
      where: { userId: owner.userId },
      data: { status: 'ACTIVE', revokedAt: null, revokedById: null },
    });
    expect(regrant.sessionEpoch).not.toBe(owner.membership.sessionEpoch);
    expect(await service.complete(pending.token, codeAt(owner.secret))).toBeNull();
    expect(await successCount(owner.userId)).toBe(0);
  });

  it('rolls back a real TOTP claim and session replacement on late failure', async () => {
    const owner = await enrolled();
    const pending = (await service.begin(owner.userId, password))!;
    const where = { userId: owner.userId };
    const before = await prisma.mfaAuthenticator.findUniqueOrThrow({ where });
    const rotate = PersistedAdminChallengeSessionStore.prototype.rotateAfterTotp;
    const failure = vi
      .spyOn(PersistedAdminChallengeSessionStore.prototype, 'rotateAfterTotp')
      .mockImplementationOnce(async function (this: PersistedAdminChallengeSessionStore, id, next) {
        const rotated = await rotate.call(this, id, next);
        if (!rotated) throw new Error('Expected test rotation');
        throw new Error('Test late transaction failure');
      });
    const code = codeAt(owner.secret);
    try {
      await expect(service.complete(pending.token, code)).rejects.toThrow(
        'Test late transaction failure',
      );
    } finally {
      failure.mockRestore();
    }
    expect(await prisma.mfaAuthenticator.findUniqueOrThrow({ where })).toEqual(before);
    expect(await prisma.session.findUnique({ where: { id: pending.session.id } })).toMatchObject({
      mfa: 'pending',
    });
    expect(await prisma.session.count({ where: { ...where, mfa: 'verified' } })).toBe(0);
    expect(await successCount(owner.userId)).toBe(0);
    expect((await service.complete(pending.token, code))?.session.mfa).toBe('verified');
    expect(await successCount(owner.userId)).toBe(1);
  });
});
