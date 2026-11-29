"use client";

import React, { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, AlertCircle } from "lucide-react";
import {
  Role,
  COUNTRY_CONFIG,
  SUPPORTED_COUNTRY_CODES,
  CreateRequirementSchema,
  decimalStringToMinor,
  bigintToSafeInt,
  type CreateRequirementInput,
} from "@afritrade/shared";
import {
  useCategories,
  useMeasureUnits,
  useCountries,
  useUploadMedia,
  useDeleteMediaAsset,
  useCreateRequirement,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Textarea,
  Dropdown,
  ImageUploader,
  type UploadedImageItem,
} from "@afritrade/ui";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";

const CURRENCY_OPTIONS = [
  { value: "USD", label: "USD ($)" },
  { value: "NGN", label: "NGN (₦)" },
  { value: "ZAR", label: "ZAR (R)" },
  { value: "GHS", label: "GHS (GH₵)" },
  { value: "XOF", label: "XOF (CFA)" },
];

export default function NewBuyerRequirementPage() {
  const router = useRouter();
  const { data: categories = [] } = useCategories();
  const { data: measureUnits = [] } = useMeasureUnits();
  const { data: countries = [] } = useCountries();

  const uploadMediaMutation = useUploadMedia();
  const deleteMediaMutation = useDeleteMediaAsset();
  const createRequirementMutation = useCreateRequirement();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [quantity, setQuantity] = useState("100");
  const [unitId, setUnitId] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [destinationCountryCode, setDestinationCountryCode] = useState("NG");
  const [destinationCity, setDestinationCity] = useState("");
  const [deliveryPort, setDeliveryPort] = useState("");
  const [targetBudgetDecimal, setTargetBudgetDecimal] = useState("");
  const [budgetCurrency, setBudgetCurrency] = useState("USD");
  const [uploadedImages, setUploadedImages] = useState<UploadedImageItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!categoryId && categories.length > 0 && categories[0]) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (!unitId && measureUnits.length > 0 && measureUnits[0]) {
      setUnitId(measureUnits[0].id);
    }
  }, [measureUnits, unitId]);

  async function handleUploadFile(file: File) {
    setFormError(null);
    try {
      const payload = await buildUploadMediaPayload(file);
      const asset = await uploadMediaMutation.mutateAsync(payload);
      setUploadedImages((prev) => [
        ...prev,
        {
          id: asset.id,
          url: asset.url,
          objectKey: asset.objectKey,
          mimeType: asset.mimeType,
          fileSizeBytes: asset.fileSizeBytes,
          sortOrder: prev.length,
          moderationStatus: asset.moderationStatus,
          rejectReason: asset.rejectReason,
        },
      ]);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError("Unable to upload requirement reference photo.");
      }
    }
  }

  async function handleRemoveImage(id: string) {
    setUploadedImages((prev) => prev.filter((item) => item.id !== id));
    try {
      await deleteMediaMutation.mutateAsync(id);
    } catch {
      // Remove from local selection even if asset cleanup fails
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    try {
      let targetBudget: { amountMinor: number; currency: string } | undefined;
      if (targetBudgetDecimal.trim()) {
        const minorBig = decimalStringToMinor(targetBudgetDecimal.trim(), 2);
        const amountMinor = bigintToSafeInt(minorBig);
        if (amountMinor > 0) {
          targetBudget = {
            amountMinor,
            currency: budgetCurrency,
          };
        }
      }

      const rawPayload: CreateRequirementInput = {
        title: title.trim(),
        description: description.trim(),
        categoryId,
        quantity: Number.parseInt(quantity, 10),
        unitId,
        isRecurring,
        destinationCountryCode: destinationCountryCode.toUpperCase(),
        destinationCity: destinationCity.trim(),
        ...(deliveryPort.trim() ? { deliveryPort: deliveryPort.trim() } : {}),
        ...(targetBudget ? { targetBudget } : {}),
        ...(uploadedImages.length > 0
          ? { mediaAssetIds: uploadedImages.map((img) => img.id) }
          : {}),
      };

      const parsed = CreateRequirementSchema.safeParse(rawPayload);
      if (!parsed.success) {
        setFormError(
          parsed.error.issues[0]?.message ??
            "Please check all required procurement fields.",
        );
        return;
      }

      await createRequirementMutation.mutateAsync(parsed.data);
      router.push("/dashboard/requirements");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError("Failed to post trade requirement.");
      }
    }
  }

  const categoryOptions = categories.map((cat) => ({
    value: cat.id,
    label: cat.name,
  }));

  const unitOptions = measureUnits.map((u) => ({
    value: u.id,
    label: `${u.label} (${u.code})`,
  }));

  const countryOptions = (
    countries.length > 0
      ? countries
      : SUPPORTED_COUNTRY_CODES.map((code) => ({
          id: `c-${code.toLowerCase()}`,
          isoCode: code,
          name: COUNTRY_CONFIG[code].name,
        }))
  ).map((c) => ({
    value: c.isoCode,
    label: `${c.name} (${c.isoCode})`,
  }));

  return (
    <RequireRole roles={[Role.BUYER]}>
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 pb-4 border-b border-border">
          <Link
            href="/dashboard/requirements"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground w-fit"
          >
            <ArrowLeft size={14} />
            <span>Back to My RFQs</span>
          </Link>
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
              Post a New RFQ
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Publish a cross-border procurement Request for Quotation (RFQ) to receive competitive quotes from verified African suppliers.
            </p>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive flex items-center gap-2.5"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <Card className="border border-border shadow-sm">
          <CardHeader className="pb-4 border-b border-border/60">
            <CardTitle className="text-lg font-bold">
              Requirement Specifications
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              Requirements remain open for 14 days and can be renewed within 4 days of expiry.
            </p>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleCreateSubmit} className="space-y-5">
              <Input
                id="req-title"
                label="Requirement Title"
                required
                placeholder="e.g. 500 Metric Tonnes Grade-A Yellow Maize"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Dropdown
                  id="req-category"
                  label="Commodity Category"
                  required
                  value={categoryId}
                  onChange={(val) => setCategoryId(val)}
                  options={categoryOptions}
                />

                <Input
                  id="req-quantity"
                  label="Required Quantity"
                  type="number"
                  min={1}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />

                <Dropdown
                  id="req-unit"
                  label="Measure Unit"
                  required
                  value={unitId}
                  onChange={(val) => setUnitId(val)}
                  options={unitOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Dropdown
                  id="req-dest-country"
                  label="Destination Country"
                  required
                  value={destinationCountryCode}
                  onChange={(val) => setDestinationCountryCode(val)}
                  options={countryOptions}
                  showSearch={false}
                />

                <Input
                  id="req-dest-city"
                  label="Destination City / Hub"
                  required
                  placeholder="e.g. Lagos, Tema, Durban"
                  value={destinationCity}
                  onChange={(e) => setDestinationCity(e.target.value)}
                />

                <Input
                  id="req-delivery-port"
                  label="Delivery Port (Optional)"
                  placeholder="e.g. Apapa Port"
                  value={deliveryPort}
                  onChange={(e) => setDeliveryPort(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <Input
                  id="req-target-budget"
                  label="Target Total Budget (Optional)"
                  placeholder="e.g. 125000.00"
                  value={targetBudgetDecimal}
                  onChange={(e) => setTargetBudgetDecimal(e.target.value)}
                />

                <Dropdown
                  id="req-budget-currency"
                  label="Budget Currency"
                  value={budgetCurrency}
                  onChange={(val) => setBudgetCurrency(val)}
                  options={CURRENCY_OPTIONS}
                  showSearch={false}
                />

                <div className="flex items-center gap-2.5 h-10 px-3 rounded-md border border-border bg-muted/20">
                  <input
                    id="req-recurring"
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
                  />
                  <label
                    htmlFor="req-recurring"
                    className="text-xs font-semibold text-foreground cursor-pointer select-none"
                  >
                    Recurring Monthly Procurement
                  </label>
                </div>
              </div>

              <Textarea
                id="req-description"
                label="Quality, Moisture & Delivery Specifications"
                required
                placeholder="Detail grade requirements, packaging format, inspection standards, and preferred delivery schedule (minimum 10 characters)…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <ImageUploader
                label="Specification & Reference Photos (Optional, up to 5)"
                images={uploadedImages}
                maxImages={5}
                maxFileMb={5}
                isUploading={uploadMediaMutation.isPending}
                onUploadFile={handleUploadFile}
                onRemove={handleRemoveImage}
                onReorder={(reordered) => setUploadedImages(reordered)}
              />

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/requirements">Cancel</Link>
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={createRequirementMutation.isPending}
                  leftIcon={<Plus size={15} />}
                >
                  Publish RFQ
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </RequireRole>
  );
}
