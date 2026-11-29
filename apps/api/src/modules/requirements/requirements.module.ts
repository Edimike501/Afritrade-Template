import { Module } from "@nestjs/common";
import { GeoModule } from "../geo/geo.module";
import { MediaModule } from "../media/media.module";
import { RequirementsController } from "./requirements.controller";
import { RequirementsService } from "./requirements.service";

@Module({
  imports: [GeoModule, MediaModule],
  controllers: [RequirementsController],
  providers: [RequirementsService],
  exports: [RequirementsService],
})
export class RequirementsModule {}
