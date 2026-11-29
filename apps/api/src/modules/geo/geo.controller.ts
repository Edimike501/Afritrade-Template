import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { Role } from "@afritrade/shared";
import { CurrentUser, type JwtUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  CreateCategoryDto,
  CreateMeasureUnitDto,
  CreateVehicleTypeDto,
  UpdateCategoryDto,
  UpdateMeasureUnitDto,
  UpdateVehicleTypeDto,
} from "./dto/geo.dto";
import { GeoService } from "./geo.service";

@ApiTags("geo")
@Controller()
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Public()
  @Get("countries")
  @ApiOperation({ summary: "List supported operating countries" })
  countries() {
    return this.geo.countries();
  }

  @Public()
  @Get("currencies")
  @ApiOperation({ summary: "List supported currencies" })
  currencies() {
    return this.geo.currencies();
  }

  @Public()
  @Get("currencies/rates")
  @ApiOperation({ summary: "Get indicative USD exchange rates" })
  rates() {
    return this.geo.rates();
  }

  @Public()
  @Get("categories")
  @ApiOperation({ summary: "List active trade categories ordered by sortOrder and name" })
  @ApiQuery({
    name: "includeInactive",
    required: false,
    type: String,
    description: "Ignored on public endpoint; admins must use GET /admin/categories",
  })
  categories(@Query("includeInactive") _includeInactive?: string) {
    return this.geo.categories();
  }

  @Public()
  @Get("measure-units")
  @ApiOperation({ summary: "List active quantity measurement units ordered by sortOrder and label" })
  measureUnits() {
    return this.geo.measureUnits();
  }

  @Public()
  @Get("vehicle-types")
  @ApiOperation({ summary: "List active fleet vehicle body types ordered by sortOrder and label" })
  vehicleTypes() {
    return this.geo.vehicleTypes();
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get("admin/categories")
  @ApiOperation({ summary: "List all categories (including inactive) for admin management" })
  adminCategories() {
    return this.geo.listAllCategories();
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post("admin/categories")
  @ApiOperation({ summary: "Create a new trade category (audited)" })
  createCategory(@CurrentUser() admin: JwtUser, @Body() dto: CreateCategoryDto) {
    return this.geo.createCategory(admin.sub, dto);
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch("admin/categories/:id")
  @ApiOperation({ summary: "Update a trade category (audited)" })
  updateCategory(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.geo.updateCategory(admin.sub, id, dto);
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get("admin/measure-units")
  @ApiOperation({ summary: "List all measure units (including inactive) for admin management" })
  adminMeasureUnits() {
    return this.geo.listAllMeasureUnits();
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post("admin/measure-units")
  @ApiOperation({ summary: "Create a new measure unit (audited)" })
  createMeasureUnit(@CurrentUser() admin: JwtUser, @Body() dto: CreateMeasureUnitDto) {
    return this.geo.createMeasureUnit(admin.sub, dto);
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch("admin/measure-units/:id")
  @ApiOperation({ summary: "Update a measure unit (audited)" })
  updateMeasureUnit(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateMeasureUnitDto,
  ) {
    return this.geo.updateMeasureUnit(admin.sub, id, dto);
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get("admin/vehicle-types")
  @ApiOperation({ summary: "List all vehicle types (including inactive) for admin management" })
  adminVehicleTypes() {
    return this.geo.listAllVehicleTypes();
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post("admin/vehicle-types")
  @ApiOperation({ summary: "Create a new vehicle type (audited)" })
  createVehicleType(@CurrentUser() admin: JwtUser, @Body() dto: CreateVehicleTypeDto) {
    return this.geo.createVehicleType(admin.sub, dto);
  }

  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch("admin/vehicle-types/:id")
  @ApiOperation({ summary: "Update a vehicle type (audited)" })
  updateVehicleType(
    @CurrentUser() admin: JwtUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateVehicleTypeDto,
  ) {
    return this.geo.updateVehicleType(admin.sub, id, dto);
  }
}
