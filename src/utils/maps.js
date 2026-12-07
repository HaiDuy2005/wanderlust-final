const VIETNAM = [107.5, 15.9];
const JOURNAL_PADDING = { top: 100, right: 48, bottom: 100, left: 48 };

export function hasMapCoordinate({ latitude, longitude }) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export function getMapBounds(points) {
  if (points.length === 0) return [];
  const { latitude, longitude } = points[0];
  const bounds = [longitude, latitude, longitude, latitude];
  for (const point of points) {
    bounds[0] = Math.min(bounds[0], point.longitude);
    bounds[1] = Math.min(bounds[1], point.latitude);
    bounds[2] = Math.max(bounds[2], point.longitude);
    bounds[3] = Math.max(bounds[3], point.latitude);
  }
  return bounds;
}

export function getMapView(west, south, east, north, interactive) {
  if (west === undefined) return { center: VIETNAM, zoom: 5 };
  if (west === east && south === north) {
    return { center: [west, south], zoom: interactive ? 12 : 13 };
  }
  return { bounds: [west, south, east, north], padding: JOURNAL_PADDING };
}
