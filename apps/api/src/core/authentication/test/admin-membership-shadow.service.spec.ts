import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '#common/config/app-config.types';
import { envSchema } from '#common/config/env.schema';
import type { AdminMembershipReader } from '#core/accounts/public-api';
import { AdminMembershipShadowService } from '../services/admin-membership-shadow.service.js';

function setup(mode?: string) {
  const compareLegacyPermissions = vi.fn();
  const logger = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  const service = new AdminMembershipShadowService(
    { get: () => mode } as unknown as AppConfigService,
    { compareLegacyPermissions } as unknown as AdminMembershipReader,
  );
  return { service, compareLegacyPermissions, logger, warn };
}
afterEach(() => vi.restoreAllMocks());

describe('Admin Auth membership shadow', () => {
  it.each([undefined, 'off', 'invalid'])('does no diagnostic IO for %s', async (mode) => {
    const { service, compareLegacyPermissions, logger, warn } = setup(mode);
    await service.observe('sign_in', 'private-id');
    expect(compareLegacyPermissions).not.toHaveBeenCalled();
    expect(logger).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
  it('logs bounded comparison counts and boundary only, returning no decision', async () => {
    const { service, compareLegacyPermissions, logger } = setup('compare');
    compareLegacyPermissions.mockResolvedValue({
      legacyOnly: ['admin.console.read'],
      membershipOnly: ['admin.audit.read'],
    });
    await expect(service.observe('session', 'private-id')).resolves.toBeUndefined();
    expect(compareLegacyPermissions).toHaveBeenCalledExactlyOnceWith('private-id');
    expect(logger).toHaveBeenCalledExactlyOnceWith({
      event: 'ADMIN_MEMBERSHIP_SHADOW',
      boundary: 'session',
      legacyOnlyCount: 1,
      membershipOnlyCount: 1,
    });
  });
  it('swallows diagnostic failure without logging details and releases admission slot', async () => {
    const { service, compareLegacyPermissions, warn } = setup('compare');
    compareLegacyPermissions.mockRejectedValueOnce(new Error('private-id and secret config'));
    compareLegacyPermissions.mockResolvedValueOnce({ legacyOnly: [], membershipOnly: [] });
    await expect(service.observe('sign_in', 'private-id')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledExactlyOnceWith({
      event: 'ADMIN_MEMBERSHIP_SHADOW_UNAVAILABLE',
      boundary: 'sign_in',
    });
    await service.observe('session', 'another-id');
    expect(compareLegacyPermissions).toHaveBeenCalledTimes(2);
  });
  it('does not queue another read while one comparison is running', async () => {
    const { service, compareLegacyPermissions } = setup('compare');
    let release!: (value: { legacyOnly: []; membershipOnly: [] }) => void;
    compareLegacyPermissions.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const pending = service.observe('sign_in', 'first');
    await service.observe('session', 'second');
    expect(compareLegacyPermissions).toHaveBeenCalledTimes(1);
    release({ legacyOnly: [], membershipOnly: [] });
    await pending;
    compareLegacyPermissions.mockResolvedValueOnce({ legacyOnly: [], membershipOnly: [] });
    await service.observe('session', 'third');
    expect(compareLegacyPermissions).toHaveBeenCalledTimes(2);
  });
  it('validates only the two diagnostic config modes, defaulting off', () => {
    const schema = envSchema.shape.ADMIN_MEMBERSHIP_SHADOW_MODE;
    expect(schema.parse(undefined)).toBe('off');
    expect(schema.parse('compare')).toBe('compare');
    expect(schema.safeParse('enforce').success).toBe(false);
  });
});
