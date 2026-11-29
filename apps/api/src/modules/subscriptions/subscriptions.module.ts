import { Module } from "@nestjs/common";
import { GeoModule } from "../geo/geo.module";
import { ContactUnlockService } from "./contact-unlock.service";
import { SubscriptionsController } from "./subscriptions.controller";
import { SubscriptionsService } from "./subscriptions.service";

@Module({
  imports: [GeoModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, ContactUnlockService],
  exports: [SubscriptionsService, ContactUnlockService],
})
export class SubscriptionsModule {}
