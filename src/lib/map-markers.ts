import type { BankWithStock, BloodGroup } from '@/types/database';

export const MUMBAI_CENTER = {
  lat: 19.076,
  lng: 72.8777,
  label: 'Mumbai Centre (BKC / Kurla West)',
};

export const MAP_PIN_COLORS = {
  exact: '#16a34a', // green-600
  alt: '#d97706',   // amber-600
  none: '#dc2626',  // red-600
  camp: '#15803d',  // green-700
  user: '#2563eb',  // blue-600
} as const;

/**
 * Teardrop SVG marker pin ported from blood-map-tool/map_service.py.
 */
export function buildTeardropPinSvg(color: string, kind: 'hospital' | 'camp' = 'hospital'): string {
  const inner =
    kind === 'camp'
      ? '<path d="M15 20s-7-4.5-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 22 11c0 4.5-7 9-7 9z" fill="#fff" transform="translate(-1 -1) scale(.9)"/>'
      : '<path d="M13 9h4v3h3v4h-3v3h-4v-3h-3v-4h3z" fill="#fff"/>';

  return `
    <div style="width:30px;height:42px;cursor:pointer;">
      <svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 30 42" aria-hidden="true">
        <path d="M15 1C7.27 1 1 7.27 1 15c0 9 14 26 14 26s14-17 14-26C29 7.27 22.73 1 15 1z"
              fill="${color}" filter="drop-shadow(0 1px 2px rgba(0,0,0,.35))"/>
        <circle cx="15" cy="14" r="8" fill="#fff"/>
        <circle cx="15" cy="14" r="6.2" fill="${color}"/>
        ${inner}
      </svg>
    </div>
  `.trim();
}

export function buildTeardropDataUrl(color: string, kind: 'hospital' | 'camp' = 'hospital'): string {
  const inner =
    kind === 'camp'
      ? '<path d="M15 20s-7-4.5-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 22 11c0 4.5-7 9-7 9z" fill="#fff" transform="translate(-1 -1) scale(.9)"/>'
      : '<path d="M13 9h4v3h3v4h-3v3h-4v-3h-3v-4h3z" fill="#fff"/>';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 30 42"><path d="M15 1C7.27 1 1 7.27 1 15c0 9 14 26 14 26s14-17 14-26C29 7.27 22.73 1 15 1z" fill="${color}"/><circle cx="15" cy="14" r="8" fill="#fff"/><circle cx="15" cy="14" r="6.2" fill="${color}"/>${inner}</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function buildUserLocationHtml(): string {
  return `
    <div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(37,99,235,0.22);cursor:grab;">
      <div style="width:13px;height:13px;border-radius:50%;background:#2563eb;border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);"></div>
    </div>
  `.trim();
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildBankPopupHtml(
  bank: BankWithStock,
  requestedGroup: BloodGroup,
  originLat: number,
  originLng: number
): string {
  const units = bank.stock[requestedGroup]?.units ?? 0;
  const distLine =
    bank.distance_km !== undefined ? `<div><b>Distance:</b> ${bank.distance_km} km</div>` : '';
  const dirUrl = `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${bank.lat},${bank.lng}`;

  return `
    <div style="font-family:system-ui,sans-serif;min-width:210px;max-width:260px;font-size:12px;line-height:1.45;color:#18181b;">
      <div style="font-weight:700;font-size:13px;color:#b91c1c;margin-bottom:2px;">${escapeHtml(bank.name)}</div>
      <div style="color:#52525b;margin-bottom:4px;">${escapeHtml(bank.address)}</div>
      ${distLine}
      <div style="margin:4px 0;">
        <b>${escapeHtml(requestedGroup)} Stock (Demo data):</b>
        <span style="font-weight:700;color:${units > 0 ? '#15803d' : '#dc2626'};">${units} unit(s)</span>
      </div>
      <a href="${dirUrl}" target="_blank" rel="noopener noreferrer"
         style="display:inline-block;margin-top:4px;font-weight:600;color:#dc2626;text-decoration:underline;">
        Get Directions →
      </a>
    </div>
  `.trim();
}
