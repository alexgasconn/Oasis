import assert from 'node:assert/strict';
import test from 'node:test';
import { getDistanceFromLatLonInKm } from '../utils/distance';
import { BARCELONA_BOUNDS, DEFAULT_LOCATION } from '../utils/location';

test('Barcelona fountains are available synchronously without a data request', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('No network available'); };
  try {
    const { localCatalunyaFountains } = await import('./localFountains');
    const [west, south, east, north] = BARCELONA_BOUNDS;
    const barcelona = localCatalunyaFountains.filter(fountain =>
      fountain.lat >= south && fountain.lat <= north && fountain.lng >= west && fountain.lng <= east
    );
    assert.ok(barcelona.length >= 2000, `Expected at least 2,000 Barcelona-area fountains, got ${barcelona.length}`);
    const nearby = barcelona.filter(fountain =>
      getDistanceFromLatLonInKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, fountain.lat, fountain.lng) <= 2
    );
    assert.ok(nearby.length > 100, 'The initial Barcelona search must have fountains before a GPS fix');
    assert.equal(new Set(localCatalunyaFountains.map(fountain => fountain.id)).size, localCatalunyaFountains.length);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('bundled fountains have valid coordinates and domain values', async () => {
  const { localCatalunyaFountains } = await import('./localFountains');
  for (const fountain of localCatalunyaFountains) {
    assert.ok(Number.isFinite(fountain.lat) && Math.abs(fountain.lat) <= 90, fountain.id);
    assert.ok(Number.isFinite(fountain.lng) && Math.abs(fountain.lng) <= 180, fountain.id);
    assert.ok(['urban', 'natural', 'park', 'sport'].includes(fountain.type), fountain.id);
    assert.ok(['yes', 'no', 'unknown'].includes(fountain.potable), fountain.id);
    assert.ok(['working', 'closed', 'dry', 'maintenance'].includes(fountain.status), fountain.id);
  }
});
