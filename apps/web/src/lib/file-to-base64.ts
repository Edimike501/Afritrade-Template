import type { AllowedMediaMimeType } from "@afritrade/shared";

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as base64 data URL"));
      }
    };
    reader.onerror = () => {
      reject(new Error("FileReader encountered an error reading the file"));
    };
    reader.readAsDataURL(file);
  });
}

export async function buildUploadMediaPayload(file: File): Promise<{
  fileName: string;
  mimeType: AllowedMediaMimeType;
  fileSizeBytes: number;
  fileBase64: string;
}> {
  const fileBase64 = await readFileAsDataUrl(file);
  return {
    fileName: file.name || "upload.jpg",
    mimeType: (file.type || "image/jpeg") as AllowedMediaMimeType,
    fileSizeBytes: Math.max(1, file.size),
    fileBase64,
  };
}
