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
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  CreateSubscriptionDto,
  CreateSubscriptionPlanDto,
  UnlockContactDto,
  UpdateSubscriptionPlanDto,
} from "./dto/subscriptions.dto";
import { ContactUnlockService } from "./contact-unlock.service";
import { SubscriptionsService } from "./subscriptions.service";

@ApiTags("Subscriptions")
@Controller()
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly contactUnlock: ContactUnlockService,
  ) {}

  @Public()
  @Get("subscription-plans")
  @ApiOperation({ summary: "List active subscription plans, optionally filtered by role" })
  @ApiQuery({ name: "role", required: false, enum: Role })
  listActivePlans(@Query("role") role?: Role) {
    return this.subscriptions.listActivePlans(role);
  }

  @ApiBearerAuth()
  @Get("subscriptions/me")
  @ApiOperation({
    summary: "Get the authenticated user's active subscription with remaining quota and daily usage",
  })
  getMySubscription(@CurrentUser() user: JwtUser) {
    return this.subscriptions.getMyActiveSubscription(user.sub);
  }

  @ApiBearerAuth()
  @Post("subscriptions")
  @ApiOperation({
    summary:
      "Subscribe to a plan (free plans activate immediately; paid plans enter PENDING_PAYMENT)",
  })
  createSubscription(@CurrentUser() user: JwtUser, @Body() dto: CreateSubscriptionDto) {
    return this.subscriptions.createSubscription(user.sub, dto.planId, user.role);
  }

  @ApiBearerAuth()
  @Post("contacts/unlock")
  @ApiOperation({
    summary: "Unlock a counterparty's contact details (quota + 3-stage daily fair-use ladder)",
  })
  unlockContact(@CurrentUser() user: JwtUser, @Body() dto: UnlockContactDto) {
    return this.contactUnlock.unlockContact({
      unlockerId: user.sub,
      ...dto,
    });
  }

  @ApiBearerAuth()
  @Get("contacts/unlocked")
  @ApiOperation({
    summary: "List all contacts unlocked by the authenticated user",
  })
  listMyUnlocks(@CurrentUser() user: JwtUser) {
    return this.contactUnlock.listMyUnlocks(user.sub);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get("admin/subscription-plans")
  @ApiOperation({ summary: "List all subscription plans including inactive (admin only)" })
  listAllPlansAdmin() {
    return this.subscriptions.listAllPlansAdmin();
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post("admin/subscription-plans")
  @ApiOperation({ summary: "Create a new subscription plan (admin only, audited)" })
  createPlan(@CurrentUser() admin: JwtUser, @Body() dto: CreateSubscriptionPlanDto) {
    return this.subscriptions.createPlan(admin.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch("admin/subscription-plans/:id")
  @ApiOperation({ summary: "Update an existing subscription plan (admin only, audited)" })
  updatePlan(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionPlanDto,
  ) {
    return this.subscriptions.updatePlan(admin.sub, id, dto);
  }
}
