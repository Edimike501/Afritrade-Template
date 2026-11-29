import { Module } from "@nestjs/common";
import { GeoModule } from "../geo/geo.module";
import { MediaModule } from "../media/media.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { BidsController } from "./bids.controller";
import { BidsService } from "./bids.service";

@Module({
  imports: [GeoModule, MediaModule, SubscriptionsModule],
  controllers: [BidsController],
  providers: [BidsService],
  exports: [BidsService],
})
export class BidsModule {}
