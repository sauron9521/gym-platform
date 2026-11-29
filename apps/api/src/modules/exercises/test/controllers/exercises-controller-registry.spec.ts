import { MODULE_METADATA } from '@nestjs/common/constants';
import { ExercisesModule } from '../../exercises.module.js';

describe('ExercisesModule controller registry', () => {
  it('registers no HTTP controllers after the audience migration', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ExercisesModule)).toEqual([]);
  });
});
