import { createHash, randomBytes } from 'node:crypto';
import type { SessionRecord } from '@nestjs/authentication';
import { describe, expect, it, vi } from 'vitest';
import {
  PersistedAdminCookieAuthService,
  readPersistedAdminCookie,
} from '../services/persisted-admin-cookie-auth.service.js';
import {
  persistedAdminPendingMetadata,
  persistedAdminTotpMetadata,
} from '../policies/persisted-admin-session.policy.js';

const origin = 'https://admin.example.test';
const epoch = 'f09d7567-626e-45d8-99f1-829ce4204fbd';
const token = randomBytes(32).toString('base64url');

function issue(state: 'pending' | 'verified') {
  const raw = randomBytes(32).toString('base64url');
  const now = new Date();
  const session: SessionRecord = {
    id: createHash('sha256').update(raw).digest('base64url'),
    userId: 'owner',
    mfa: state,
    createdAt: now,
    lastActiveAt: now,
    expiresAt: new Date(now.getTime() + 60_000),
    metadata:
      state === 'pending'
        ? persistedAdminPendingMetadata(epoch)
        : persistedAdminTotpMetadata(epoch),
  };
  return { token: raw, session };
}

function setup() {
  const config = { get: () => origin, getOrThrow: () => origin };
  const challenges = { begin: vi.fn(), complete: vi.fn() };
  const service = new PersistedAdminCookieAuthService(config as never, challenges as never);
  const response = { append: vi.fn() };
  const request = {
    method: 'POST',
    headers: { origin, cookie: `__Host-admin-sid=${token}` },
  };
  return { service, challenges, response, request };
}

describe('persisted Admin browser boundary', () => {
  it('reads one canonical dedicated cookie only', () => {
    const { request } = setup();
    expect(readPersistedAdminCookie(request)).toBe(token);
    for (const cookie of [
      `__Host-sid=${token}`,
      `__Host-admin-sid=${token}; __Host-admin-sid=${token}`,
      `__Host-admin-sid=; __Host-admin-sid=${token}`,
      '__Host-admin-sid=bad',
      `__Host-admin-sid="%${token}"`,
      `__Host-admin-sid=${'B'.repeat(43)}`,
    ]) {
      expect(readPersistedAdminCookie({ ...request, headers: { cookie } })).toBeNull();
    }
    const cookie = `__Host-sid=ordinary; __Host-admin-sid=${token}`;
    expect(readPersistedAdminCookie({ ...request, headers: { cookie } })).toBe(token);
  });

  it('requires a trusted explicit POST Origin before proof', async () => {
    const { service, challenges, response } = setup();
    for (const request of [
      { method: 'GET', headers: { origin } },
      { method: 'POST', headers: {} },
      { method: 'POST', headers: { origin: 'https://app.example.test' } },
      { method: 'POST', headers: { origin, referer: 'https://foreign.example.test/' } },
    ]) {
      await expect(
        service.begin('owner', 'password', request, response as never),
      ).rejects.toThrow();
      await expect(service.complete('123456', request, response as never)).rejects.toThrow();
    }
    expect(challenges.begin).not.toHaveBeenCalled();
    expect(challenges.complete).not.toHaveBeenCalled();
    expect(response.append).not.toHaveBeenCalled();
  });

  it('issues only a secure host-only cookie and no raw token in the result', async () => {
    const { service, challenges, response, request } = setup();
    const issued = issue('pending');
    challenges.begin.mockResolvedValueOnce(issued);
    const result = await service.begin('owner', 'password', request, response as never);
    expect(result).toEqual({ mfaRequired: true });
    expect(challenges.begin).toHaveBeenCalledWith('owner', 'password');
    const cookie = String(response.append.mock.calls[0]?.[1]);
    expect(cookie).toContain(`__Host-admin-sid=${issued.token}; Max-Age=`);
    expect(cookie).toContain('; Path=/; Secure; HttpOnly; SameSite=Strict');
    expect(cookie).not.toContain('Domain=');
    expect(cookie).not.toContain('__Host-sid=');
    const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)?.[1]);
    expect(maxAge).toBeGreaterThan(0);
    expect(maxAge).toBeLessThanOrEqual(60);
  });

  it('rotates only after committed TOTP and never reads the ordinary cookie', async () => {
    const { service, challenges, response, request } = setup();
    const rotated = issue('verified');
    challenges.complete.mockResolvedValueOnce(rotated);
    expect(await service.complete('123456', request, response as never)).toEqual({
      mfaRequired: false,
    });
    expect(challenges.complete).toHaveBeenCalledWith(token, '123456');
    expect(response.append).toHaveBeenCalledWith(
      'Set-Cookie',
      expect.stringContaining(`__Host-admin-sid=${rotated.token};`),
    );
    response.append.mockClear();
    challenges.complete.mockResolvedValueOnce(null);
    expect(await service.complete('123456', request, response as never)).toBeNull();
    expect(response.append).not.toHaveBeenCalled();
  });

  it('rejects a malformed verified epoch and a reused token before setting a cookie', async () => {
    const { service, challenges, response, request } = setup();
    const rotated = issue('verified');
    challenges.complete.mockResolvedValueOnce({
      ...rotated,
      session: {
        ...rotated.session,
        metadata: { ...rotated.session.metadata, adminMembershipEpoch: 'bad' },
      },
    });
    await expect(service.complete('123456', request, response as never)).rejects.toThrow();
    challenges.complete.mockResolvedValueOnce({ ...rotated, token });
    await expect(service.complete('123456', request, response as never)).rejects.toThrow();
    expect(response.append).not.toHaveBeenCalled();
  });

  it('does not call proof for malformed codes or missing dedicated cookies', async () => {
    const { service, challenges, response, request } = setup();
    expect(await service.complete('invalid', request, response as never)).toBeNull();
    const ordinary = { method: 'POST', headers: { origin, cookie: `__Host-sid=${token}` } };
    expect(await service.complete('123456', ordinary, response as never)).toBeNull();
    expect(challenges.complete).not.toHaveBeenCalled();
    expect(response.append).not.toHaveBeenCalled();
  });

  it('rejects inconsistent proof records before writing any cookie', async () => {
    const { service, challenges, response, request } = setup();
    const issued = issue('pending');
    for (const session of [
      { ...issued.session, id: 'different' },
      { ...issued.session, metadata: { purpose: 'admin', adminMfaFlow: 'challenge-v1' } },
      { ...issued.session, expiresAt: new Date(0) },
      { ...issued.session, userId: '' },
      { ...issued.session, metadata: { ...issued.session.metadata, adminMembershipEpoch: 'bad' } },
      { ...issued.session, createdAt: new Date(Date.now() + 60_000) },
      { ...issued.session, lastActiveAt: new Date(Date.now() + 60_000) },
      { ...issued.session, createdAt: new Date(Number.NaN) },
    ]) {
      challenges.begin.mockResolvedValueOnce({ ...issued, session });
      await expect(
        service.begin('owner', 'password', request, response as never),
      ).rejects.toThrow();
    }
    expect(response.append).not.toHaveBeenCalled();
  });
});
