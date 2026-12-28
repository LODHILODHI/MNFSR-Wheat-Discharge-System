import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;

const ALLOWED_TYPES: Record<string, { ext: string; magic: (bytes: Uint8Array) => boolean }> = {
  "application/pdf": {
    ext: "pdf",
    magic: (bytes) =>
      bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46,
  },
  "image/jpeg": {
    ext: "jpg",
    magic: (bytes) =>
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  "image/png": {
    ext: "png",
    magic: (bytes) =>
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47,
  },
  "image/webp": {
    ext: "webp",
    magic: (bytes) =>
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50,
  },
};

export type SavedUpload = {
  storedPath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

function uploadRoot() {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./storage/uploads");
}

function assertInsideRoot(filePath: string) {
  const root = uploadRoot();
  const resolved = path.resolve(filePath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid upload path.");
  }
  return resolved;
}

export function collectUploadFiles(formData: FormData, fieldName: string) {
  return formData
    .getAll(fieldName)
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
}

export async function validateUploads(files: File[]) {
  if (files.length > MAX_FILES) {
    return `You can upload at most ${MAX_FILES} documents.`;
  }

  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      return `${file.name} is larger than 5 MB.`;
    }

    const allowed = ALLOWED_TYPES[file.type];
    if (!allowed) {
      return `${file.name} must be a PDF, JPEG, PNG, or WebP file.`;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!allowed.magic(bytes)) {
      return `${file.name} does not match its file type.`;
    }
  }

  return null;
}

export async function saveUploads(files: File[], folder: string): Promise<SavedUpload[]> {
  const saved: SavedUpload[] = [];

  for (const file of files) {
    const allowed = ALLOWED_TYPES[file.type];
    if (!allowed) {
      throw new Error("Unsupported file type.");
    }

    const relativeDir = path.join(folder);
    const absoluteDir = assertInsideRoot(path.join(uploadRoot(), relativeDir));
    await mkdir(absoluteDir, { recursive: true });

    const storedName = `${randomUUID()}.${allowed.ext}`;
    const storedPath = path.join(relativeDir, storedName).replaceAll("\\", "/");
    const absolutePath = assertInsideRoot(path.join(uploadRoot(), storedPath));
    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(absolutePath, bytes);

    saved.push({
      storedPath,
      originalName: file.name.slice(0, 180),
      mimeType: file.type,
      sizeBytes: file.size,
    });
  }

  return saved;
}

export async function readStoredUpload(storedPath: string) {
  const absolutePath = assertInsideRoot(path.join(uploadRoot(), storedPath));
  return readFile(absolutePath);
}
