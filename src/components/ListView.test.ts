import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListView } from './ListView';
import { translations } from '../translations';
import type { Aggregate } from '../services/supabase';

const aggregate: Aggregate = {
  fountain_id: 'test-fountain',
  rating_count: 4,
  rating_avg: null,
  general_count: 0,
  temperature_avg: 3.5,
  temperature_count: 2,
  taste_avg: 4.75,
  taste_count: 4,
  flow_avg: null,
  flow_count: 0,
};

const props: ComponentProps<typeof ListView> = {
  fountains: [{ id: aggregate.fountain_id, lat: 41.3874, lng: 2.1686, type: 'urban', potable: 'yes', status: 'working' }],
  targetLocation: { lat: 41.3874, lng: 2.1686 },
  isCustomLocation: false,
  t: translations.es,
  unitSystem: 'metric',
  radiusKm: 2,
  onSelectFountain: () => {},
  onClose: () => {},
  offlinePad: false,
  ratings: { [aggregate.fountain_id]: aggregate },
  ratingsStatus: 'ready',
  ratingFilterActive: false,
};

function render(overrides: Partial<typeof props> = {}) {
  return renderToStaticMarkup(createElement(ListView, { ...props, ...overrides }));
}

test('list shows independent criterion averages and vote counts even without an overall score', () => {
  const html = render();
  assert.ok(html.includes('4 valoraciones'));
  assert.match(html, /Temperatura<\/dt>[\s\S]*?<strong>3\.50 \/ 5<\/strong><span aria-label="2 valoraciones">\(2\)<\/span>/);
  assert.match(html, /Sabor<\/dt>[\s\S]*?<strong>4\.75 \/ 5<\/strong><span aria-label="4 valoraciones">\(4\)<\/span>/);
  assert.match(html, /Valoración general<\/dt><dd[^>]*>Sin votos<\/dd>/);
  assert.match(html, /Caudal<\/dt><dd[^>]*>Sin votos<\/dd>/);
});

test('list distinguishes loading, unavailable, and unrated fountains without showing stale scores', () => {
  for (const [ratingsStatus, text] of [
    ['loading', translations.es.ratingLoading],
    ['error', translations.es.ratingUnavailableShort],
  ] as const) {
    const html = render({ ratingsStatus });
    assert.ok(html.includes(text));
    assert.ok(!html.includes('4.75 / 5'));
  }
  assert.ok(render({ ratings: {} }).includes(translations.es.noRatingsYet));
});

test('list keeps the return-to-map button in populated, empty, and locating states', () => {
  for (const overrides of [{}, { fountains: [] }, { targetLocation: null }]) {
    const html = render(overrides);
    assert.match(html, /<button type="button" aria-label="Volver al mapa"/);
    assert.ok(html.indexOf('aria-label="Volver al mapa"') < html.indexOf('overflow-y-auto'));
  }
});
