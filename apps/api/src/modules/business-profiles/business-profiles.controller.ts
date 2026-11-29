import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { KybStatusSchema, Role, KybStatus } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { BusinessProfilesService } from "./business-profiles.service";
import {
  KybDecisionDto,
  SubmitKybDto,
  UpdateBusinessCategoriesDto,
  UpdateBusinessDetailsDto,
  UploadKybDocumentDto,
} from "./dto/kyb.dto";

@ApiTags("business-profiles")
@ApiBearerAuth()
@Controller()
export class BusinessProfilesController {
  constructor(private readonly service: BusinessProfilesService) {}

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Get("business-profile/me")
  @ApiOperation({ summary: "Get authenticated supplier or logistics provider business profile" })
  mine(@CurrentUser() user: JwtUser) {
    return this.service.getMine(user.sub);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Patch("business-profile/me/details")
  @ApiOperation({ summary: "Update operational business profile details" })
  updateDetails(@CurrentUser() user: JwtUser, @Body() dto: UpdateBusinessDetailsDto) {
    return this.service.updateDetails(user.sub, dto);
  }

  @Roles(Role.SUPPLIER)
  @Put("business-profile/me/categories")
  @ApiOperation({ summary: "Replace supplier product category tags" })
  updateCategories(@CurrentUser() user: JwtUser, @Body() dto: UpdateBusinessCategoriesDto) {
    return this.service.updateCategories(user.sub, dto);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Post("business-profile")
  @ApiOperation({ summary: "Submit business profile KYB application" })
  submit(@CurrentUser() user: JwtUser, @Body() dto: SubmitKybDto) {
    return this.service.submit(user.sub, dto);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Put("business-profile/me/kyb")
  @ApiOperation({ summary: "Submit or update KYB registration credentials" })
  updateKyb(@CurrentUser() user: JwtUser, @Body() dto: SubmitKybDto) {
    return this.service.submit(user.sub, dto);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Post("business-profile/me/documents")
  @ApiOperation({ summary: "Upload a private KYB verification document" })
  uploadDocument(@CurrentUser() user: JwtUser, @Body() dto: UploadKybDocumentDto) {
    return this.service.uploadDocument(user.sub, dto);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Get("business-profile/me/documents/:docId/url")
  @ApiOperation({ summary: "Get short-lived signed URL for own KYB document" })
  getSupplierDocUrl(
    @CurrentUser() user: JwtUser,
    @Param("docId", ParseUUIDPipe) docId: string,
  ) {
    return this.service.getSupplierDocumentSignedUrl(user.sub, docId);
  }

  @Roles(Role.SUPPLIER, Role.LOGISTICS)
  @Delete("business-profile/me/documents/:docId")
  @ApiOperation({ summary: "Delete an uploaded KYB document while KYB is not approved" })
  deleteDocument(
    @CurrentUser() user: JwtUser,
    @Param("docId", ParseUUIDPipe) docId: string,
  ) {
    return this.service.deleteDocument(user.sub, docId);
  }

  @Roles(Role.ADMIN)
  @Get("admin/kyb")
  @ApiOperation({ summary: "List KYB verification queue (admin only)" })
  queue(@Query("status") status?: string) {
    const parsed = KybStatusSchema.safeParse(status);
    return this.service.queue(parsed.success ? parsed.data : KybStatus.PENDING);
  }

  @Roles(Role.ADMIN)
  @Get("admin/kyb/documents/:docId/url")
  @ApiOperation({ summary: "Get audited short-lived signed URL for KYB document (admin only)" })
  getAdminDocUrl(
    @CurrentUser() admin: JwtUser,
    @Param("docId", ParseUUIDPipe) docId: string,
  ) {
    return this.service.getAdminDocumentSignedUrl(admin.sub, docId);
  }

  @Roles(Role.ADMIN)
  @Get("admin/kyb/:id")
  @ApiOperation({ summary: "Get business profile KYB details (admin only)" })
  getAdminProfile(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.getByIdForAdmin(id);
  }

  @Roles(Role.ADMIN)
  @Post("admin/kyb/:id/decision")
  @ApiOperation({ summary: "Approve, reject, or reset KYB verification status (admin only)" })
  decide(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: KybDecisionDto,
  ) {
    return this.service.decide(id, admin.sub, dto);
  }
}
