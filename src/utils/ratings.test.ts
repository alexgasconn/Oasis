import assert from 'node:assert/strict';
import test from 'node:test';
import type { Fountain } from '../types';
import { filterFountainsByRating } from './ratings';

const fountains: Fountain[] = ['at', 'below', 'criteria-only', 'unrated'].map(id => ({
  id, lat: 41, lng: 2, type: 'urban', potable: 'yes', status: 'working',
}));
const ratings = {
  at: { fountain_id: 'at', rating_avg: 4, general_count: 1 },
  below: { fountain_id: 'below', rating_avg: 3.99, general_count: 2 },
  'criteria-only': { fountain_id: 'criteria-only', rating_avg: null, general_count: 0 },
};

test('minimum rating is inclusive and excludes unrated fountains', () => {
  assert.deepEqual(filterFountainsByRating(fountains, ratings, 4).map(f => f.id), ['at']);
  assert.deepEqual(filterFountainsByRating(fountains, ratings, 5), []);
});

test('the default shows all fountains including those without an overall rating', () => {
  assert.deepEqual(filterFountainsByRating(fountains, ratings, 0), fountains);
});
