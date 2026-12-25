/**
 * `POST /admin/uploads` qabul qiladigan papkalar va har biri uchun ruxsat
 * etilgan formatlar (ADMIN_API.md §1.8, gamification-catalog.md §8).
 *
 * Papka ro'yxati yopiq: kalit yo'lga foydalanuvchi matni tushmasligi uchun
 * (path traversal) va admin panel kutmagan joyga fayl yozilmasligi uchun.
 */
export const SVG = 'image/svg+xml';
export const PNG = 'image/png';
export const WEBP = 'image/webp';
export const JPEG = 'image/jpeg';

const RASTER_AND_VECTOR = [PNG, WEBP, SVG, JPEG];
const TRANSPARENT = [SVG, PNG, WEBP];

export const UPLOAD_FOLDERS = {
  gamification: RASTER_AND_VECTOR,
  levels: RASTER_AND_VECTOR,
  rewards: RASTER_AND_VECTOR,
  'gift-boxes': RASTER_AND_VECTOR,
  notifications: RASTER_AND_VECTOR,
  payments: RASTER_AND_VECTOR,
  subscription: RASTER_AND_VECTOR,
  /** Shaffof fon kutiladi. */
  badges: TRANSPARENT,
  frames: TRANSPARENT,
  /** Kvadrat, ≥ 256 px; vektor qabul qilinmaydi. */
  avatars: [PNG, WEBP],
} as const satisfies Record<string, readonly string[]>;

export type UploadFolder = keyof typeof UPLOAD_FOLDERS;

export const UPLOAD_FOLDER_NAMES = Object.keys(UPLOAD_FOLDERS) as UploadFolder[];

/** Standart papka — admin `folder` yubormasa. */
export const DEFAULT_UPLOAD_FOLDER: UploadFolder = 'gamification';

export function isUploadFolder(value: string): value is UploadFolder {
  return Object.prototype.hasOwnProperty.call(UPLOAD_FOLDERS, value);
}

/** Yuklash hajmi chegarasi — admin panel ham shu qiymatni tekshiradi. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
