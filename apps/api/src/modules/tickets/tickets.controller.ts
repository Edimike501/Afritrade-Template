import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  CreateTicketDto,
  CreateTicketMessageDto,
  TicketQueryDto,
  UpdateTicketAdminDto,
} from "./dto/tickets.dto";
import { TicketsService } from "./tickets.service";

@ApiTags("Tickets")
@ApiBearerAuth()
@Controller()
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post("tickets")
  @ApiOperation({ summary: "Create a support/report ticket linked to an order, RFQ, bid, product, shipment, or user" })
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateTicketDto) {
    return this.tickets.create(user.sub, dto);
  }

  @Get("tickets")
  @ApiOperation({ summary: "List support tickets reported by the authenticated user" })
  listMine(@CurrentUser() user: JwtUser, @Query() query: TicketQueryDto) {
    return this.tickets.listMine(user.sub, query);
  }

  @Roles(Role.ADMIN)
  @Get("admin/tickets")
  @ApiOperation({ summary: "List all support tickets with entity and status filters (admin only)" })
  listAllAdmin(@Query() query: TicketQueryDto) {
    return this.tickets.listAllAdmin(query);
  }

  @Get("tickets/:id")
  @ApiOperation({ summary: "Get a support ticket with its message thread (reporter or admin only)" })
  getById(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.tickets.getById(id, user.sub, user.role);
  }

  @Post("tickets/:id/messages")
  @ApiOperation({ summary: "Post a message or evidence photo on an open/in-review support ticket" })
  addMessage(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CreateTicketMessageDto,
  ) {
    return this.tickets.addMessage(id, user.sub, user.role, dto);
  }

  @Roles(Role.ADMIN)
  @Patch("admin/tickets/:id")
  @ApiOperation({ summary: "Assign, update, dismiss, or resolve a support ticket (audited; checks trust demotion)" })
  updateAdmin(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketAdminDto,
  ) {
    return this.tickets.updateAdmin(id, admin.sub, dto);
  }
}
