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
import { Public } from "../../common/decorators/public.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  CreateRequirementDto,
  ModerateRequirementDto,
  RequirementQueryDto,
  UpdateRequirementDto,
} from "./dto/requirements.dto";
import { RequirementsService } from "./requirements.service";

@ApiTags("Requirements")
@Controller()
export class RequirementsController {
  constructor(private readonly requirements: RequirementsService) {}

  @Public()
  @Get("requirements")
  @ApiOperation({ summary: "Browse open buyer trade requirements (public)" })
  listPublic(@Query() query: RequirementQueryDto) {
    return this.requirements.listPublic(query);
  }

  @ApiBearerAuth()
  @Roles(Role.BUYER)
  @Get("buyer/requirements") // declared before :id dynamic routes
  @ApiOperation({ summary: "List all requirements created by the authenticated buyer" })
  listMine(@CurrentUser() user: JwtUser, @Query() query: RequirementQueryDto) {
    return this.requirements.listMine(user.sub, query);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get("admin/requirements") // declared before :id dynamic routes
  @ApiOperation({ summary: "List all buyer requirements across statuses (admin only)" })
  listAllAdmin(@Query() query: RequirementQueryDto) {
    return this.requirements.listAllAdmin(query);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get("admin/moderation/requirements") // declared before :id dynamic routes
  @ApiOperation({ summary: "List requirements pending admin moderation (admin only)" })
  listPendingModeration(@Query() query: RequirementQueryDto) {
    return this.requirements.listPendingModeration(query);
  }

  @Public()
  @Get("requirements/:id")
  @ApiOperation({ summary: "Get a single open buyer requirement by ID (public)" })
  getPublicById(@Param("id", ParseUUIDPipe) id: string) {
    return this.requirements.getPublicById(id);
  }

  @ApiBearerAuth()
  @Roles(Role.BUYER)
  @Post("requirements")
  @ApiOperation({ summary: "Create a new buyer trade requirement (buyer only)" })
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateRequirementDto) {
    return this.requirements.create(user.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.BUYER)
  @Patch("requirements/:id")
  @ApiOperation({ summary: "Update an editable buyer requirement (owner only)" })
  update(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateRequirementDto,
  ) {
    return this.requirements.update(user.sub, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.BUYER)
  @Post("requirements/:id/renew")
  @ApiOperation({ summary: "Republish / renew an OPEN or EXPIRED requirement for another window" })
  renew(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.requirements.renew(user.sub, id);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post("admin/moderation/requirements/:id/decision")
  @ApiOperation({ summary: "Approve or reject a pending requirement (admin only, audited)" })
  moderate(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ModerateRequirementDto,
  ) {
    return this.requirements.moderate(admin.sub, id, dto);
  }
}
