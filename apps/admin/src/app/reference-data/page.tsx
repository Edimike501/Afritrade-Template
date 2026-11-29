"use client";

import React, { useState, useMemo } from "react";
import {
  Database,
  Plus,
  Edit3,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Tag,
  Scale,
  Truck,
} from "lucide-react";
import {
  CreateCategorySchema,
  UpdateCategorySchema,
  CreateMeasureUnitSchema,
  UpdateMeasureUnitSchema,
  CreateVehicleTypeSchema,
  UpdateVehicleTypeSchema,
  type CategoryDto,
  type MeasureUnitDto,
  type VehicleTypeDto,
} from "@afritrade/shared";
import {
  useAdminCategories,
  useCreateCategory,
  useUpdateCategory,
  useAdminMeasureUnits,
  useCreateMeasureUnit,
  useUpdateMeasureUnit,
  useAdminVehicleTypes,
  useCreateVehicleType,
  useUpdateVehicleType,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Button,
  Badge,
  Input,
  Modal,
  EmptyState,
} from "@afritrade/ui";

type ReferenceTab = "CATEGORIES" | "MEASURE_UNITS" | "VEHICLE_TYPES";

type ExtendedCategoryDto = CategoryDto & {
  description?: string | null;
};

type ExtendedMeasureUnitDto = MeasureUnitDto & {
  category?: string | null;
};

type ExtendedVehicleTypeDto = VehicleTypeDto & {
  defaultCapacityKg?: number | null;
  description?: string | null;
};

const VEHICLE_DEFAULT_CAPACITY_KG: Record<string, number> = {
  FLAT_BODY: 30000,
  SIDED_BODY: 20000,
  VANAGON: 3500,
  BUS: 4000,
  TRUCK: 25000,
  MINI_TRUCK: 5000,
  REFRIGERATED_TRUCK: 18000,
  TANKER: 35000,
};

const MEASURE_UNIT_CATEGORY_MAP: Record<string, string> = {
  TONNE: "Weight / Mass",
  KG: "Weight / Mass",
  BAG: "Bulk Packaging",
  CARTON: "Discrete Packaging",
  PALLET: "Freight Unit",
  LITRE: "Liquid Volume",
  DRUM: "Liquid Volume",
  PIECE: "Discrete Unit",
  CONTAINER_20FT: "Intermodal Container",
  CONTAINER_40FT: "Intermodal Container",
};

