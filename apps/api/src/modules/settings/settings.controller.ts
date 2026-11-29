import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { UpdatePlatformSettingDto } from "./dto/settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("Admin Settings")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller("admin/settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: "List all platform settings ordered by key" })
  listAll() {
    return this.settings.listAll();
  }

  @Patch()
  @ApiOperation({ summary: "Update a typed platform setting value (audited)" })
  update(@CurrentUser() user: JwtUser, @Body() dto: UpdatePlatformSettingDto) {
    return this.settings.update(user.sub, dto);
  }
}
