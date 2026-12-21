import { useCallback, useEffect, useMemo, useState } from 'react';
import { getGeneralAggregates, type GeneralAggregate } from '../services/supabase';
import type { Fountain } from '../types';

type RatingsState = {
  key: string;
  status: 'loading' | 'ready' | 'error';
  ratings: Record<string, GeneralAggregate>;
};

export function useFountainRatings(fountains: Fountain[], isOnline: boolean) {
  const key = useMemo(() => JSON.stringify(fountains.map(f => f.id).sort()), [fountains]);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<RatingsState>({ key: '', status: 'loading', ratings: {} });
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    let active = true;
    const ids: string[] = JSON.parse(key);
    if (ids.length === 0) {
      setState({ key, status: 'ready', ratings: {} });
      return () => { active = false; };
    }
    if (!isOnline) {
      setState({ key, status: 'error', ratings: {} });
      return () => { active = false; };
    }
    setState({ key, status: 'loading', ratings: {} });
    getGeneralAggregates(ids).then(aggregates => {
      if (!active) return;
      const ratings: Record<string, GeneralAggregate> = {};
      for (const aggregate of aggregates) ratings[aggregate.fountain_id] = aggregate;
      setState({ key, status: 'ready', ratings });
    }).catch(error => {
      console.error('Failed to load fountain ratings', error);
      if (active) setState({ key, status: 'error', ratings: {} });
    });
    return () => { active = false; };
  }, [key, isOnline, revision]);

  return {
    ratings: state.key === key ? state.ratings : {},
    status: state.key === key ? state.status : 'loading' as const,
    refresh,
  };
}
