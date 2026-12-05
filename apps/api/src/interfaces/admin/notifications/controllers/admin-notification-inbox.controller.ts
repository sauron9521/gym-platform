import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Version,
  VERSION_NEUTRAL,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiConflictResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { AdminCookieRoute } from '#common/auth/admin-cookie-route';
import { AdminSessionCookieProvider } from '#common/auth/admin-session-cookie.provider';
import { AdminOriginGuard } from '#common/auth/admin-origin.guard';
import { AdminSessionPurposeGuard } from '#common/auth/admin-session-purpose.guard';
import { RateLimit } from '#common/rate-limit/rate-limit.policies';
import {
  AdminNotificationInboxService,
  adminNotificationInboxQuerySchema,
  type AdminNotificationInboxQuery,
} from '#core/notifications/public-api';
import {
  arraySchema,
  dateTimeSchema,
  integerSchema,
  nullable,
  objectSchema,
  stringSchema,
  uuidSchema,
} from '#infra/openapi/response-contracts';

const emptyQuery = z.strictObject({});
const notification = objectSchema({
  id: uuidSchema,
  type: { type: 'string', enum: ['admin.trainer.review.required'] },
  category: { type: 'string', enum: ['ACCOUNT'] },
  templateKey: { type: 'string', enum: ['admin.trainer.review.required'] },
  createdAt: dateTimeSchema,
  readAt: nullable(dateTimeSchema),
});
function assertOwner(userId: string, expectedOwner?: string) {
  if (expectedOwner !== undefined && expectedOwner !== userId)
    throw new ConflictException('Notification account changed');
}
const ApiInboxOwner = () =>
  ApiHeader({
    name: 'x-inbox-owner',
    required: false,
    description: 'Expected authenticated admin account ID; mismatch rejects before Inbox access.',
  });
@ApiTags('Admin notifications')
@ApiConflictResponse({ description: 'Expected account differs from authenticated admin account' })
@ApiCookieAuth('adminSessionCookie')
@Controller('admin/notifications')
@AdminCookieRoute()
@Authenticate({ providers: [AdminSessionCookieProvider] })
@UseGuards(AdminOriginGuard, AdminSessionPurposeGuard)
export class AdminNotificationInboxController {
  constructor(private readonly service: AdminNotificationInboxService) {}

  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'AdminNotificationInboxController_list', summary: undefined })
  @Get()
  @ApiInboxOwner()
  @RateLimit('read')
  @ApiOkResponse({
    schema: objectSchema({ data: arraySchema(notification), nextCursor: nullable(stringSchema) }),
  })
  list(
    @CurrentUser('id') userId: string,
    @Query({ schema: adminNotificationInboxQuerySchema }) query: AdminNotificationInboxQuery,
    @Headers('x-inbox-owner') expectedOwner?: string,
  ) {
    assertOwner(userId, expectedOwner);
    return this.service.list(userId, query);
  }

  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'AdminNotificationInboxController_unreadCount', summary: undefined })
  @Get('unread-count')
  @ApiInboxOwner()
  @RateLimit('read')
  @ApiOkResponse({ schema: objectSchema({ count: integerSchema }) })
  unreadCount(
    @CurrentUser('id') userId: string,
    @Query({ schema: emptyQuery }) _query: Record<string, never>,
    @Headers('x-inbox-owner') expectedOwner?: string,
  ) {
    assertOwner(userId, expectedOwner);
    return this.service.unreadCount(userId);
  }

  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'AdminNotificationInboxController_detail', summary: undefined })
  @Get(':id')
  @ApiInboxOwner()
  @RateLimit('read')
  @ApiOkResponse({ schema: notification })
  detail(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: emptyQuery }) _query: Record<string, never>,
    @Headers('x-inbox-owner') expectedOwner?: string,
  ) {
    assertOwner(userId, expectedOwner);
    return this.service.detail(userId, id);
  }

  @Patch(':id/read')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'AdminNotificationInboxController_markRead', summary: undefined })
  @ApiInboxOwner()
  @ApiOkResponse({ schema: notification })
  markRead(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: emptyQuery }) _query: Record<string, never>,
    @Headers('x-inbox-owner') expectedOwner?: string,
  ) {
    assertOwner(userId, expectedOwner);
    return this.service.markRead(userId, id);
  }

  @Post('read-all')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'AdminNotificationInboxController_markAllRead', summary: undefined })
  @ApiInboxOwner()
  @HttpCode(204)
  @ApiNoContentResponse()
  markAllRead(
    @CurrentUser('id') userId: string,
    @Query({ schema: emptyQuery }) _query: Record<string, never>,
    @Headers('x-inbox-owner') expectedOwner?: string,
  ) {
    assertOwner(userId, expectedOwner);
    return this.service.markAllRead(userId);
  }
}
