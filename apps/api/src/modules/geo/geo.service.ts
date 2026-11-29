import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  DEFAULT_INDICATIVE_RATES,
  ErrorCode,
  type CreateCategoryInput,
  type CreateMeasureUnitInput,
  type CreateVehicleTypeInput,
  type UpdateCategoryInput,
  type UpdateMeasureUnitInput,
  type UpdateVehicleTypeInput,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  async countries() {
    return this.prisma.country.findMany({ orderBy: { name: "asc" } });
  }

  async currencies() {
    return this.prisma.currency.findMany({ orderBy: { code: "asc" } });
  }

  async rates(): Promise<Record<string, number>> {
    const records = await this.prisma.exchangeRate.findMany();
    if (records.length === 0) {
      return { ...DEFAULT_INDICATIVE_RATES };
    }
    const rateMap: Record<string, number> = {};
    for (const r of records) {
      rateMap[r.targetCurrency] = r.ratePerUsd;
    }
    return rateMap;
  }

  async requireCountry(isoCode: string) {
    const country = await this.prisma.country.findUnique({ where: { isoCode: isoCode.toUpperCase() } });
    if (!country) {
      throw new NotFoundException({
        code: ErrorCode.GEO_COUNTRY_NOT_FOUND,
        message: `Country ${isoCode} not found`,
      });
    }
    return country;
  }

  async requireCurrency(code: string) {
    const currency = await this.prisma.currency.findUnique({ where: { code: code.toUpperCase() } });
    if (!currency) {
      throw new NotFoundException({
        code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
        message: `Currency ${code} not supported`,
      });
    }
    return currency;
  }

  async categories() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async listAllCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async requireCategory(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException({
        code: ErrorCode.CATEGORY_NOT_FOUND,
        message: `Category ${id} not found`,
      });
    }
    return category;
  }

  async createCategory(adminId: string, input: CreateCategoryInput) {
    const existing = await this.prisma.category.findUnique({ where: { slug: input.slug } });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.CATEGORY_SLUG_EXISTS,
        message: `Category slug "${input.slug}" already exists`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.category.create({
        data: {
          slug: input.slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "CREATE_CATEGORY",
          targetType: "Category",
          targetId: created.id,
          metadata: {
            slug: created.slug,
            name: created.name,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
      });

      return created;
    });
  }

  async updateCategory(adminId: string, id: string, input: UpdateCategoryInput) {
    const existing = await this.requireCategory(id);

    if (input.slug !== undefined && input.slug !== existing.slug) {
      const conflicting = await this.prisma.category.findUnique({ where: { slug: input.slug } });
      if (conflicting) {
        throw new ConflictException({
          code: ErrorCode.CATEGORY_SLUG_EXISTS,
          message: `Category slug "${input.slug}" already exists`,
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.category.update({
        where: { id },
        data: {
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_CATEGORY",
          targetType: "Category",
          targetId: id,
          metadata: {
            previous: {
              slug: existing.slug,
              name: existing.name,
              isActive: existing.isActive,
              sortOrder: existing.sortOrder,
            },
            changes: input,
          },
        },
      });

      return updated;
    });
  }

  async measureUnits() {
    return this.prisma.measureUnit.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async listAllMeasureUnits() {
    return this.prisma.measureUnit.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async requireMeasureUnit(id: string) {
    const unit = await this.prisma.measureUnit.findUnique({ where: { id } });
    if (!unit) {
      throw new NotFoundException({
        code: ErrorCode.MEASURE_UNIT_NOT_FOUND,
        message: `Measure unit ${id} not found`,
      });
    }
    return unit;
  }

  async createMeasureUnit(adminId: string, input: CreateMeasureUnitInput) {
    const existing = await this.prisma.measureUnit.findUnique({ where: { code: input.code } });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Measure unit code "${input.code}" already exists`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.measureUnit.create({
        data: {
          code: input.code,
          label: input.label,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "CREATE_MEASURE_UNIT",
          targetType: "MeasureUnit",
          targetId: created.id,
          metadata: {
            code: created.code,
            label: created.label,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
      });

      return created;
    });
  }

  async updateMeasureUnit(adminId: string, id: string, input: UpdateMeasureUnitInput) {
    const existing = await this.requireMeasureUnit(id);

    if (input.code !== undefined && input.code !== existing.code) {
      const conflicting = await this.prisma.measureUnit.findUnique({ where: { code: input.code } });
      if (conflicting) {
        throw new ConflictException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Measure unit code "${input.code}" already exists`,
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.measureUnit.update({
        where: { id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_MEASURE_UNIT",
          targetType: "MeasureUnit",
          targetId: id,
          metadata: {
            previous: {
              code: existing.code,
              label: existing.label,
              isActive: existing.isActive,
              sortOrder: existing.sortOrder,
            },
            changes: input,
          },
        },
      });

      return updated;
    });
  }

  async vehicleTypes() {
    return this.prisma.vehicleType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async listAllVehicleTypes() {
    return this.prisma.vehicleType.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async requireVehicleType(id: string) {
    const vehicleType = await this.prisma.vehicleType.findUnique({ where: { id } });
    if (!vehicleType) {
      throw new NotFoundException({
        code: ErrorCode.VEHICLE_TYPE_NOT_FOUND,
        message: `Vehicle type ${id} not found`,
      });
    }
    return vehicleType;
  }

  async createVehicleType(adminId: string, input: CreateVehicleTypeInput) {
    const existing = await this.prisma.vehicleType.findUnique({ where: { code: input.code } });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Vehicle type code "${input.code}" already exists`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.vehicleType.create({
        data: {
          code: input.code,
          label: input.label,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "CREATE_VEHICLE_TYPE",
          targetType: "VehicleType",
          targetId: created.id,
          metadata: {
            code: created.code,
            label: created.label,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
      });

      return created;
    });
  }

  async updateVehicleType(adminId: string, id: string, input: UpdateVehicleTypeInput) {
    const existing = await this.requireVehicleType(id);

    if (input.code !== undefined && input.code !== existing.code) {
      const conflicting = await this.prisma.vehicleType.findUnique({ where: { code: input.code } });
      if (conflicting) {
        throw new ConflictException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Vehicle type code "${input.code}" already exists`,
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.vehicleType.update({
        where: { id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_VEHICLE_TYPE",
          targetType: "VehicleType",
          targetId: id,
          metadata: {
            previous: {
              code: existing.code,
              label: existing.label,
              isActive: existing.isActive,
              sortOrder: existing.sortOrder,
            },
            changes: input,
          },
        },
      });

      return updated;
    });
  }
}
