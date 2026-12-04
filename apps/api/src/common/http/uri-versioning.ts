import { type INestApplication, VERSION_NEUTRAL, VersioningType } from '@nestjs/common';

export function enableUriVersioning(app: INestApplication): void {
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: VERSION_NEUTRAL });
}
