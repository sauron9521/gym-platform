import { MODULE_METADATA } from '@nestjs/common/constants';
import { TrainerAthleteRelationshipsModule } from '../../trainer-athlete-relationships.module.js';

describe('TrainerAthleteRelationshipsModule controller registry', () => {
  it('registers no HTTP controllers after both audience migrations', () => {
    expect(
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, TrainerAthleteRelationshipsModule),
    ).toEqual([]);
  });
});
