import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { UsersAuthFacade } from '#core/accounts/public-api';
import type { UserResponse } from '#core/accounts/public-api';

@Injectable()
export class SessionAuth extends SessionCookieProvider<UserResponse> {
  constructor(
    private readonly usersAuthFacade: UsersAuthFacade,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord) {
    // Legacy admin-purpose tokens must never authorize the ordinary cookie realm.
    if (session.metadata?.purpose === 'admin') return null;
    return this.usersAuthFacade.findUserById(session.userId);
  }
}
