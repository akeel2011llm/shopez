import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { INTL_TAG, type Locale } from '@/i18n/locales';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBHD(amount: number, locale: Locale = 'en'): string {
  const number = new Intl.NumberFormat(INTL_TAG[locale], {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(amount);
  // Arabic uses the dinar's own abbreviation; English keeps the ISO code.
  return locale === 'ar' ? `${number} د.ب` : `BHD ${number}`;
}

export function formatDate(date: Date | string, locale: Locale = 'en'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(INTL_TAG[locale], {
    timeZone: 'Asia/Bahrain',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export function formatRelativeTime(date: Date | string, locale: Locale = 'en'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffDays >= 7) return formatDate(d, locale);

  if (locale === 'ar') {
    // Arabic needs real plural and tense agreement, which Intl provides.
    const rtf = new Intl.RelativeTimeFormat(INTL_TAG.ar, { numeric: 'auto' });
    if (diffMins < 1) return 'الآن';
    if (diffMins < 60) return rtf.format(-diffMins, 'minute');
    if (diffHours < 24) return rtf.format(-diffHours, 'hour');
    return rtf.format(-diffDays, 'day');
  }

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

export function generateId(): string {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
}
