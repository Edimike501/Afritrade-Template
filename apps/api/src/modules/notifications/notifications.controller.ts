import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { NotificationQueryDto } from "./dto/notifications.dto";
import { NotificationsService } from "./notifications.service";

@ApiTags("Notifications")
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get("notifications")
  @ApiOperation({ summary: "List paginated in-app notifications for the authenticated user" })
  list(@CurrentUser() user: JwtUser, @Query() query: NotificationQueryDto) {
    return this.notifications.listForUser(user.sub, query);
  }

  @Get("notifications/unread-count")
  @ApiOperation({ summary: "Get unread notification count for the authenticated user" })
  unreadCount(@CurrentUser() user: JwtUser) {
    return this.notifications.getUnreadCount(user.sub);
  }

  @Post("notifications/read-all")
  @ApiOperation({ summary: "Mark all unread notifications as read for the authenticated user" })
  markAllRead(@CurrentUser() user: JwtUser) {
    return this.notifications.markAllRead(user.sub);
  }

  @Patch("notifications/:id/read")
  @ApiOperation({ summary: "Mark a single notification as read (owner only)" })
  markRead(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.sub, id);
  }
}