export default function AdminReferenceDataPage() {
  const [activeTab, setActiveTab] = useState<ReferenceTab>("CATEGORIES");

  // Queries
  const {
    data: categories = [],
    isLoading: categoriesLoading,
    refetch: refetchCategories,
  } = useAdminCategories();
  const {
    data: measureUnits = [],
    isLoading: unitsLoading,
    refetch: refetchUnits,
  } = useAdminMeasureUnits();
  const {
    data: vehicleTypes = [],
    isLoading: vehiclesLoading,
    refetch: refetchVehicles,
  } = useAdminVehicleTypes();

  // Mutations
  const createCategoryMutation = useCreateCategory();
  const updateCategoryMutation = useUpdateCategory();
  const createUnitMutation = useCreateMeasureUnit();
  const updateUnitMutation = useUpdateMeasureUnit();
  const createVehicleMutation = useCreateVehicleType();
  const updateVehicleMutation = useUpdateVehicleType();

  // Global status banner
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Category Modal State
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<ExtendedCategoryDto | null>(null);
  const [catSlug, setCatSlug] = useState("");
  const [catName, setCatName] = useState("");
  const [catDescription, setCatDescription] = useState("");
  const [catSortOrder, setCatSortOrder] = useState("1");
  const [catIsActive, setCatIsActive] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  // Measure Unit Modal State
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] =
    useState<ExtendedMeasureUnitDto | null>(null);
  const [unitCode, setUnitCode] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [unitCategory, setUnitCategory] = useState("Weight / Mass");
  const [unitSortOrder, setUnitSortOrder] = useState("1");
  const [unitIsActive, setUnitIsActive] = useState(true);
  const [unitError, setUnitError] = useState<string | null>(null);

  // Vehicle Type Modal State
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] =
    useState<ExtendedVehicleTypeDto | null>(null);
  const [vehCode, setVehCode] = useState("");
  const [vehLabel, setVehLabel] = useState("");
  const [vehCapacityKg, setVehCapacityKg] = useState("20000");
  const [vehDescription, setVehDescription] = useState("");
  const [vehSortOrder, setVehSortOrder] = useState("1");
  const [vehIsActive, setVehIsActive] = useState(true);
  const [vehError, setVehError] = useState<string | null>(null);

  const sortedCategories = useMemo(
    () =>
      [...(categories as ExtendedCategoryDto[])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
    [categories],
  );

  const sortedMeasureUnits = useMemo(
    () =>
      [...(measureUnits as ExtendedMeasureUnitDto[])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label),
      ),
    [measureUnits],
  );

  const sortedVehicleTypes = useMemo(
    () =>
      [...(vehicleTypes as ExtendedVehicleTypeDto[])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label),
      ),
    [vehicleTypes],
  );

  function handleRefreshAll() {
    refetchCategories();
    refetchUnits();
    refetchVehicles();
  }

  // Category Handlers
  function openCreateCategory() {
    setEditingCategory(null);
    setCatSlug("");
    setCatName("");
    setCatDescription("");
    setCatSortOrder(String(sortedCategories.length + 1));
    setCatIsActive(true);
    setCatError(null);
    setCategoryModalOpen(true);
  }

  function openEditCategory(cat: ExtendedCategoryDto) {
    setEditingCategory(cat);
    setCatSlug(cat.slug);
    setCatName(cat.name);
    setCatDescription(cat.description ?? "");
    setCatSortOrder(String(cat.sortOrder));
    setCatIsActive(cat.isActive);
    setCatError(null);
    setCategoryModalOpen(true);
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatError(null);
    setStatusMessage(null);

    const payload = {
      slug: catSlug.trim().toLowerCase(),
      name: catName.trim(),
      sortOrder: Number(catSortOrder) || 0,
      isActive: catIsActive,
    };

    try {
      if (editingCategory) {
        const parsed = UpdateCategorySchema.safeParse(payload);
        if (!parsed.success) {
          setCatError(
            parsed.error.issues[0]?.message || "Invalid category fields.",
          );
          return;
        }
        await updateCategoryMutation.mutateAsync({
          id: editingCategory.id,
          input: parsed.data,
        });
        setStatusMessage(
          `Category "${payload.name}" (${payload.slug}) updated.`,
        );
      } else {
        const parsed = CreateCategorySchema.safeParse(payload);
        if (!parsed.success) {
          setCatError(
            parsed.error.issues[0]?.message || "Invalid category fields.",
          );
          return;
        }
        await createCategoryMutation.mutateAsync(parsed.data);
        setStatusMessage(
          `Category "${payload.name}" (${payload.slug}) created.`,
        );
      }
      setCategoryModalOpen(false);
    } catch (err: unknown) {
      setCatError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to save category.",
      );
    }
  }

  // Measure Unit Handlers
  function openCreateUnit() {
    setEditingUnit(null);
    setUnitCode("");
    setUnitLabel("");
    setUnitCategory("Weight / Mass");
    setUnitSortOrder(String(sortedMeasureUnits.length + 1));
    setUnitIsActive(true);
    setUnitError(null);
    setUnitModalOpen(true);
  }

  function openEditUnit(unit: ExtendedMeasureUnitDto) {
    setEditingUnit(unit);
    setUnitCode(unit.code);
    setUnitLabel(unit.label);
    setUnitCategory(
      unit.category || MEASURE_UNIT_CATEGORY_MAP[unit.code] || "Trade Unit",
    );
    setUnitSortOrder(String(unit.sortOrder));
    setUnitIsActive(unit.isActive);
    setUnitError(null);
    setUnitModalOpen(true);
  }

  async function handleSaveUnit(e: React.FormEvent) {
    e.preventDefault();
    setUnitError(null);
    setStatusMessage(null);

    const payload = {
      code: unitCode.trim().toUpperCase(),
      label: unitLabel.trim(),
      sortOrder: Number(unitSortOrder) || 0,
      isActive: unitIsActive,
    };

    try {
      if (editingUnit) {
        const parsed = UpdateMeasureUnitSchema.safeParse(payload);
        if (!parsed.success) {
          setUnitError(
            parsed.error.issues[0]?.message || "Invalid measure unit fields.",
          );
          return;
        }
        await updateUnitMutation.mutateAsync({
          id: editingUnit.id,
          input: parsed.data,
        });
        setStatusMessage(
          `Measure unit "${payload.label}" (${payload.code}) updated.`,
        );
      } else {
        const parsed = CreateMeasureUnitSchema.safeParse(payload);
        if (!parsed.success) {
          setUnitError(
            parsed.error.issues[0]?.message || "Invalid measure unit fields.",
          );
          return;
        }
        await createUnitMutation.mutateAsync(parsed.data);
        setStatusMessage(
          `Measure unit "${payload.label}" (${payload.code}) created.`,
        );
      }
      setUnitModalOpen(false);
    } catch (err: unknown) {
      setUnitError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to save measure unit.",
      );
    }
  }

  // Vehicle Type Handlers
  function openCreateVehicle() {
    setEditingVehicle(null);
    setVehCode("");
    setVehLabel("");
    setVehCapacityKg("20000");
    setVehDescription("");
    setVehSortOrder(String(sortedVehicleTypes.length + 1));
    setVehIsActive(true);
    setVehError(null);
    setVehicleModalOpen(true);
  }

  function openEditVehicle(veh: ExtendedVehicleTypeDto) {
    setEditingVehicle(veh);
    setVehCode(veh.code);
    setVehLabel(veh.label);
    setVehCapacityKg(
      String(
        veh.defaultCapacityKg ??
          VEHICLE_DEFAULT_CAPACITY_KG[veh.code] ??
          15000,
      ),
    );
    setVehDescription(veh.description ?? "");
    setVehSortOrder(String(veh.sortOrder));
    setVehIsActive(veh.isActive);
    setVehError(null);
    setVehicleModalOpen(true);
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setVehError(null);
    setStatusMessage(null);

    const payload = {
      code: vehCode.trim().toUpperCase(),
      label: vehLabel.trim(),
      sortOrder: Number(vehSortOrder) || 0,
      isActive: vehIsActive,
    };

    try {
      if (editingVehicle) {
        const parsed = UpdateVehicleTypeSchema.safeParse(payload);
        if (!parsed.success) {
          setVehError(
            parsed.error.issues[0]?.message || "Invalid vehicle type fields.",
          );
          return;
        }
        await updateVehicleMutation.mutateAsync({
          id: editingVehicle.id,
          input: parsed.data,
        });
        setStatusMessage(
          `Vehicle type "${payload.label}" (${payload.code}) updated.`,
        );
      } else {
        const parsed = CreateVehicleTypeSchema.safeParse(payload);
        if (!parsed.success) {
          setVehError(
            parsed.error.issues[0]?.message || "Invalid vehicle type fields.",
          );
          return;
        }
        await createVehicleMutation.mutateAsync(parsed.data);
        setStatusMessage(
          `Vehicle type "${payload.label}" (${payload.code}) created.`,
        );
      }
      setVehicleModalOpen(false);
    } catch (err: unknown) {
      setVehError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to save vehicle type.",
      );
    }
  }

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <Database size={14} className="text-primary" />
              <span>Reference Catalogs · Data-Driven Taxonomy</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Reference Data Manager
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Manage the platform&apos;s data-driven Commodity Categories,
              Measurement Units, and Fleet Vehicle Types.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              leftIcon={<RefreshCw size={14} />}
            >
              Refresh All
            </Button>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="p-3.5 rounded-md border border-success/30 bg-success/10 text-success text-xs font-medium flex items-center gap-2"
          >
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* 3-Tab Switcher */}
        <div
          role="tablist"
          aria-label="Reference Catalogs Tabs"
          className="flex flex-wrap gap-2 border-b border-border pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "CATEGORIES"}
            onClick={() => setActiveTab("CATEGORIES")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors ${
              activeTab === "CATEGORIES"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            <Tag size={14} />
            <span>Commodity Categories ({sortedCategories.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "MEASURE_UNITS"}
            onClick={() => setActiveTab("MEASURE_UNITS")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors ${
              activeTab === "MEASURE_UNITS"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            <Scale size={14} />
            <span>Units of Measure ({sortedMeasureUnits.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "VEHICLE_TYPES"}
            onClick={() => setActiveTab("VEHICLE_TYPES")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors ${
              activeTab === "VEHICLE_TYPES"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            <Truck size={14} />
            <span>Fleet Vehicle Types ({sortedVehicleTypes.length})</span>
          </button>
        </div>

        {/* Tab 1: Commodity Categories */}
        {activeTab === "CATEGORIES" && (
          <Card className="p-6 bg-card border-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-foreground">
                  Commodity Categories
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ordered by <code className="font-mono">sortOrder</code>{" "}
                  ascending (Other Trade Goods pinned at 999).
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={openCreateCategory}
              >
                Add Category
              </Button>
            </div>

            {categoriesLoading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 bg-muted rounded-md" />
                ))}
              </div>
            ) : sortedCategories.length === 0 ? (
              <EmptyState
                title="No Categories Configured"
                description="Add B2B commodity categories for product listings and buyer RFQs."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-3">Sort Order</th>
                      <th className="py-3 px-3">Slug</th>
                      <th className="py-3 px-3">Category Name</th>
                      <th className="py-3 px-3">Description</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sortedCategories.map((cat) => (
                      <tr
                        key={cat.id}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="py-3 px-3 font-mono font-bold tabular-nums text-foreground">
                          #{cat.sortOrder}
                        </td>
                        <td className="py-3 px-3 font-mono text-primary">
                          {cat.slug}
                        </td>
                        <td className="py-3 px-3 font-display font-bold text-sm text-foreground">
                          {cat.name}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground">
                          {cat.description ||
                            `B2B cross-border ${cat.name.toLowerCase()} trade category`}
                        </td>
                        <td className="py-3 px-3">
                          <Badge
                            variant={cat.isActive ? "success" : "outline"}
                            size="sm"
                          >
                            {cat.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Edit3 size={12} />}
                            onClick={() => openEditCategory(cat)}
                          >
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Tab 2: Units of Measure */}
        {activeTab === "MEASURE_UNITS" && (
          <Card className="p-6 bg-card border-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-foreground">
                  Units of Measure
                </h2>
                <p className="text-xs text-muted-foreground">
                  Standardized trade units for buyer RFQs, bids, and freight
                  payload calculation.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={openCreateUnit}
              >
                Add Measure Unit
              </Button>
            </div>

            {unitsLoading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 bg-muted rounded-md" />
                ))}
              </div>
            ) : sortedMeasureUnits.length === 0 ? (
              <EmptyState
                title="No Measure Units Configured"
                description="Add standardized units of measure (e.g. TONNE, KG, CONTAINER_20FT)."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-3">Sort Order</th>
                      <th className="py-3 px-3">Unit Code</th>
                      <th className="py-3 px-3">Display Label</th>
                      <th className="py-3 px-3">Measurement Category</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sortedMeasureUnits.map((unit) => (
                      <tr
                        key={unit.id}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="py-3 px-3 font-mono font-bold tabular-nums text-foreground">
                          #{unit.sortOrder}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-primary">
                          {unit.code}
                        </td>
                        <td className="py-3 px-3 font-display font-bold text-sm text-foreground">
                          {unit.label}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground">
                          {unit.category ||
                            MEASURE_UNIT_CATEGORY_MAP[unit.code] ||
                            "Standard Trade Unit"}
                        </td>
                        <td className="py-3 px-3">
                          <Badge
                            variant={unit.isActive ? "success" : "outline"}
                            size="sm"
                          >
                            {unit.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Edit3 size={12} />}
                            onClick={() => openEditUnit(unit)}
                          >
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Tab 3: Fleet Vehicle Types */}
        {activeTab === "VEHICLE_TYPES" && (
          <Card className="p-6 bg-card border-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-foreground">
                  Fleet Vehicle Types
                </h2>
                <p className="text-xs text-muted-foreground">
                  Commercial vehicle body classifications for logistics provider
                  fleets and payload matching.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={openCreateVehicle}
              >
                Add Vehicle Type
              </Button>
            </div>

            {vehiclesLoading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 bg-muted rounded-md" />
                ))}
              </div>
            ) : sortedVehicleTypes.length === 0 ? (
              <EmptyState
                title="No Vehicle Types Configured"
                description="Add fleet vehicle types (e.g. FLAT_BODY, REFRIGERATED_TRUCK, TANKER)."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-3">Sort Order</th>
                      <th className="py-3 px-3">Vehicle Code</th>
                      <th className="py-3 px-3">Display Label</th>
                      <th className="py-3 px-3">Default Capacity (kg)</th>
                      <th className="py-3 px-3">Description</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sortedVehicleTypes.map((veh) => {
                      const defaultCap =
                        veh.defaultCapacityKg ??
                        VEHICLE_DEFAULT_CAPACITY_KG[veh.code] ??
                        15000;
                      return (
                        <tr
                          key={veh.id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <td className="py-3 px-3 font-mono font-bold tabular-nums text-foreground">
                            #{veh.sortOrder}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-primary">
                            {veh.code}
                          </td>
                          <td className="py-3 px-3 font-display font-bold text-sm text-foreground">
                            {veh.label}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold tabular-nums text-foreground">
                            {defaultCap.toLocaleString()} kg
                          </td>
                          <td className="py-3 px-3 text-muted-foreground">
                            {veh.description ||
                              `Standard ${veh.label.toLowerCase()} for regional cross-border freight`}
                          </td>
                          <td className="py-3 px-3">
                            <Badge
                              variant={veh.isActive ? "success" : "outline"}
                              size="sm"
                            >
                              {veh.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              leftIcon={<Edit3 size={12} />}
                              onClick={() => openEditVehicle(veh)}
                            >
                              Edit
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Modal 1: Create / Edit Category */}
        <Modal
          isOpen={categoryModalOpen}
          onClose={() => setCategoryModalOpen(false)}
          title={
            editingCategory
              ? `Edit Category (${editingCategory.slug})`
              : "Create Commodity Category"
          }
          description="Validated against CreateCategorySchema / UpdateCategorySchema."
        >
          <form onSubmit={handleSaveCategory} className="space-y-4">
            <Input
              id="cat-slug"
              label="Category Slug (kebab-case)"
              placeholder="e.g. cocoa-coffee-spices"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value.toLowerCase())}
              required
            />
            <Input
              id="cat-name"
              label="Display Name"
              placeholder="e.g. Cocoa, Coffee & Spices"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              required
            />
            <Input
              id="cat-description"
              label="Description (Optional)"
              placeholder="Cross-border commodity classification"
              value={catDescription}
              onChange={(e) => setCatDescription(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <Input
                id="cat-sort-order"
                label="Sort Order"
                type="number"
                min={0}
                value={catSortOrder}
                onChange={(e) => setCatSortOrder(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
              <label className="inline-flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer pt-5">
                <input
                  type="checkbox"
                  checked={catIsActive}
                  onChange={(e) => setCatIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary"
                />
                <span>Category is Active</span>
              </label>
            </div>

            {catError && (
              <div
                role="alert"
                className="p-3 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{catError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCategoryModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={
                  createCategoryMutation.isPending ||
                  updateCategoryMutation.isPending
                }
              >
                {editingCategory ? "Update Category" : "Create Category"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal 2: Create / Edit Measure Unit */}
        <Modal
          isOpen={unitModalOpen}
          onClose={() => setUnitModalOpen(false)}
          title={
            editingUnit
              ? `Edit Measure Unit (${editingUnit.code})`
              : "Create Measure Unit"
          }
          description="Validated against CreateMeasureUnitSchema / UpdateMeasureUnitSchema."
        >
          <form onSubmit={handleSaveUnit} className="space-y-4">
            <Input
              id="unit-code"
              label="Measure Unit Code (UPPERCASE_SNAKE)"
              placeholder="e.g. CONTAINER_20FT"
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
              required
            />
            <Input
              id="unit-label"
              label="Display Label"
              placeholder="e.g. 20ft Container (TEU)"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              required
            />
            <Input
              id="unit-category"
              label="Measurement Category"
              placeholder="e.g. Weight / Mass"
              value={unitCategory}
              onChange={(e) => setUnitCategory(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <Input
                id="unit-sort-order"
                label="Sort Order"
                type="number"
                min={0}
                value={unitSortOrder}
                onChange={(e) => setUnitSortOrder(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
              <label className="inline-flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer pt-5">
                <input
                  type="checkbox"
                  checked={unitIsActive}
                  onChange={(e) => setUnitIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary"
                />
                <span>Measure Unit is Active</span>
              </label>
            </div>

            {unitError && (
              <div
                role="alert"
                className="p-3 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{unitError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setUnitModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={
                  createUnitMutation.isPending || updateUnitMutation.isPending
                }
              >
                {editingUnit ? "Update Measure Unit" : "Create Measure Unit"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal 3: Create / Edit Vehicle Type */}
        <Modal
          isOpen={vehicleModalOpen}
          onClose={() => setVehicleModalOpen(false)}
          title={
            editingVehicle
              ? `Edit Vehicle Type (${editingVehicle.code})`
              : "Create Fleet Vehicle Type"
          }
          description="Validated against CreateVehicleTypeSchema / UpdateVehicleTypeSchema."
        >
          <form onSubmit={handleSaveVehicle} className="space-y-4">
            <Input
              id="veh-code"
              label="Vehicle Type Code (UPPERCASE_SNAKE)"
              placeholder="e.g. REFRIGERATED_TRUCK"
              value={vehCode}
              onChange={(e) => setVehCode(e.target.value.toUpperCase())}
              required
            />
            <Input
              id="veh-label"
              label="Display Label"
              placeholder="e.g. Refrigerated Truck (Reefer)"
              value={vehLabel}
              onChange={(e) => setVehLabel(e.target.value)}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="veh-capacity-kg"
                label="Default Capacity (kg)"
                type="number"
                min={100}
                value={vehCapacityKg}
                onChange={(e) => setVehCapacityKg(e.target.value)}
                className="font-mono tabular-nums"
              />
              <Input
                id="veh-sort-order"
                label="Sort Order"
                type="number"
                min={0}
                value={vehSortOrder}
                onChange={(e) => setVehSortOrder(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </div>
            <Input
              id="veh-description"
              label="Description (Optional)"
              placeholder="Typical haulage use case and body dimensions"
              value={vehDescription}
              onChange={(e) => setVehDescription(e.target.value)}
            />
            <label className="inline-flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={vehIsActive}
                onChange={(e) => setVehIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary"
              />
              <span>Vehicle Type is Active</span>
            </label>

            {vehError && (
              <div
                role="alert"
                className="p-3 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{vehError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVehicleModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={
                  createVehicleMutation.isPending ||
                  updateVehicleMutation.isPending
                }
              >
                {editingVehicle
                  ? "Update Vehicle Type"
                  : "Create Vehicle Type"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </RequireAdmin>
  );
}
