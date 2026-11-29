import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { type DashboardSummaryDto } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboard")
@ApiBearerAuth()
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** One endpoint, role-aware: each role's dashboard summary across BUYER, SUPPLIER, LOGISTICS, and ADMIN. */
  @Get("summary")
  @ApiOperation({ summary: "Get role-scoped dashboard summary (BUYER, SUPPLIER, LOGISTICS, or ADMIN)" })
  summary(@CurrentUser() user: JwtUser): Promise<DashboardSummaryDto> {
    return this.dashboard.getSummary(user.sub, user.role);
  }
}
