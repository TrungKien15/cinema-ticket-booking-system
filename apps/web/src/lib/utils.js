import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Format currency in VND as per requirements (e.g. 95.000 ₫)
 */
export function formatCurrencyVND(amount) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
}

/**
 * Format date in Asia/Ho_Chi_Minh timezone (e.g. 20/12/2026)
 */
export function formatDateVN(date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date));
}

/**
 * Format time in Asia/Ho_Chi_Minh timezone (e.g. 19:30)
 */
export function formatTimeVN(date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(date));
}

/**
 * Format datetime in Asia/Ho_Chi_Minh timezone
 */
export function formatDateTimeVN(date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(date));
}

/**
 * Return YYYY-MM-DD string in Asia/Ho_Chi_Minh timezone
 */
export function getDateKeyVN(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date));
}

/**
 * Return time slot ('morning' | 'afternoon' | 'evening') in Asia/Ho_Chi_Minh
 */
export function getTimeSlotVN(date) {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hour12: false,
  }).format(new Date(date));
  const hour = Number(hourStr);

  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}
