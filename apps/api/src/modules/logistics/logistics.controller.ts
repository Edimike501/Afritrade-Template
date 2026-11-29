import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  AssignLogisticsProviderDto,
  LogisticsShipmentStatusUpdateDto,
  LogisticsSuggestionsQueryDto,
  RespondLogisticsAssignmentDto,
  UpdatePartnerDto,
  UpdateShipmentDto,
  UpsertCorridorsDto,
  UpsertFleetDto,
  UpsertLogisticsPartnerDto,
  UpsertLogisticsProfileDto,
} from "./dto/logistics.dto";
import { LogisticsService } from "./logistics.service";

@ApiTags("logistics")
@ApiBearerAuth()
@Controller()
export class LogisticsController {
  constructor(private readonly logistics: LogisticsService) {}

  // ---------------------------------------------------------------------------
  // Admin Curated Partners CRUD
  // ---------------------------------------------------------------------------

  @Roles(Role.ADMIN)
  @Get("admin/logistics-partners")
  @ApiOperation({ summary: "List admin-curated logistics partners" })
  list() {
    return this.logistics.listPartners();
  }

  @Roles(Role.ADMIN)
  @Post("admin/logistics-partners")
  @ApiOperation({ summary: "Create an admin-curated logistics partner and sync corridors" })
  create(@CurrentUser() admin: JwtUser, @Body() dto: UpsertLogisticsPartnerDto) {
    return this.logistics.createPartner(admin.sub, dto);
  }

  @Roles(Role.ADMIN)
  @Patch("admin/logistics-partners/:id")
  @ApiOperation({ summary: "Update an admin-curated logistics partner and sync corridors" })
  update(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerDto,
  ) {
    return this.logistics.updatePartner(id, admin.sub, dto);
  }

  // ---------------------------------------------------------------------------
  // Logistics Provider Self-Onboarding & Fleet
  // ---------------------------------------------------------------------------

  @Roles(Role.LOGISTICS)
  @Get("logistics/profile/me")
  @ApiOperation({ summary: "Get own logistics provider profile, corridors, fleet, and KYB status" })
  getMyProfile(@CurrentUser() user: JwtUser) {
    return this.logistics.getMyProfile(user.sub);
  }

  @Roles(Role.LOGISTICS)
  @Put("logistics/profile/me")
  @ApiOperation({ summary: "Update own logistics provider profile operational details" })
  upsertMyProfile(@CurrentUser() user: JwtUser, @Body() dto: UpsertLogisticsProfileDto) {
    return this.logistics.upsertMyProfile(user.sub, dto);
  }

  @Roles(Role.LOGISTICS)
  @Put("logistics/profile/me/corridors")
  @ApiOperation({ summary: "Replace logistics provider operating corridors" })
  upsertMyCorridors(@CurrentUser() user: JwtUser, @Body() dto: UpsertCorridorsDto) {
    return this.logistics.upsertMyCorridors(user.sub, dto);
  }

  @Roles(Role.LOGISTICS)
  @Put("logistics/profile/me/fleet")
  @ApiOperation({ summary: "Replace logistics provider fleet entries" })
  upsertMyFleet(@CurrentUser() user: JwtUser, @Body() dto: UpsertFleetDto) {
    return this.logistics.upsertMyFleet(user.sub, dto);
  }

  // ---------------------------------------------------------------------------
  // Platform Suggestions & Seller/Admin Provider Assignment
  // ---------------------------------------------------------------------------

  @Roles(Role.SUPPLIER, Role.ADMIN)
  @Get("orders/:id/logistics-suggestions")
  @ApiOperation({ summary: "Get ranked logistics provider suggestions for an order" })
  getSuggestions(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: LogisticsSuggestionsQueryDto,
  ) {
    return this.logistics.getSuggestions(id, user.sub, user.role, query.requiredPayloadKg);
  }

  @Roles(Role.SUPPLIER)
  @Post("orders/:id/logistics-assignment")
  @ApiOperation({ summary: "Assign a logistics provider to an order (seller)" })
  assignBySupplier(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AssignLogisticsProviderDto,
  ) {
    return this.logistics.assignProvider(id, user.sub, Role.SUPPLIER, dto);
  }

  @Roles(Role.ADMIN)
  @Post("admin/orders/:id/logistics-assignment")
  @ApiOperation({
    summary: "Assign a logistics provider to an order after the 48h seller window (admin)",
  })
  assignByAdmin(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AssignLogisticsProviderDto,
  ) {
    return this.logistics.assignProvider(id, admin.sub, Role.ADMIN, dto);
  }

  // ---------------------------------------------------------------------------
  // Logistics Provider Shipment Console
  // ---------------------------------------------------------------------------

  @Roles(Role.LOGISTICS)
  @Get("logistics/shipments")
  @ApiOperation({ summary: "List shipments assigned to the authenticated logistics provider" })
  listMyShipments(@CurrentUser() user: JwtUser) {
    return this.logistics.listMyShipments(user.sub);
  }

  @Roles(Role.LOGISTICS)
  @Patch("logistics/shipments/:id/assignment")
  @ApiOperation({ summary: "Accept or decline an active shipment assignment" })
  respondToAssignment(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RespondLogisticsAssignmentDto,
  ) {
    return this.logistics.respondToAssignment(id, user.sub, dto);
  }

  @Roles(Role.LOGISTICS)
  @Patch("logistics/shipments/:id/status")
  @ApiOperation({ summary: "Advance assigned shipment transport status" })
  updateProviderShipmentStatus(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: LogisticsShipmentStatusUpdateDto,
  ) {
    return this.logistics.updateProviderShipmentStatus(id, user.sub, dto);
  }

  // ---------------------------------------------------------------------------
  // Admin Audited Override
  // ---------------------------------------------------------------------------

  @Roles(Role.ADMIN)
  @Patch("admin/orders/:orderId/shipment")
  @ApiOperation({ summary: "Audited admin override of shipment status (never touches payment states)" })
  updateShipment(
    @CurrentUser() admin: JwtUser,
    @Param("orderId", ParseUUIDPipe) orderId: string,
    @Body() dto: UpdateShipmentDto,
  ) {
    return this.logistics.updateShipment(orderId, admin.sub, dto);
  }
}
