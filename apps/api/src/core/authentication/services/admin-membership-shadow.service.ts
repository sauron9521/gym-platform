import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfigService } from '#common/config/app-config.types';
import { ADMIN_MEMBERSHIP_READER, type AdminMembershipReader } from '#core/accounts/public-api';

type ShadowBoundary = 'sign_in' | 'session';

/** Diagnostic only. Never returns an authority decision to its caller. */
@Injectable()
export class AdminMembershipShadowService {
  private readonly logger = new Logger(AdminMembershipShadowService.name);
  private inFlight = false;
  constructor(
    @Inject(ConfigService) private readonly config: AppConfigService,
    @Inject(ADMIN_MEMBERSHIP_READER) private readonly reader: AdminMembershipReader,
  ) {}

  async observe(boundary: ShadowBoundary, userId: string): Promise<void> {
    // Strict opt-in; no extra database calls with default/unknown config.
    // At most one comparison per process at a time; no backlog or detached work.
    if (this.config.get('ADMIN_MEMBERSHIP_SHADOW_MODE') !== 'compare' || this.inFlight) return;
    this.inFlight = true;
    try {
      const result = await this.reader.compareLegacyPermissions(userId);
      this.logger.log({
        event: 'ADMIN_MEMBERSHIP_SHADOW',
        boundary,
        legacyOnlyCount: result.legacyOnly.length,
        membershipOnlyCount: result.membershipOnly.length,
      });
    } catch {
      this.logger.warn({ event: 'ADMIN_MEMBERSHIP_SHADOW_UNAVAILABLE', boundary });
    } finally {
      this.inFlight = false;
    }
  }
}
