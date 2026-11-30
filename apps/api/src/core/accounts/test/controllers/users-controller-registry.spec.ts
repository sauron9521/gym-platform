import { MODULE_METADATA } from '@nestjs/common/constants';

import { AccountsModule } from '../../accounts.module.js';

describe('AccountsModule controller registry', () => {
  it('registers no HTTP controllers after the audience migration', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AccountsModule)).toEqual([]);
  });
});
