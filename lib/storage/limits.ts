export const MAX_BRANDING_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PATIENT_DOCUMENT_BYTES = 15 * 1024 * 1024;
export const MAX_RESOURCE_FILE_BYTES = 25 * 1024 * 1024;

export function formatMaxSize(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

// Tipos permitidos (espejo de allowed_mime_types de cada bucket, migración
// 20261202100000). La extensión del archivo guardado sale de esta lista, nunca
// del nombre que manda el navegador.
export const BRANDING_IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const PATIENT_DOCUMENT_TYPES: Record<string, string> = {
  ...BRANDING_IMAGE_TYPES,
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

export const RESOURCE_FILE_TYPES: Record<string, string> = {
  ...PATIENT_DOCUMENT_TYPES,
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};

/** Extensión segura para el tipo del archivo, o null si el tipo no está permitido. */
export function allowedExtension(file: File, allowed: Record<string, string>): string | null {
  return allowed[file.type] ?? null;
}

/** Nombre de objeto en Storage: aleatorio + extensión de la lista blanca. */
export function storageObjectName(ext: string): string {
  return `${crypto.randomUUID()}.${ext}`;
}
