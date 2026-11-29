import {
  Body,
  Controller,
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
import { BidsService } from "./bids.service";
import { CreateBidDto, RejectBidDto } from "./dto/bids.dto";

@ApiTags("Bids")
@ApiBearerAuth()
@Controller()
export class BidsController {
  constructor(private readonly bids: BidsService) {}

  @Roles(Role.SUPPLIER)
  @Get("supplier/bids") // declared before dynamic :id routes
  @ApiOperation({ summary: "List all bids submitted by the authenticated supplier" })
  listMyBids(@CurrentUser() user: JwtUser) {
    return this.bids.listMyBids(user.sub);
  }

  @Roles(Role.BUYER, Role.ADMIN)
  @Get("requirements/:id/bids")
  @ApiOperation({ summary: "List all bids for a requirement (requirement owner or admin)" })
  listForRequirement(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.bids.listForRequirement(user.sub, id, user.role);
  }

  @Roles(Role.SUPPLIER)
  @Post("requirements/:id/bids")
  @ApiOperation({
    summary: "Submit a bid on an open requirement and atomically unlock buyer contact",
  })
  submitBid(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CreateBidDto,
  ) {
    return this.bids.submitBid(user.sub, id, dto);
  }

  @Roles(Role.SUPPLIER)
  @Patch("bids/:id/withdraw")
  @ApiOperation({ summary: "Withdraw a submitted bid before buyer acceptance (owner only)" })
  withdrawBid(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.bids.withdrawBid(user.sub, id);
  }

  @Roles(Role.BUYER)
  @Patch("bids/:id/reject")
  @ApiOperation({ summary: "Reject a submitted bid on your requirement (buyer only)" })
  rejectBid(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto?: RejectBidDto,
  ) {
    return this.bids.rejectBid(user.sub, id, dto);
  }

  @Roles(Role.BUYER)
  @Post("requirements/:id/bids/:bidId/accept")
  @ApiOperation({
    summary: "Accept a bid (one-way approval), closing competing bids and creating an order",
  })
  acceptBid(
    @CurrentUser() user: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("bidId", ParseUUIDPipe) bidId: string,
  ) {
    return this.bids.acceptBid(user.sub, id, bidId);
  }
}
