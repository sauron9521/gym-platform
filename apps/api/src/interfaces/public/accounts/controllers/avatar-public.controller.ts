import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '@nestjs/authentication';

import { AvatarPublicReadFacade } from '#core/accounts/public-api';

@Public()
@Controller('avatars')
export class AvatarPublicController {
  constructor(private readonly avatarService: AvatarPublicReadFacade) {}

  /** Public by unguessable key, but only while assigned to an active user. */
  @Get(':key')
  @ApiOkResponse({
    description: 'Current public avatar image.',
    content: {
      'image/png': { schema: { type: 'string', format: 'binary' } },
      'image/jpeg': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async get(@Param('key') key: string, @Res({ passthrough: true }) response: Response) {
    const avatar = await this.avatarService.readPublic(key);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    return new StreamableFile(avatar.bytes, {
      type: avatar.contentType,
      disposition: 'inline',
    });
  }
}
