import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { PaymentInitDto } from "./dto/payments.dto";
import { PaymentsService } from "./payments.service";

@ApiTags("Payments")
@ApiBearerAuth()
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Roles(Role.BUYER)
  @HttpCode(200)
  @Post("orders/:id/pay")
  @ApiOperation({ summary: "Initiate or process payment for a wholesale order" })
  pay(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payments.pay(id, user.sub);
  }

  @Roles(Role.BUYER)
  @HttpCode(200)
  @Post("payments/initiate")
  @ApiOperation({ summary: "Initiate payment for a wholesale order" })
  initiate(@CurrentUser() user: JwtUser, @Body() dto: PaymentInitDto) {
    return this.payments.pay(dto.orderId, user.sub);
  }

  @HttpCode(200)
  @Post("subscriptions/:id/pay")
  @ApiOperation({ summary: "Initiate or process payment for a pending subscription" })
  paySubscription(@CurrentUser() user: JwtUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payments.paySubscription(id, user.sub);
  }

  @Get("payments/verify/:reference")
  @ApiOperation({ summary: "Verify an order or subscription payment reference" })
  verify(@CurrentUser() user: JwtUser, @Param("reference") reference: string) {
    return this.payments.verify(reference, user.sub);
  }
}
