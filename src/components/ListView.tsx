import { Fountain } from '../types';
import { getDistanceFromLatLonInKm } from '../utils/distance';
import { Navigation, Droplets, MapPin, Clock, Star, ChevronRight, X } from 'lucide-react';
import { formatDistance, UnitSystem } from '../translations';
import { PotabilityBadge } from './PotabilityBadge';
import type { Aggregate } from '../services/supabase';

interface Props {
  fountains: Fountain[];
  targetLocation: { lat: number; lng: number } | null;
  isCustomLocation: boolean;
  t: any;
  unitSystem: UnitSystem;
  radiusKm: number;
  onSelectFountain: (fountain: Fountain) => void;
  onClose: () => void;
  offlinePad: boolean;
  ratings: Record<string, Aggregate>;
  ratingsStatus: 'loading' | 'ready' | 'error';
  ratingFilterActive: boolean;
}

const WALKING_KMH = 4;

function walkingTime(distKm: number): string {
  const min = Math.round((distKm / WALKING_KMH) * 60);
  if (min < 2) return '< 2 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

function DistanceBadge({ distKm, unitSystem, t }: { distKm: number; unitSystem: UnitSystem; t: any }) {
  let bg = 'bg-slate-100 text-slate-600';
  if (distKm <= 0.15) bg = 'bg-blue-100 text-blue-700';
  else if (distKm <= 0.5) bg = 'bg-emerald-100 text-emerald-700';
  else if (distKm <= 1.5) bg = 'bg-amber-50 text-amber-700';
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${bg}`}>
      {formatDistance(distKm, unitSystem, t)}
    </span>
  );
}

/**
 * ListView Component
 *
 * Scrollable list of nearby fountains sorted by distance.
 * Uses momentum scrolling (-webkit-overflow-scrolling) and hides the scrollbar
 * for a native Android app feel.
 */
export function ListView({ fountains, targetLocation, isCustomLocation, t, unitSystem, radiusKm, onSelectFountain, onClose, offlinePad, ratings, ratingsStatus, ratingFilterActive }: Props) {
  const sortedFountains = targetLocation ? [...fountains]
    .map(f => ({ ...f, distance: getDistanceFromLatLonInKm(targetLocation.lat, targetLocation.lng, f.lat, f.lng) }))
    .sort((a, b) => a.distance - b.distance) : [];

  const context = isCustomLocation ? t.listContextPoint : t.listContextYou;

  const openNav = (lat: number, lng: number) => {
    const isAndroid = /Android/i.test(navigator.userAgent);
    const url = isAndroid
      ? `geo:${lat},${lng}?q=${lat},${lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    window.open(url, '_blank');
  };

  return (
    <section
      aria-labelledby="fountain-list-title"
      className="h-full flex flex-col bg-[#f3f7fa]"
      style={{
        paddingTop: `calc(${offlinePad ? '9rem' : '6rem'} + env(safe-area-inset-top))`,
        paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-lg mx-auto flex shrink-0 items-center justify-between gap-3 px-4 pb-4">
        <div className="min-w-0">
          <div className="oasis-eyebrow flex items-center gap-1"><MapPin className="w-3 h-3" /> OASIS</div>
          <h2 id="fountain-list-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            {t.listTitle.replace('{context}', context)}
          </h2>
          <span className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500">
            {t.fountainsCount.replace('{n}', String(sortedFountains.length))}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label={t.backToMap} title={t.backToMap} className="oasis-icon-button shrink-0">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar" style={{ WebkitOverflowScrolling: 'touch' }}>
        {!targetLocation ? (
          <div className="h-full flex items-center justify-center p-8">
            <p className="text-gray-500 font-medium text-lg">{t.locating}</p>
          </div>
        ) : sortedFountains.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <Droplets className="w-16 h-16 text-gray-300 mb-4" />
            <h3 className="text-xl font-bold text-gray-700 mb-2">{ratingFilterActive ? t.noFountainsRatingTitle : t.noFountainsListTitle}</h3>
            <p className="text-gray-500">
              {ratingFilterActive
                ? t.noFountainsRating
                : t.noFountainsListDesc.replace('{radius}', formatDistance(radiusKm, unitSystem, t)).replace('{context}', context)}
            </p>
          </div>
        ) : (
          <div className="max-w-lg mx-auto px-4 space-y-3">
            {sortedFountains.map((f) => (
              <div
                key={f.id}
                className="bg-white rounded-[24px] shadow-[0_6px_22px_rgba(27,65,88,0.06)] border border-slate-100 overflow-hidden"
              >
                <div className="p-3.5 flex items-center gap-2">
                  <button type="button" onClick={() => onSelectFountain(f)} className="flex flex-1 min-w-0 items-start gap-3 rounded-xl text-left active:opacity-70">
                    {/* Type icon */}
                    <div className={`p-3 rounded-2xl shrink-0 ${f.type === 'natural' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}>
                      <Droplets className="w-5 h-5" />
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <span className="block font-bold text-slate-900 text-base leading-tight">
                        {f.type === 'natural' ? t.naturalSpring : t.fountain}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <DistanceBadge distKm={f.distance} unitSystem={unitSystem} t={t} />
                        <span className="text-gray-400 flex items-center gap-1 text-xs">
                          <Clock className="w-3.5 h-3.5" />
                          {walkingTime(f.distance)}
                        </span>
                      </div>
                      <div className="mt-2">
                        <PotabilityBadge fountain={f} t={t} />
                      </div>
                      <div className="mt-3 text-xs text-gray-600">
                        {ratingsStatus === 'ready' && ratings[f.id]?.rating_count > 0 ? (
                          <>
                            <p className="mb-2 font-semibold">{t.ratingsCount.replace('{n}', String(ratings[f.id].rating_count))}</p>
                            <dl className="grid grid-cols-2 gap-2">
                              {[
                                { label: t.ratingGeneral, avg: ratings[f.id].rating_avg, count: ratings[f.id].general_count },
                                { label: t.ratingTemperature, avg: ratings[f.id].temperature_avg, count: ratings[f.id].temperature_count },
                                { label: t.ratingTaste, avg: ratings[f.id].taste_avg, count: ratings[f.id].taste_count },
                                { label: t.ratingFlow, avg: ratings[f.id].flow_avg, count: ratings[f.id].flow_count },
                              ].map(({ label, avg, count }) => (
                                <div key={label} className="rounded-lg bg-slate-50 p-2">
                                  <dt className="font-medium">{label}</dt>
                                  <dd className="mt-1 flex flex-wrap items-center gap-1">
                                    {avg != null && count > 0 ? (
                                      <>
                                        <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" aria-hidden="true" />
                                        <strong>{Number(avg).toFixed(2)} / 5</strong>
                                        <span aria-label={t.ratingsCount.replace('{n}', String(count))}>({count})</span>
                                      </>
                                    ) : t.ratingNoVotes}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </>
                        ) : (
                          <span>{ratingsStatus === 'loading' ? t.ratingLoading : ratingsStatus === 'error' ? t.ratingUnavailableShort : t.noRatingsYet}</span>
                        )}
                      </div>
                      <span className="mt-2 inline-flex items-center gap-0.5 text-xs font-bold text-blue-600">
                        {t.viewDetails}<ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>

                  {/* Navigate button â€“ large touch target */}
                  <button
                    onClick={() => { navigator.vibrate?.(10); openNav(f.lat, f.lng); }}
                    className="w-12 h-12 flex items-center justify-center bg-blue-600 text-white rounded-2xl active:scale-90 transition-all shadow-md shadow-blue-600/20 shrink-0"
                    aria-label={t.navigate}
                  >
                    <Navigation className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
