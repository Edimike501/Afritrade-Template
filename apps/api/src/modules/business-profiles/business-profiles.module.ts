import { Module } from "@nestjs/common";
import { GeoModule } from "../geo/geo.module";
import { BusinessProfilesController } from "./business-profiles.controller";
import { BusinessProfilesService } from "./business-profiles.service";
import { R2StorageService } from "./r2-storage.service";

@Module({
  imports: [GeoModule],
  controllers: [BusinessProfilesController],
  providers: [BusinessProfilesService, R2StorageService],
  exports: [BusinessProfilesService, R2StorageService],
})
export class BusinessProfilesModule {}
