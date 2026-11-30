import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';

import { AccountsModule } from '#core/accounts/accounts.module';
import { AvatarPublicController } from '../../controllers/avatar-public.controller.js';
import { PublicAccountsApiModule } from '../../public-accounts-api.module.js';

describe('PublicAccountsApiModule controller registry', () => {
  it('owns the avatar controller and imports the existing AccountsModule', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, PublicAccountsApiModule)).toEqual([
      AvatarPublicController,
    ]);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AccountsModule)).toEqual([]);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, PublicAccountsApiModule)).toContain(
      AccountsModule,
    );
    expect(Reflect.getMetadata(PATH_METADATA, AvatarPublicController)).toBe('avatars');
    const handler = Object.getOwnPropertyDescriptor(AvatarPublicController.prototype, 'get')?.value;
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(RequestMethod.GET);
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(':key');
  });
});
