import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MediaModerationStatus } from "@afritrade/shared";
import { ImageUploader, type UploadedImageItem } from "./ImageUploader";

describe("ImageUploader component", () => {
  const sampleImages: UploadedImageItem[] = [
    {
      id: "img-1",
      url: "https://media.afritrade.test/lot-1.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 120000,
      sortOrder: 0,
      moderationStatus: MediaModerationStatus.APPROVED,
    },
    {
      id: "img-2",
      url: "https://media.afritrade.test/lot-2.png",
      mimeType: "image/png",
      fileSizeBytes: 240000,
      sortOrder: 1,
      moderationStatus: MediaModerationStatus.PENDING,
    },
    {
      id: "img-3",
      url: "https://media.afritrade.test/lot-3.webp",
      mimeType: "image/webp",
      fileSizeBytes: 180000,
      sortOrder: 2,
      moderationStatus: MediaModerationStatus.REJECTED,
      rejectReason: "Blurry photo",
    },
  ];

  it("renders existing thumbnails with moderation badges and count indicator", () => {
    render(
      <ImageUploader
        images={sampleImages}
        onUploadFile={jest.fn()}
        maxImages={5}
        maxFileMb={5}
      />,
    );

    expect(screen.getByText(/3 \/ 5/)).toBeInTheDocument();
    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("Pending Review")).toBeInTheDocument();
    expect(screen.getByText("Rejected")).toBeInTheDocument();
    expect(screen.getByText(/Blurry photo/)).toBeInTheDocument();
  });

  it("validates MIME type and file size client-side before invoking onUploadFile", () => {
    const handleUpload = jest.fn();
    const { container } = render(
      <ImageUploader
        images={[]}
        onUploadFile={handleUpload}
        maxImages={5}
        maxFileMb={2}
      />,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    // 1. Reject invalid MIME type (application/pdf)
    const invalidMimeFile = new File(["%PDF-1.4"], "doc.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [invalidMimeFile] } });
    expect(handleUpload).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Only JPEG, PNG, and WEBP images are permitted/i),
    ).toBeInTheDocument();

    // 2. Reject oversized file (> 2 MB)
    const oversizedBuffer = new Uint8Array(2.5 * 1024 * 1024);
    const oversizedFile = new File([oversizedBuffer], "huge.jpg", {
      type: "image/jpeg",
    });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });
    expect(handleUpload).not.toHaveBeenCalled();
    expect(screen.getByText(/exceeds the 2 MB size limit/i)).toBeInTheDocument();

    // 3. Accept valid image/webp within limit
    const validFile = new File(["webp-bytes"], "cocoa.webp", {
      type: "image/webp",
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(handleUpload).toHaveBeenCalledTimes(1);
    expect(handleUpload).toHaveBeenCalledWith(validFile);
  });

  it("supports remove and reorder controls on thumbnails", () => {
    const handleRemove = jest.fn();
    const handleReorder = jest.fn();

    render(
      <ImageUploader
        images={sampleImages}
        onUploadFile={jest.fn()}
        onRemove={handleRemove}
        onReorder={handleReorder}
      />,
    );

    // Move second image earlier
    const moveEarlierBtns = screen.getAllByRole("button", {
      name: /Move image .* earlier/i,
    });
    expect(moveEarlierBtns[0]).toBeDisabled();
    fireEvent.click(moveEarlierBtns[1]);

    expect(handleReorder).toHaveBeenCalledTimes(1);
    const reordered = handleReorder.mock.calls[0][0] as UploadedImageItem[];
    expect(reordered.map((item) => item.id)).toEqual(["img-2", "img-1", "img-3"]);

    // Remove first image
    const removeBtns = screen.getAllByRole("button", { name: /Remove image/i });
    fireEvent.click(removeBtns[0]);
    expect(handleRemove).toHaveBeenCalledWith("img-1");
  });

  it("prevents uploading when maxImages limit is reached", () => {
    const handleUpload = jest.fn();
    const { container } = render(
      <ImageUploader
        images={sampleImages.slice(0, 2)}
        onUploadFile={handleUpload}
        maxImages={2}
      />,
    );

    const dropzone = screen.getByTestId("image-uploader-dropzone");
    const validFile = new File(["jpeg-bytes"], "extra.jpg", {
      type: "image/jpeg",
    });
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [validFile] },
    });

    expect(handleUpload).not.toHaveBeenCalled();
    expect(container).toHaveTextContent(/Maximum of 2 images/i);
  });
});
