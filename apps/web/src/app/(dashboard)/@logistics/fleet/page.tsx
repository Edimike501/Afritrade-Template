"use client";

import React, { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import {
  Route,
  Truck,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Scale,
} from "lucide-react";
import {
  Role,
  UpsertCorridorsSchema,
  UpsertFleetSchema,
} from "@afritrade/shared";
import {
  useMyLogisticsProfile,
  useCountries,
  useVehicleTypes,
  useUpsertMyCorridors,
  useUpsertMyFleet,
  useUpsertMyLogisticsProfile,
  useMyBusinessProfile,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  MetricCard,
  CorridorBadge,
} from "@afritrade/ui";

interface LocalCorridorRow {
  key: string;
  originCountryId: string;
  originCountryCode: string;
  destinationCountryId: string;
  destinationCountryCode: string;
  notes: string;
  isActive: boolean;
}

interface LocalFleetRow {
  key: string;
  vehicleTypeId: string;
  quantity: number;
  maxPayloadKg: number;
  notes: string;
}

export default function LogisticsFleetAndCorridorsPage() {
  const {
    data: logisticsProfile,
    isLoading: profileLoading,
    refetch: refetchProfile,
  } = useMyLogisticsProfile();
  const { data: businessProfile } = useMyBusinessProfile();
  const { data: countries = [], isLoading: countriesLoading } = useCountries();
  const { data: vehicleTypes = [], isLoading: vehiclesLoading } =
    useVehicleTypes();

  const upsertProfileMutation = useUpsertMyLogisticsProfile();
  const upsertCorridorsMutation = useUpsertMyCorridors();
  const upsertFleetMutation = useUpsertMyFleet();

  // Corridors State
  const [corridors, setCorridors] = useState<LocalCorridorRow[]>([]);
  const [newOriginCode, setNewOriginCode] = useState("");
  const [newDestCode, setNewDestCode] = useState("");
  const [newCorridorNotes, setNewCorridorNotes] = useState("");
  const [corridorError, setCorridorError] = useState<string | null>(null);
  const [corridorSuccess, setCorridorSuccess] = useState<string | null>(null);

  // Fleet State
  const [fleet, setFleet] = useState<LocalFleetRow[]>([]);
  const [newVehicleTypeId, setNewVehicleTypeId] = useState("");
  const [newQuantity, setNewQuantity] = useState("1");
  const [newMaxPayloadKg, setNewMaxPayloadKg] = useState("20000");
  const [newFleetNotes, setNewFleetNotes] = useState("");
  const [fleetError, setFleetError] = useState<string | null>(null);
  const [fleetSuccess, setFleetSuccess] = useState<string | null>(null);

  // Seed default selection values once reference data loads
  useEffect(() => {
    if (countries.length >= 2 && !newOriginCode && !newDestCode) {
      setNewOriginCode(countries[0]?.isoCode ?? "NG");
      setNewDestCode(countries[1]?.isoCode ?? "GH");
    }
  }, [countries, newOriginCode, newDestCode]);

  useEffect(() => {
    if (vehicleTypes.length > 0 && !newVehicleTypeId) {
      setNewVehicleTypeId(vehicleTypes[0]?.id ?? "");
    }
  }, [vehicleTypes, newVehicleTypeId]);

  // Hydrate existing corridors and fleet from server profile
  useEffect(() => {
    if (logisticsProfile?.corridors) {
      setCorridors(
        logisticsProfile.corridors.map((c, idx) => ({
          key: c.id || `corr-${idx}`,
          originCountryId: c.originCountryId,
          originCountryCode: c.origin?.isoCode || c.originCountryId,
          destinationCountryId: c.destinationCountryId,
          destinationCountryCode:
            c.destination?.isoCode || c.destinationCountryId,
          notes: "",
          isActive: c.isActive !== false,
        })),
      );
    }
    if (logisticsProfile?.fleet) {
      setFleet(
        logisticsProfile.fleet.map((f, idx) => ({
          key: f.id || `fleet-${idx}`,
          vehicleTypeId: f.vehicleTypeId,
          quantity: f.quantity,
          maxPayloadKg: f.maxPayloadKg,
          notes: "",
        })),
      );
    }
  }, [logisticsProfile]);

  async function ensureCarrierProfileExists() {
    if (logisticsProfile?.id) return;
    const fallbackName =
      businessProfile?.businessName || "AfriTrade Verified Carrier";
    await upsertProfileMutation.mutateAsync({
      name: fallbackName,
      ...(businessProfile?.businessEmail
        ? { contactEmail: businessProfile.businessEmail }
        : {}),
      ...(businessProfile?.contactPhone
        ? { contactPhone: businessProfile.contactPhone }
        : {}),
    });
  }

  function handleAddCorridor(e: FormEvent) {
    e.preventDefault();
    setCorridorError(null);
    setCorridorSuccess(null);

    const originIso = newOriginCode.trim().toUpperCase();
    const destIso = newDestCode.trim().toUpperCase();

    if (!originIso || !destIso) {
      setCorridorError(
        "Please select both an origin and destination jurisdiction.",
      );
      return;
    }

    if (originIso === destIso) {
      setCorridorError(
        "Origin and destination countries must be different for cross-border trade corridors.",
      );
      return;
    }

    const exists = corridors.some(
      (c) =>
        c.originCountryCode.toUpperCase() === originIso &&
        c.destinationCountryCode.toUpperCase() === destIso,
    );
    if (exists) {
      setCorridorError(
        `Directional corridor ${originIso} ➔ ${destIso} is already in your list.`,
      );
      return;
    }

    const originObj = countries.find(
      (c) => c.isoCode.toUpperCase() === originIso,
    );
    const destObj = countries.find((c) => c.isoCode.toUpperCase() === destIso);

    setCorridors((prev) => [
      ...prev,
      {
        key: `${originIso}-${destIso}-${Date.now()}`,
        originCountryId: originObj?.id || originIso,
        originCountryCode: originIso,
        destinationCountryId: destObj?.id || destIso,
        destinationCountryCode: destIso,
        notes: newCorridorNotes.trim(),
        isActive: true,
      },
    ]);
    setNewCorridorNotes("");
  }

  function handleToggleCorridorActive(key: string) {
    setCorridors((prev) =>
      prev.map((c) => (c.key === key ? { ...c, isActive: !c.isActive } : c)),
    );
  }

  function handleRemoveCorridor(key: string) {
    setCorridors((prev) => prev.filter((c) => c.key !== key));
  }

  async function handleSaveCorridors() {
    setCorridorError(null);
    setCorridorSuccess(null);

    const activeCorridors = corridors.filter((c) => c.isActive);
    const payload = {
      corridors: activeCorridors.map((c) => ({
        originCountryCode: c.originCountryCode.toUpperCase(),
        destinationCountryCode: c.destinationCountryCode.toUpperCase(),
      })),
    };

    const parsed = UpsertCorridorsSchema.safeParse(payload);
    if (!parsed.success) {
      setCorridorError(
        parsed.error.issues[0]?.message ||
          "At least one active directional corridor with distinct origin and destination is required.",
      );
      return;
    }

    try {
      await ensureCarrierProfileExists();
      await upsertCorridorsMutation.mutateAsync(parsed.data);
      setCorridorSuccess(
        "Active trade corridors synchronized with the platform suggestion engine.",
      );
      refetchProfile();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setCorridorError(err.message);
      } else if (err instanceof Error) {
        setCorridorError(err.message);
      } else {
        setCorridorError("Unable to save operating corridors.");
      }
    }
  }

  function handleAddFleetEntry(e: FormEvent) {
    e.preventDefault();
    setFleetError(null);
    setFleetSuccess(null);

    if (!newVehicleTypeId) {
      setFleetError("Please select a vehicle type from the platform catalog.");
      return;
    }

    const qty = Number.parseInt(newQuantity, 10);
    const maxKg = Number.parseInt(newMaxPayloadKg, 10);

    if (Number.isNaN(qty) || qty < 1) {
      setFleetError("Vehicle quantity must be a positive integer (minimum 1).");
      return;
    }

    if (Number.isNaN(maxKg) || maxKg < 1) {
      setFleetError(
        "Max payload capacity (kg) must be a positive integer (minimum 1 kg).",
      );
      return;
    }

    setFleet((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.vehicleTypeId === newVehicleTypeId,
      );
      if (existingIdx !== -1) {
        return prev.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                quantity: qty,
                maxPayloadKg: maxKg,
                notes: newFleetNotes.trim() || item.notes,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          key: `fleet-${newVehicleTypeId}-${Date.now()}`,
          vehicleTypeId: newVehicleTypeId,
          quantity: qty,
          maxPayloadKg: maxKg,
          notes: newFleetNotes.trim(),
        },
      ];
    });

    setNewFleetNotes("");
  }

  function handleUpdateFleetRow(
    key: string,
    field: "quantity" | "maxPayloadKg",
    rawVal: string,
  ) {
    const parsed = Number.parseInt(rawVal, 10);
    setFleet((prev) =>
      prev.map((row) =>
        row.key === key
          ? {
              ...row,
              [field]: Number.isNaN(parsed) || parsed < 1 ? 1 : parsed,
            }
          : row,
      ),
    );
  }

  function handleRemoveFleetRow(key: string) {
    setFleet((prev) => prev.filter((row) => row.key !== key));
  }

  async function handleSaveFleet() {
    setFleetError(null);
    setFleetSuccess(null);

    const payload = {
      entries: fleet.map((f) => ({
        vehicleTypeId: f.vehicleTypeId,
        quantity: f.quantity,
        maxPayloadKg: f.maxPayloadKg,
      })),
    };

    const parsed = UpsertFleetSchema.safeParse(payload);
    if (!parsed.success) {
      setFleetError(
        parsed.error.issues[0]?.message ||
          "At least one valid fleet vehicle entry is required.",
      );
      return;
    }

    try {
      await ensureCarrierProfileExists();
      await upsertFleetMutation.mutateAsync(parsed.data);
      setFleetSuccess(
        "Fleet vehicle inventory and payload capacities saved successfully.",
      );
      refetchProfile();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFleetError(err.message);
      } else if (err instanceof Error) {
        setFleetError(err.message);
      } else {
        setFleetError("Unable to save fleet configuration.");
      }
    }
  }

  const activeCorridorCount = corridors.filter((c) => c.isActive).length;
  const totalVehicles = fleet.reduce((sum, f) => sum + f.quantity, 0);
  const totalPayloadKg = fleet.reduce(
    (sum, f) => sum + f.quantity * f.maxPayloadKg,
    0,
  );
  const totalMetricTons = (totalPayloadKg / 1000).toFixed(1);

  const isLoading = profileLoading || countriesLoading || vehiclesLoading;

  return (
    <RequireRole roles={[Role.LOGISTICS]}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <Route size={14} className="text-primary" />
              <span>Corridor Routing &amp; Fleet Payload Capacity</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-display">
              Fleet &amp; Cross-Border Corridors
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Configure your directional origin → destination trade corridors
              and vehicle payload ratings used by the AfriTrade suggestion
              ranking algorithm.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchProfile()}
              className="gap-1.5"
            >
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/kyb">
                <ShieldCheck size={15} />
                <span>KYB &amp; Carrier Profile</span>
              </Link>
            </Button>
          </div>
        </header>

        {/* Aggregate Fleet & Corridor KPI Summary (tabular-nums) */}
        <section
          aria-label="Fleet & Corridor Capacity Summary"
          className="grid grid-cols-1 sm:grid-cols-3 gap-5 tabular-nums"
        >
          <MetricCard
            label="Active Directional Corridors"
            value={`${activeCorridorCount} Lanes`}
            isLoading={isLoading}
            icon={<Route size={18} />}
            subtitle="Directional origin → destination coverage"
          />

          <MetricCard
            label="Total Registered Fleet Vehicles"
            value={`${totalVehicles.toLocaleString()} Vehicles`}
            isLoading={isLoading}
            icon={<Truck size={18} />}
            subtitle={`${fleet.length} vehicle classes configured`}
          />

          <MetricCard
            label="Aggregate Payload Capacity"
            value={`${totalPayloadKg.toLocaleString()} kg`}
            isLoading={isLoading}
            icon={<Scale size={18} />}
            subtitle={
              <span className="font-mono tabular-nums">
                Equivalent to{" "}
                <strong className="text-foreground">
                  {totalMetricTons} MT
                </strong>{" "}
                total lift
              </span>
            }
          />
        </section>

        {/* Section 1: Corridor Manager (origin -> destination) */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-4 border-b border-border/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                <Route size={18} className="text-primary" />
                <span>1. Directional Corridor Manager (Origin ➔ Destination)</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Add directional cross-border trade corridors (e.g. NG ➔ GH and
                GH ➔ NG are configured independently). Origin and destination
                cannot be the same country.
              </p>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {activeCorridorCount} Active / {corridors.length} Total
            </Badge>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {corridorError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={16} className="shrink-0" />
                <span>{corridorError}</span>
              </div>
            )}

            {corridorSuccess && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2"
              >
                <Check size={16} className="shrink-0" />
                <span>{corridorSuccess}</span>
              </div>
            )}

            {/* Add Corridor Form */}
            <form
              onSubmit={handleAddCorridor}
              className="p-4 rounded-xl bg-muted/30 border border-border grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="corridor-origin"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Origin Country *
                </label>
                <select
                  id="corridor-origin"
                  value={newOriginCode}
                  onChange={(e) => setNewOriginCode(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {countries.map((c) => (
                    <option key={c.id} value={c.isoCode}>
                      {c.name} ({c.isoCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="corridor-destination"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Destination Country *
                </label>
                <select
                  id="corridor-destination"
                  value={newDestCode}
                  onChange={(e) => setNewDestCode(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {countries.map((c) => (
                    <option key={c.id} value={c.isoCode}>
                      {c.name} ({c.isoCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4 space-y-1.5">
                <label
                  htmlFor="corridor-notes"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Border Post / Transit Note (Optional)
                </label>
                <input
                  id="corridor-notes"
                  type="text"
                  placeholder="e.g. Seme-Krake & Aflao bonded transit"
                  value={newCorridorNotes}
                  onChange={(e) => setNewCorridorNotes(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>

              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="w-full h-10 gap-1.5"
                >
                  <Plus size={15} />
                  <span>Add Corridor</span>
                </Button>
              </div>
            </form>

            {/* Corridors List */}
            {corridors.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No operating corridors added yet. Use the selector above to add
                your first origin → destination trade lane.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {corridors.map((corr) => {
                  const originName =
                    countries.find(
                      (c) =>
                        c.isoCode.toUpperCase() ===
                        corr.originCountryCode.toUpperCase(),
                    )?.name || corr.originCountryCode;
                  const destName =
                    countries.find(
                      (c) =>
                        c.isoCode.toUpperCase() ===
                        corr.destinationCountryCode.toUpperCase(),
                    )?.name || corr.destinationCountryCode;

                  return (
                    <div
                      key={corr.key}
                      className="p-3.5 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <CorridorBadge
                          origin={corr.originCountryCode}
                          destination={corr.destinationCountryCode}
                          size="md"
                        />
                        <div>
                          <p className="font-semibold text-sm text-foreground">
                            {originName} ➔ {destName}
                          </p>
                          {corr.notes && (
                            <p className="text-xs text-muted-foreground">
                              {corr.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleCorridorActive(corr.key)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border border-border hover:bg-muted/60 transition-colors"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              corr.isActive
                                ? "bg-emerald-500"
                                : "bg-muted-foreground"
                            }`}
                          />
                          <span>{corr.isActive ? "Active" : "Paused"}</span>
                        </button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveCorridor(corr.key)}
                          className="text-destructive hover:bg-destructive/10"
                          aria-label={`Remove corridor ${corr.originCountryCode} to ${corr.destinationCountryCode}`}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveCorridors}
                disabled={
                  upsertCorridorsMutation.isPending ||
                  upsertProfileMutation.isPending
                }
                className="gap-2"
              >
                {(upsertCorridorsMutation.isPending ||
                  upsertProfileMutation.isPending) && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                <span>Save Operating Corridors</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Fleet Capacity Manager (VehicleType, quantity, max payload kg) */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-4 border-b border-border/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                <Truck size={18} className="text-primary" />
                <span>
                  2. Fleet Capacity Manager (Vehicle Type, Quantity &amp; Max
                  Payload kg)
                </span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Register your active vehicle types, unit quantities, and per-unit
                payload ratings in kilograms.
              </p>
            </div>
            <Badge
              variant="outline"
              className="font-mono text-xs tabular-nums"
            >
              {totalVehicles} Units • {totalPayloadKg.toLocaleString()} kg (
              {totalMetricTons} MT)
            </Badge>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {fleetError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={16} className="shrink-0" />
                <span>{fleetError}</span>
              </div>
            )}

            {fleetSuccess && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2"
              >
                <Check size={16} className="shrink-0" />
                <span>{fleetSuccess}</span>
              </div>
            )}

            {/* Add Fleet Entry Form */}
            <form
              onSubmit={handleAddFleetEntry}
              className="p-4 rounded-xl bg-muted/30 border border-border grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4 space-y-1.5">
                <label
                  htmlFor="fleet-vehicle-type"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Vehicle Type *
                </label>
                <select
                  id="fleet-vehicle-type"
                  value={newVehicleTypeId}
                  onChange={(e) => setNewVehicleTypeId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {vehicleTypes.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {vt.label} ({vt.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label
                  htmlFor="fleet-quantity"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Quantity *
                </label>
                <input
                  id="fleet-quantity"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={newQuantity}
                  onChange={(e) => setNewQuantity(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="fleet-max-payload"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  Max Payload per Unit (kg) *
                </label>
                <input
                  id="fleet-max-payload"
                  type="number"
                  min={1}
                  step={100}
                  required
                  value={newMaxPayloadKg}
                  onChange={(e) => setNewMaxPayloadKg(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>

              <div className="sm:col-span-3 flex items-end gap-2">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="w-full h-10 gap-1.5"
                >
                  <Plus size={15} />
                  <span>Add / Update Vehicle</span>
                </Button>
              </div>
            </form>

            {/* Fleet Entries Table */}
            {fleet.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No fleet vehicles added yet. Select a vehicle type, quantity,
                and payload capacity above.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden tabular-nums">
                {fleet.map((row) => {
                  const vt = vehicleTypes.find(
                    (v) => v.id === row.vehicleTypeId,
                  );
                  const label = vt?.label || vt?.code || "Freight Vehicle";
                  const lineTotalKg = row.quantity * row.maxPayloadKg;

                  return (
                    <div
                      key={row.key}
                      className="p-3.5 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-foreground">
                            {label}
                          </span>
                          {vt?.code && (
                            <Badge
                              variant="outline"
                              size="sm"
                              className="font-mono"
                            >
                              {vt.code}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono">
                          Aggregate class lift:{" "}
                          <strong className="text-foreground">
                            {lineTotalKg.toLocaleString()} kg
                          </strong>{" "}
                          ({(lineTotalKg / 1000).toFixed(1)} MT)
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground">Qty:</span>
                          <input
                            type="number"
                            min={1}
                            aria-label={`Quantity for ${label}`}
                            value={row.quantity}
                            onChange={(e) =>
                              handleUpdateFleetRow(
                                row.key,
                                "quantity",
                                e.target.value,
                              )
                            }
                            className="h-8 w-20 rounded border border-input bg-background px-2 text-xs font-mono tabular-nums"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground">
                            Max kg:
                          </span>
                          <input
                            type="number"
                            min={1}
                            step={100}
                            aria-label={`Max payload kg for ${label}`}
                            value={row.maxPayloadKg}
                            onChange={(e) =>
                              handleUpdateFleetRow(
                                row.key,
                                "maxPayloadKg",
                                e.target.value,
                              )
                            }
                            className="h-8 w-28 rounded border border-input bg-background px-2 text-xs font-mono tabular-nums"
                          />
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveFleetRow(row.key)}
                          className="text-destructive hover:bg-destructive/10"
                          aria-label={`Remove ${label} from fleet`}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <Link
                href="/shipments"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <span>Go to Assigned Shipments Console</span>
                <ArrowRight size={13} />
              </Link>

              <Button
                type="button"
                size="sm"
                onClick={handleSaveFleet}
                disabled={
                  upsertFleetMutation.isPending ||
                  upsertProfileMutation.isPending
                }
                className="gap-2"
              >
                {(upsertFleetMutation.isPending ||
                  upsertProfileMutation.isPending) && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                <span>Save Fleet Capacity</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </RequireRole>
  );
}
