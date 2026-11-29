import { Module } from "@nestjs/common";
import { GeoModule } from "../geo/geo.module";
import { MediaModule } from "../media/media.module";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";

@Module({
  imports: [GeoModule, MediaModule],
  controllers: [CatalogController],
  providers: [CatalogService],
})
export class CatalogModule {}
