import type { GeneralAggregate } from '../services/supabase';
import type { Fountain } from '../types';

export function filterFountainsByRating(
  fountains: Fountain[],
  ratings: Record<string, GeneralAggregate>,
  minimumRating: number,
): Fountain[] {
  if (minimumRating === 0) return fountains;
  return fountains.filter(fountain => {
    const average = ratings[fountain.id]?.rating_avg;
    return average != null && Number(average) >= minimumRating;
  });
}
