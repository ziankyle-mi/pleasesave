import { z } from 'zod';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB hard cap for image uploads
export const MAX_DATA_URL_LENGTH = 2_000_000; // ~1.5 MB decoded cap for persisted compressed images
export const MAX_IMAGE_PIXELS = 25_000_000; // Guard against PNG/WebP decompression bombs
export const MAX_GOALS = 100;
export const MAX_HABITS = 50;
export const MAX_LOGS = 2000;

const SAFE_IMAGE_ID_RE = /^(?:img_[a-z0-9_]{4,64}|icon:[a-z0-9-]{2,32})$/;
const SAFE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeImageId(value: string | null | undefined): value is string {
  return typeof value === 'string' && SAFE_IMAGE_ID_RE.test(value);
}

export function isSafeImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_DATA_URL_LENGTH &&
    SAFE_DATA_URL_RE.test(value)
  );
}

// ============================================================================
// 1. Strict Zod Validation Schemas (.strict() blocks unknown / prototype keys)
// ============================================================================

export const BudgetExpenseSchema = z
  .object({
    label: z.string().trim().min(1, 'Expense label is required').max(40),
    amount: z.number().finite().min(0).max(10_000_000)
  })
  .strict();

export const HabitBudgetSchema = z
  .object({
    enabled: z.boolean(),
    income: z.number().finite().min(0).max(10_000_000),
    expenses: z.array(BudgetExpenseSchema).max(20)
  })
  .strict();

export const GoalInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a name for your goal').max(60),
    targetAmount: z.number().finite().min(1, 'Target price must be greater than 0').max(100_000_000),
    startingBalance: z.number().finite().min(0, 'Starting balance cannot be negative').max(100_000_000)
  })
  .strict();

export const HabitInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a habit name').max(48),
    amount: z.number().finite().min(1, 'Saving amount must be greater than 0').max(10_000_000),
    scheduleType: z.enum(['weekdays', 'monthly']),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    dayOfMonth: z.number().int().min(1).max(31).nullable(),
    budget: HabitBudgetSchema
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.scheduleType === 'weekdays' && val.weekdays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weekdays'],
        message: 'Select at least one day of the week'
      });
    }
    if (val.scheduleType === 'monthly' && (val.dayOfMonth === null || val.dayOfMonth < 1 || val.dayOfMonth > 31)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dayOfMonth'],
        message: 'Choose a day between 1 and 31'
      });
    }
  });

export const DepositInputSchema = z
  .object({
    amount: z.number().finite().min(1, 'Enter an amount greater than 0').max(100_000_000),
    label: z.string().trim().min(1).max(60),
    habitId: z.string().max(64).nullable()
  })
  .strict();

const PersistedGoalSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().trim().min(1).max(60),
    targetAmount: z.number().finite().min(1).max(100_000_000),
    savedAmount: z.number().finite().min(0).max(100_000_000),
    startingBalance: z.number().finite().min(0).max(100_000_000),
    imageId: z
      .string()
      .max(80)
      .regex(SAFE_IMAGE_ID_RE, 'Invalid image reference')
      .nullable(),
    status: z.enum(['active', 'queued', 'funded', 'bought']),
    createdAt: z.string().max(40),
    fundedAt: z.string().max(40).nullable(),
    boughtAt: z.string().max(40).nullable()
  })
  .strict();

const PersistedHabitSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(48),
    amount: z.number().finite().min(1).max(10_000_000),
    scheduleType: z.enum(['weekdays', 'monthly']),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    dayOfMonth: z.number().int().min(1).max(31).nullable(),
    active: z.boolean(),
    budget: HabitBudgetSchema
  })
  .strict();

const PersistedDepositSchema = z
  .object({
    id: z.string().min(1).max(64),
    timestamp: z.string().max(40),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    habitId: z.string().max(64).nullable(),
    label: z.string().trim().min(1).max(60),
    totalAmount: z.number().finite().min(1).max(100_000_000),
    kind: z.enum(['deposit', 'withdrawal']).optional(),
    allocations: z
      .array(
        z
          .object({
            goalId: z.string().min(1).max(64),
            goalTitle: z.string().max(60),
            amount: z.number().finite().min(0).max(100_000_000)
          })
          .strict()
      )
      .max(50)
  })
  .strict();

export const PersistedStateSchema = z
  .object({
    version: z.literal(1),
    currency: z.string().min(1).max(4),
    goals: z.array(PersistedGoalSchema).max(MAX_GOALS),
    habits: z.array(PersistedHabitSchema).max(MAX_HABITS),
    logs: z.array(PersistedDepositSchema).max(MAX_LOGS)
  })
  .strict();

export function formatErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof z.ZodError) {
    return err.issues[0]?.message || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

// ============================================================================
// 2. Magic-Byte Image Signature Verification & EXIF-Stripping Compression
// ============================================================================

export type ValidatedImageExt = 'jpg' | 'png' | 'webp';

/**
 * Inspect actual file header bytes (never trust extension or MIME header alone).
 */
export function validateImageMagicBytes(
  buffer: Uint8Array
): { valid: true; ext: ValidatedImageExt; mime: string } | { valid: false; ext: null; mime: null } {
  if (buffer.length < 12) {
    return { valid: false, ext: null, mime: null };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: 'jpg', mime: 'image/jpeg' };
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
    return { valid: true, ext: 'png', mime: 'image/png' };
  }

  // WebP: RIFF .... WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, ext: 'webp', mime: 'image/webp' };
  }

  return { valid: false, ext: null, mime: null };
}

export function generateSafeFilename(ext: ValidatedImageExt): string {
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${uuid}.${ext}`;
}

export interface SafeImageResult {
  file: File;
  dataUrl: string;
  filename: string;
  mime: string;
}

export async function validateAndCompressImage(file: File, maxWidth = 900, quality = 0.84): Promise<SafeImageResult> {
  if (!file) throw new Error('No file selected');
  if (file.size === 0) throw new Error('Selected file is empty');
  if (file.size > MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Image is ${mb} MB. Maximum allowed size is 5 MB`);
  }

  const headSlice = await file.slice(0, 16).arrayBuffer();
  const magic = validateImageMagicBytes(new Uint8Array(headSlice));
  if (!magic.valid) {
    throw new Error('That file is not a valid JPG, PNG, or WebP image');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = objectUrl;
    });

    if (
      img.naturalWidth <= 0 ||
      img.naturalHeight <= 0 ||
      img.naturalWidth > 10000 ||
      img.naturalHeight > 10000 ||
      img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS
    ) {
      throw new Error('Image dimensions are too large');
    }

    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', quality);
    });

    const finalBlob = blob && blob.type === 'image/webp'
      ? blob
      : await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', quality);
        });

    const finalExt: ValidatedImageExt = finalBlob.type === 'image/webp' ? 'webp' : 'jpg';
    const filename = generateSafeFilename(finalExt);
    const safeFile = new File([finalBlob], filename, { type: finalBlob.type });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not convert compressed image'));
      reader.readAsDataURL(finalBlob);
    });

    return {
      file: safeFile,
      dataUrl,
      filename,
      mime: finalBlob.type
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
