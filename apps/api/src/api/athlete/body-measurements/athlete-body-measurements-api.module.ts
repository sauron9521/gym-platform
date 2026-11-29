import { Module } from '@nestjs/common';
import { BodyMeasurementsModule } from '#src/core/body-measurements/body-measurements.module';
import { BodyMeasurementsController } from './controllers/body-measurements.controller.js';

@Module({ imports: [BodyMeasurementsModule], controllers: [BodyMeasurementsController] })
export class AthleteBodyMeasurementsApiModule {}
