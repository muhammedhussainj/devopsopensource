import type { IconKey } from '../types/devops';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mdhussain15203026@gmail.com';

// Verbatim constraints synced with firebase-blueprint.json and firestore.rules
export const SCHEMA_LIMITS = {
  SECTION_TITLE_MIN: 1,
  SECTION_TITLE_MAX: 100,
  SECTION_SLUG_MAX: 100,
  SECTION_DESC_MAX: 400,
  SUBSECTION_TITLE_MIN: 1,
  SUBSECTION_TITLE_MAX: 100,
  SUBSECTION_DESC_MAX: 400,
  LESSON_TITLE_MIN: 1,
  LESSON_TITLE_MAX: 160,
  LESSON_DESC_MIN: 1,
  LESSON_DESC_MAX: 20000,
  AUTHOR_NAME_MAX: 100,
  MAX_ATTACHMENTS: 10,
  MAX_UPLOAD_BYTES: 10 * 1024 * 1024,
  MAX_ORDER: 1000,
} as const;

export const ALLOWED_ICON_KEYS: IconKey[] = [
  'terminal',
  'git',
  'box',
  'ship',
  'workflow',
  'cloud',
  'repeat',
  'layers',
  'settings',
  'book',
  'server',
  'shield',
];

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SCHEMA_LIMITS.SECTION_SLUG_MAX);
  return cleaned || 'section';
}

export function generateDocId(prefix: string): string {
  const safePrefix = slugify(prefix).slice(0, 32) || 'item';
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${safePrefix}-${suffix}`;
}

export function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(
  value: { toDate?: () => Date } | Date | string | null | undefined
): string {
  if (!value) return 'Just now';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string') {
    const parsed = new Date(value);
    date = Number.isNaN(parsed.getTime()) ? null : parsed;
  } else if (typeof value.toDate === 'function') {
    date = value.toDate();
  }
  if (!date || Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
