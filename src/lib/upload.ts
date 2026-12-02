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
const UPLOAD_TIMEOUT_MS = 15_000;

export interface UploadResult {
  url: string;
  filename: string;
}

/**
 * Inspect binary magic bytes to verify the true file format (prevents MIME-type spoofing)
 */
export function detectImageMimeFromBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

async function uploadToSupabaseStorage(
  buffer: Buffer,
  mimeType: string,
  ext: string,
  supabaseUrl: string,
  serviceRoleKey: string,
  bucket: string
): Promise<UploadResult> {
  const baseUrl = supabaseUrl.replace(/\/$/, "");
  const safeBucket = encodeURIComponent(bucket);
  const objectPath = `${Date.now()}-${nanoid(10)}${ext}`;

  const response = await fetch(
    `${baseUrl}/storage/v1/object/${safeBucket}/${objectPath}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Gagal mengunggah gambar ke Supabase Storage (${response.status})${errText ? `: ${errText.slice(0, 120)}` : ""}`
    );
  }

  return {
    url: `${baseUrl}/storage/v1/object/public/${safeBucket}/${objectPath}`,
    filename: objectPath,
  };
}

async function uploadToCloudinary(
  buffer: Buffer,
  mimeType: string,
  ext: string,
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
  formData.append("file", blob, `upload-${Date.now()}${ext}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    }
  );

  const data = await response.json().catch(() => ({}));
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
 * Save an uploaded image file with strict MIME + magic-byte validation.
 * Storage priority:
 *  1. Supabase Storage (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 *  2. Cloudinary (CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET)
 *  3. Local public/uploads (development / self-hosted only; blocked on Vercel)
 */
export async function saveUploadedFile(file: File): Promise<UploadResult> {
  if (file.size === 0) {
    throw new Error("Berkas gambar kosong");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Ukuran berkas melebihi batas maksimal 2 MB");
  }

  const declaredExt = ALLOWED_MIME_TYPES[file.type];
  if (!declaredExt) {
    throw new Error("Format berkas harus berupa JPG, PNG, atau WEBP");
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime || detectedMime !== file.type) {
    throw new Error("Isi berkas tidak sesuai dengan format gambar JPG, PNG, atau WEBP yang sah");
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const supabaseBucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || "uploads";

  if (supabaseUrl && supabaseServiceKey) {
    return uploadToSupabaseStorage(
      buffer,
      detectedMime,
      declaredExt,
      supabaseUrl,
      supabaseServiceKey,
      supabaseBucket
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (cloudName && apiKey && apiSecret) {
    return uploadToCloudinary(
      buffer,
      detectedMime,
      declaredExt,
      cloudName,
      apiKey,
      apiSecret
    );
  }

  if (process.env.VERCEL === "1") {
    throw new Error(
      "Unggah gambar di Vercel memerlukan konfigurasi Supabase Storage (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET) atau Cloudinary."
    );
  }

  const filename = `${Date.now()}-${nanoid(10)}${declaredExt}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads");

  await fs.mkdir(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, filename);
  await fs.writeFile(filePath, buffer);

  return {
    url: `/uploads/${filename}`,
    filename,
  };
}
