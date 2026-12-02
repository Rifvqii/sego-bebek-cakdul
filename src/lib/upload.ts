import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { nanoid } from "nanoid";

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB

export interface UploadResult {
  url: string;
  filename: string;
}

async function uploadToCloudinary(
  buffer: Buffer,
  mimeType: string,
  cloudName: string,
  apiKey: string,
  apiSecret: string
): Promise<UploadResult> {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = process.env.CLOUDINARY_FOLDER || "sego-bebek-cak-dul";
  const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto
    .createHash("sha1")
    .update(signaturePayload)
    .digest("hex");

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  formData.append("file", blob, `upload-${Date.now()}${ALLOWED_MIME_TYPES[mimeType]}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  const data = await response.json();
  if (!response.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || "Gagal mengunggah gambar ke Cloudinary"
    );
  }

  return {
    url: data.secure_url,
    filename: data.public_id || `cloudinary-${timestamp}`,
  };
}

/**
 * Save an uploaded file to Cloudinary (if configured, e.g. on Vercel)
 * or fallback to local public/uploads directory.
 */
export async function saveUploadedFile(file: File): Promise<UploadResult> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Ukuran berkas melebihi batas maksimal 2 MB");
  }

  const ext = ALLOWED_MIME_TYPES[file.type];
  if (!ext) {
    throw new Error("Format berkas harus berupa JPG, PNG, atau WEBP");
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (cloudName && apiKey && apiSecret) {
    return uploadToCloudinary(buffer, file.type, cloudName, apiKey, apiSecret);
  }

  if (process.env.VERCEL === "1") {
    throw new Error(
      "Unggah gambar di Vercel memerlukan konfigurasi Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
    );
  }

  const filename = `${Date.now()}-${nanoid(10)}${ext}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads");

  await fs.mkdir(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, filename);
  await fs.writeFile(filePath, buffer);

  return {
    url: `/uploads/${filename}`,
    filename,
  };
}
