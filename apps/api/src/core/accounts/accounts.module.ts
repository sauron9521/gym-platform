import { Module } from '@nestjs/common';
import { UsersRepository } from './repositories/users.repository.js';
import { AdminUsersReadService } from './services/admin-users-read.service.js';
import { UsersService } from './services/users.service.js';
import { ACCOUNT_CAPABILITIES_READER } from './types/account-capabilities.contract.js';
import { UsersAuthFacade } from './services/users-auth.facade.js';
import { AdminAccountStatusService } from './services/admin-account-status.service.js';
import { AvatarDiskStorage } from './avatar/avatar-disk.storage.js';
import { AVATAR_STORAGE } from './avatar/avatar-storage.contract.js';
import { AvatarService } from './avatar/avatar.service.js';
import { AvatarSelfFacade } from './avatar/avatar-self.facade.js';
import { AvatarImageProcessor } from './avatar/avatar-image.processor.js';
import { AvatarOrphanCleanupService } from './avatar/avatar-orphan-cleanup.service.js';
import { AvatarPublicReadFacade } from './avatar/avatar-public-read.facade.js';

@Module({
  providers: [
    UsersRepository,
    AdminUsersReadService,
    UsersService,
    { provide: ACCOUNT_CAPABILITIES_READER, useExisting: UsersService },
    UsersAuthFacade,
    AdminAccountStatusService,
    AvatarService,
    AvatarSelfFacade,
    AvatarPublicReadFacade,
    AvatarDiskStorage,
    { provide: AVATAR_STORAGE, useExisting: AvatarDiskStorage },
    AvatarImageProcessor,
    AvatarOrphanCleanupService,
  ],
  controllers: [],
  exports: [
    ACCOUNT_CAPABILITIES_READER,
    UsersService,
    UsersAuthFacade,
    AdminUsersReadService,
    AvatarSelfFacade,
    AvatarPublicReadFacade,
  ],
})
export class AccountsModule {}
