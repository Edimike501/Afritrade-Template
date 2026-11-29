import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ModerateMediaDto, UploadMediaDto } from "./dto/media.dto";
import { MediaService } from "./media.service";

@ApiTags("Media")
@ApiBearerAuth()
@Controller()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post("media/upload")
  @ApiOperation({ summary: "Upload a JPEG, PNG, or WEBP image media asset" })
  upload(@CurrentUser() user: JwtUser, @Body() dto: UploadMediaDto) {
    return this.media.upload(user.sub, dto);
  }

  @Get("media/:id")
  @ApiOperation({ summary: "Retrieve a media asset by ID (owner or admin only)" })
  getAsset(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.media.getAsset(user.sub, user.role, id);
  }

  @Delete("media/:id")
  @ApiOperation({ summary: "Delete a media asset by ID (owner or admin only)" })
  deleteAsset(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.media.deleteAsset(user.sub, user.role, id);
  }

  @Roles(Role.ADMIN)
  @Patch("admin/media/:id/moderation")
  @ApiOperation({ summary: "Approve or reject a media asset (admin only, audited)" })
  moderate(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ModerateMediaDto,
  ) {
    return this.media.moderate(admin.sub, id, dto);
  }
}
