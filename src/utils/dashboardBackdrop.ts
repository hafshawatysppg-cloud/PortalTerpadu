import defaultDashboardBackdrop from '../assets/images/dashboard_sppg_backdrop_1797343902291.jpg';
import { isSafeImageSrc } from './imageCompression';

export const DEFAULT_DASHBOARD_BACKDROP = defaultDashboardBackdrop;

export function resolveDashboardBackdropSrc(customUrl?: string | null): {
  src: string;
  isCustom: boolean;
} {
  const trimmed = typeof customUrl === 'string' ? customUrl.trim() : '';
  if (trimmed && isSafeImageSrc(trimmed)) {
    return { src: trimmed, isCustom: true };
  }
  return { src: DEFAULT_DASHBOARD_BACKDROP, isCustom: false };
}
