export type MapPoint = { latitude: number; longitude: number };

export function isMapPoint(point: MapPoint | null | undefined): point is MapPoint {
  return !!point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180
    && !(point.latitude === 0 && point.longitude === 0);
}

// Only the destination's numeric coordinates cross this boundary. Never add search/user context.
export function navigationLinks(point: MapPoint) {
  if (!isMapPoint(point)) throw new Error('INVALID_COORDINATES');
  const coordinates = `${point.latitude},${point.longitude}`;
  const google = new URL('https://www.google.com/maps/dir/');
  google.search = new URLSearchParams({ api: '1', destination: coordinates, travelmode: 'driving' }).toString();
  const apple = new URL('https://maps.apple.com/directions');
  apple.search = new URLSearchParams({ destination: coordinates, mode: 'driving' }).toString();
  const waze = new URL('https://www.waze.com/ul');
  waze.search = new URLSearchParams({ ll: coordinates, navigate: 'yes' }).toString();
  const browser = new URL('https://www.openstreetmap.org/');
  browser.search = new URLSearchParams({ mlat: String(point.latitude), mlon: String(point.longitude) }).toString();
  browser.hash = `map=17/${point.latitude}/${point.longitude}`;
  return { google: google.toString(), apple: apple.toString(), waze: waze.toString(), browser: browser.toString() };
}

export function isAppleDevice(userAgent: string, platform = ''): boolean {
  return /iPhone|iPad|iPod|Macintosh/i.test(userAgent) || /Mac|iPhone|iPad|iPod/i.test(platform);
}

export function normalizeLocationDigits(value: string): string {
  return value.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)).replace(/[٫,]/g, '.');
}
export function parseMapPoint(latitude: string, longitude: string): MapPoint | null {
  const lat = normalizeLocationDigits(latitude.trim()), lon = normalizeLocationDigits(longitude.trim());
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (!decimal.test(lat) || !decimal.test(lon)) return null;
  const point = { latitude: Number(lat), longitude: Number(lon) };
  return isMapPoint(point) ? point : null;
}
