"use client";

import React, { useRef, useState, useId } from "react";
import {
  UploadCloud,
  Trash2,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  XCircle,
  Image as ImageIcon,
  AlertCircle,
} from "lucide-react";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MediaModerationStatus,
  type AllowedMediaMimeType,
} from "@afritrade/shared";
import { cn } from "../lib/utils";
import { Badge } from "./Badge";
import { Button } from "./Button";

export interface UploadedImageItem {
  id: string;
  url?: string;
  objectKey?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  sortOrder?: number;
  moderationStatus?: MediaModerationStatus;
  rejectReason?: string | null;
}

export interface ImageUploaderProps {
  images: UploadedImageItem[];
  onUploadFile: (file: File) => void | Promise<void>;
  onRemove?: (id: string) => void;
  onReorder?: (reorderedImages: UploadedImageItem[]) => void;
  maxImages?: number;
  maxFileMb?: number;
  isUploading?: boolean;
  disabled?: boolean;
  label?: string;
  helperText?: string;
  className?: string;
}

function ModerationBadge({ status }: { status?: MediaModerationStatus }) {
  switch (status) {
    case MediaModerationStatus.APPROVED:
      return (
        <Badge
          variant="success"
          size="sm"
          icon={<CheckCircle2 size={11} />}
        >
          Approved
        </Badge>
      );
    case MediaModerationStatus.REJECTED:
      return (
        <Badge
          variant="destructive"
          size="sm"
          icon={<XCircle size={11} />}
        >
          Rejected
        </Badge>
      );
    case MediaModerationStatus.PENDING:
    default:
      return (
        <Badge
          variant="warning"
          size="sm"
          icon={<Clock size={11} />}
        >
          Pending Review
        </Badge>
      );
  }
}

export function ImageUploader({
  images,
  onUploadFile,
  onRemove,
  onReorder,
  maxImages = 5,
  maxFileMb = 5,
  isUploading = false,
  disabled = false,
  label = "Product & Lot Photos",
  helperText,
  className,
}: ImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const maxBytes = maxFileMb * 1024 * 1024;
  const remainingSlots = Math.max(0, maxImages - images.length);
  const isAtCapacity = images.length >= maxImages;

  const processFiles = (fileList: FileList | File[] | null) => {
    if (!fileList || disabled || isUploading) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    if (images.length >= maxImages) {
      setValidationError(`Maximum of ${maxImages} images reached.`);
      return;
    }

    let acceptedCount = 0;
    for (const file of files) {
      if (images.length + acceptedCount >= maxImages) {
        setValidationError(`Maximum of ${maxImages} images reached.`);
        break;
      }

      if (
        !ALLOWED_MEDIA_MIME_TYPES.includes(
          file.type as AllowedMediaMimeType,
        )
      ) {
        setValidationError(
          `Invalid file "${file.name}": Only JPEG, PNG, and WEBP images are permitted.`,
        );
        continue;
      }

      if (file.size > maxBytes) {
        setValidationError(
          `File "${file.name}" exceeds the ${maxFileMb} MB size limit.`,
        );
        continue;
      }

      setValidationError(null);
      acceptedCount += 1;
      void onUploadFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    processFiles(e.target.files);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isUploading) {
      setIsDragActive(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    processFiles(e.dataTransfer?.files ?? null);
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    if (!onReorder) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    const next = [...images];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(targetIndex, 0, moved);

    const normalized = next.map((item, idx) => ({
      ...item,
      sortOrder: idx,
    }));
    onReorder(normalized);
  };

  return (
    <div className={cn("w-full space-y-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none"
        >
          {label}
        </label>
        <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums">
          {images.length} / {maxImages} images
        </span>
      </div>

      {/* Dropzone & File Picker */}
      <div
        data-testid="image-uploader-dropzone"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative rounded-md border-2 border-dashed p-5 transition-colors text-center",
          isDragActive
            ? "border-primary bg-primary/5"
            : "border-border bg-muted/20 hover:border-primary/50",
          (disabled || isAtCapacity) && "opacity-60 cursor-not-allowed",
        )}
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept={ALLOWED_MEDIA_MIME_TYPES.join(",")}
          multiple={remainingSlots > 1}
          disabled={disabled || isUploading}
          onChange={handleFileChange}
          className="sr-only"
        />

        <div className="flex flex-col items-center justify-center gap-2">
          <div className="p-2.5 rounded-full bg-primary/10 text-primary">
            <UploadCloud size={22} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {isAtCapacity
                ? `Maximum of ${maxImages} images uploaded`
                : "Drag and drop images here, or browse files"}
            </p>
            <p className="text-xs text-muted-foreground">
              {helperText ??
                `JPEG, PNG, or WEBP • Up to ${maxFileMb} MB each (${remainingSlots} remaining)`}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || isUploading || isAtCapacity}
            isLoading={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-1"
          >
            Select Images
          </Button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-sm border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive min-w-0"
        >
          <AlertCircle size={14} className="shrink-0" />
          <span className="min-w-0 break-words">{validationError}</span>
        </div>
      )}

      {/* Ordered Thumbnails Grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {images.map((img, index) => (
            <div
              key={img.id}
              className="group relative rounded-md border border-border bg-card p-2.5 shadow-sm flex flex-col justify-between gap-2"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-sm bg-muted/40 border border-border/60 flex items-center justify-center">
                {img.url ? (
                  <img
                    src={img.url}
                    alt={`Uploaded image ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground">
                    <ImageIcon size={24} />
                    <span className="text-[11px] font-mono truncate max-w-[140px]">
                      {img.objectKey ?? img.id}
                    </span>
                  </div>
                )}
                <span className="absolute top-1.5 left-1.5 rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-mono font-bold text-foreground border border-border shadow-xs tabular-nums">
                  {index === 0 ? "#1 Cover" : `#${index + 1}`}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <ModerationBadge status={img.moderationStatus} />

                  <div className="flex items-center gap-1">
                    {onReorder && (
                      <>
                        <button
                          type="button"
                          disabled={disabled || index === 0}
                          onClick={() => moveImage(index, -1)}
                          aria-label={`Move image ${index + 1} earlier`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-xs border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <ArrowLeft size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled || index === images.length - 1}
                          onClick={() => moveImage(index, 1)}
                          aria-label={`Move image ${index + 1} later`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-xs border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <ArrowRight size={13} />
                        </button>
                      </>
                    )}

                    {onRemove && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemove(img.id)}
                        aria-label={`Remove image ${index + 1}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-xs border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {img.moderationStatus === MediaModerationStatus.REJECTED &&
                  img.rejectReason && (
                    <p className="text-[11px] text-destructive leading-snug break-words">
                      Reason: {img.rejectReason}
                    </p>
                  )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
