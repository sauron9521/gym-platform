import { MODULE_METADATA } from '@nestjs/common/constants';
import { AuthenticationModule } from '../../authentication.module.js';

describe('AuthenticationModule controller registry', () => {
  it('registers no HTTP controllers after the audience migration', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AuthenticationModule)).toEqual([]);
  });
});
