export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 UUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generates an ISO timestamp strictly greater than `previousIso` if clocks collide,
 * ensuring client-side LWW updates always advance `updated_at`.
 */
export function nextUpdatedAt(previousIso?: string | null): string {
  const nowMs = Date.now();
  if (!previousIso) {
    return new Date(nowMs).toISOString();
  }
  const prevMs = Date.parse(previousIso);
  if (Number.isNaN(prevMs)) {
    return new Date(nowMs).toISOString();
  }
  return new Date(Math.max(nowMs, prevMs + 1)).toISOString();
}
