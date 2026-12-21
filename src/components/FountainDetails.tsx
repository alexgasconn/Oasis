import { useRef, useState, useEffect, useCallback } from 'react';
import { X, Navigation, Share2, Clock, Star } from 'lucide-react';
import { Fountain } from '../types';
import { getDistanceFromLatLonInKm } from '../utils/distance';
import { formatDistance, UnitSystem } from '../translations';
import { PotabilityBadge } from './PotabilityBadge';
import { getAggregates, isSupabaseConfigured, submitRating, type Aggregate } from '../services/supabase';

interface Props {
  fountain: Fountain | null;
  onClose: () => void;
  userLocation: { lat: number; lng: number } | null;
  t: any; // Translation object
  unitSystem: UnitSystem;
  onRatingSaved: () => void;
}

type ScoreKey = 'rating' | 'temperatureRating' | 'tasteRating' | 'flowRating';
type Scores = Record<ScoreKey, number>;
const emptyScores: Scores = { rating: 0, temperatureRating: 0, tasteRating: 0, flowRating: 0 };

/** Average walking speed used for time estimates. */
const WALKING_KMH = 4;

function getWalkingTime(distKm: number): string {
  const minutes = Math.round((distKm / WALKING_KMH) * 60);
  if (minutes < 2) return '< 2 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

/**
 * FountainDetails Component
 *
 * Touch-draggable bottom sheet showing fountain details.
 * Drag down ≥ 90px (or a quick flick) to dismiss.
 */
export function FountainDetails({ fountain, onClose, userLocation, t, unitSystem, onRatingSaved }: Props) {
  const [dragY, setDragY] = useState(0);
  const startTouchY = useRef(0);
  const isDraggingRef = useRef(false);

  // ── Ratings state ────────────────────────────────────────────────────────────
  const [aggregate, setAggregate] = useState<Aggregate | null>(null);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [scores, setScores] = useState<Scores>(emptyScores);
  const [ratingName, setRatingName] = useState('');
  const [ratingComment, setRatingComment] = useState('');
  const [submitState, setSubmitState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');
  const [aggregateError, setAggregateError] = useState(false);
  const currentFountainId = useRef<string | null>(null);
  currentFountainId.current = fountain?.id ?? null;

  const loadAggregates = useCallback(async (fountainId: string) => {
    try {
      const agg = await getAggregates(fountainId);
      if (currentFountainId.current === fountainId) {
        setAggregate(agg);
        setAggregateError(false);
      }
    } catch (error) {
      console.error('Failed to load fountain ratings', error);
      if (currentFountainId.current === fountainId) setAggregateError(true);
    }
  }, []);

  useEffect(() => {
    if (!fountain) return;
    setAggregate(null);
    setShowRatingModal(false);
    setScores(emptyScores);
    setRatingName('');
    setRatingComment('');
    setAggregateError(false);
    setSubmitState('idle');
    loadAggregates(fountain.id);
  }, [fountain?.id, loadAggregates]);

  useEffect(() => {
    if (!fountain) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (showRatingModal) setShowRatingModal(false);
      else onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [fountain, onClose, showRatingModal]);

  const handleSubmitRating = async () => {
    if (!fountain || !Object.values(scores).some(Boolean)) return;
    setSubmitState('loading');
    setSubmitError('');
    try {
      await submitRating({
        fountainId: fountain.id,
        name: ratingName.trim() || undefined,
        rating: scores.rating || null,
        temperatureRating: scores.temperatureRating || null,
        tasteRating: scores.tasteRating || null,
        flowRating: scores.flowRating || null,
        comment: ratingComment.trim() || undefined,
        lat: fountain.lat,
        lng: fountain.lng,
      });
      onRatingSaved();
      if (currentFountainId.current !== fountain.id) return;
      setSubmitState('success');
      setScores(emptyScores);
      setRatingName('');
      setRatingComment('');
      await loadAggregates(fountain.id);
      setTimeout(() => {
        if (currentFountainId.current === fountain.id) {
          setShowRatingModal(false);
          setSubmitState('idle');
        }
      }, 1500);
    } catch (err) {
      if (currentFountainId.current !== fountain.id) return;
      console.error('Failed to submit fountain rating', err);
      setSubmitState('error');
      setSubmitError(t.ratingError);
    }
  };

  if (!fountain) return null;

  let distanceKm: number | null = null;
  let distanceText = '';
  if (userLocation) {
    distanceKm = getDistanceFromLatLonInKm(userLocation.lat, userLocation.lng, fountain.lat, fountain.lng);
    distanceText = formatDistance(distanceKm, unitSystem, t);
  }

  /**
   * Opens navigation. Uses the `geo:` URI on Android to trigger native Maps apps,
   * falling back to Google Maps web on desktop.
   */
  const handleNavigate = () => {
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    let url: string;
    if (isAndroid) {
      // geo: URI is handled natively by any installed maps app (Google Maps, Waze, OsmAndâ€¦)
      url = `geo:${fountain.lat},${fountain.lng}?q=${fountain.lat},${fountain.lng}`;
    } else if (isIOS) {
      url = `maps://maps.apple.com/?daddr=${fountain.lat},${fountain.lng}`;
    } else {
      url = `https://www.google.com/maps/dir/?api=1&destination=${fountain.lat},${fountain.lng}`;
    }
    window.open(url, '_blank');
  };

  const handleShare = async () => {
    const shareData = {
      title: fountain.type === 'natural' ? t.naturalSpring : t.fountain,
      text: `${fountain.type === 'natural' ? t.naturalSpring : t.fountain} - ${distanceText ? `${distanceText} ` : ''}`,
      url: `https://www.google.com/maps/search/?api=1&query=${fountain.lat},${fountain.lng}`,
    };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch { /* user cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(shareData.url); } catch { /* ignore */ }
    }
  };

  // â”€â”€ Touch drag to dismiss â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    startTouchY.current = e.touches[0].clientY;
    isDraggingRef.current = true;
  };
  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dy = e.touches[0].clientY - startTouchY.current;
    if (dy > 0) setDragY(dy);
  };
  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    const velocity = e.changedTouches[0].clientY - startTouchY.current;
    if (dragY >= 90 || velocity > 300) {
      onClose();
    }
    setDragY(0);
  };

  const sheetStyle: React.CSSProperties = {
    transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
    transition: dragY > 0 ? 'none' : 'transform 0.3s cubic-bezier(0.16,1,0.3,1)',
  };

  return (
    <>
      {/* Scrim */}
      <div
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] z-[999] animate-fade-in"
        onClick={onClose}
      />

      {/* Bottom Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fountain-details-title"
        aria-hidden={showRatingModal || undefined}
        className="absolute bottom-0 left-0 right-0 mx-auto max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-t-[30px] shadow-[0_-12px_40px_rgba(15,35,50,0.18)] z-[1000] animate-slide-up"
        style={sheetStyle}
      >
        {/* Drag handle â€“ touch-draggable area */}
        <div
          className="pt-3 pb-0 flex flex-col items-center cursor-grab active:cursor-grabbing select-none"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mb-4" />
        </div>

        <div className="px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* Header */}
          <div className="flex justify-between items-start mb-5">
            <div className="flex-1 pr-4">
              <div className="oasis-eyebrow mb-1">OASIS</div>
              <h2 id="fountain-details-title" className="text-2xl font-bold tracking-tight text-slate-900 mb-2">
                {fountain.type === 'natural' ? t.naturalSpring : t.fountain}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <PotabilityBadge fountain={fountain} t={t} />
                {distanceText && (
                  <span className="text-gray-500 font-medium text-base">· {distanceText}</span>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="oasis-icon-button !w-11 !h-11 !shadow-none !bg-slate-100"
              aria-label={t.close}
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Walking time estimate */}
          {distanceKm !== null && (
            <div className="flex items-center gap-3 mb-5 px-4 py-3 bg-blue-50/70 rounded-2xl">
              <Clock className="w-5 h-5 text-blue-500 shrink-0" />
              <span className="text-slate-600 font-medium text-sm">{t.walkingTimeLabel} <strong className="text-slate-900">{getWalkingTime(distanceKm)}</strong></span>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={handleNavigate}
              className="flex-1 min-h-14 bg-blue-600 text-white px-3 py-3 rounded-2xl font-bold text-base flex items-center justify-center gap-2 hover:bg-blue-700 active:scale-[0.97] transition-all shadow-lg shadow-blue-600/20"
            >
              <Navigation className="w-6 h-6" />
              {t.navigate}
            </button>
            <button
              onClick={handleShare}
              className="w-14 h-14 flex items-center justify-center bg-slate-100 text-slate-600 rounded-2xl hover:bg-slate-200 active:scale-[0.97] transition-all"
              aria-label={t.shareFountain}
            >
              <Share2 className="w-6 h-6" />
            </button>
          </div>

          {/* ── Rating summary ────────────────────────────────────────────── */}
          <div className="mt-5">
            {aggregateError ? (
              <p className="text-red-600 text-sm mb-3" role="status">{t.ratingUnavailable}</p>
            ) : aggregate && aggregate.rating_count > 0 ? (
              <div className="mb-3 text-sm text-gray-600">
                <p className="mb-2">{t.ratingsCount.replace('{n}', String(aggregate.rating_count))}</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: t.ratingGeneral, avg: aggregate.rating_avg, count: aggregate.general_count },
                    { label: t.ratingTemperature, avg: aggregate.temperature_avg, count: aggregate.temperature_count },
                    { label: t.ratingTaste, avg: aggregate.taste_avg, count: aggregate.taste_count },
                    { label: t.ratingFlow, avg: aggregate.flow_avg, count: aggregate.flow_count },
                  ].map(({ label, avg, count }) => avg !== null && (
                    <div key={label} className="flex items-center gap-1">
                      <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                      <span>{label}: <strong>{Number(avg).toFixed(2)}</strong> ({count})</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-gray-400 text-sm mb-3">{t.noRatingsYet}</p>
            )}
            <button
              onClick={() => { setShowRatingModal(true); setSubmitState('idle'); }}
              disabled={!isSupabaseConfigured}
              className="min-h-11 flex items-center justify-center gap-2 px-4 py-2 bg-amber-50 text-amber-800 border border-amber-100 rounded-xl text-sm font-bold hover:bg-amber-100 active:scale-95 disabled:opacity-50 transition-all"
            >
              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              {t.rateThisFountain}
            </button>
          </div>
        </div>
      </div>

      {/* ── Rating modal ──────────────────────────────────────────────────── */}
      {showRatingModal && (
        <div
          className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] z-[1001] flex items-end justify-center animate-fade-in"
          onClick={(e) => { if (e.target === e.currentTarget) setShowRatingModal(false); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="rate-fountain-title" className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-t-[30px] p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl animate-slide-up">
            {/* Modal header */}
            <div className="flex justify-between items-center mb-5">
              <div>
                <div className="oasis-eyebrow mb-1">OASIS</div>
                <h3 id="rate-fountain-title" className="text-xl font-bold tracking-tight text-slate-900">{t.rateThisFountain}</h3>
              </div>
              <button
                onClick={() => setShowRatingModal(false)}
                className="oasis-icon-button !w-11 !h-11 !shadow-none !bg-slate-100"
                aria-label={t.close}
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <p className="text-sm text-gray-600 mb-4">{t.ratingInstructions}</p>
            {([
              ['rating', t.ratingGeneral],
              ['temperatureRating', t.ratingTemperature],
              ['tasteRating', t.ratingTaste],
              ['flowRating', t.ratingFlow],
            ] as [ScoreKey, string][]).map(([key, label]) => (
              <fieldset key={key} className="mb-3 rounded-2xl bg-slate-50 px-3 py-2">
                <legend className="text-sm font-medium text-gray-600">{label}</legend>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setScores(previous => ({ ...previous, [key]: previous[key] === s ? 0 : s }))}
                      className="w-11 h-11 flex items-center justify-center transition-transform active:scale-90"
                      aria-label={`${label}: ${t.ratingStars.replace('{n}', String(s))}`}
                      aria-pressed={scores[key] === s}
                    >
                      <Star className={`w-8 h-8 ${s <= scores[key] ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}

            {/* Name field */}
            <input
              type="text"
              value={ratingName}
              onChange={(e) => setRatingName(e.target.value)}
              placeholder={t.yourName}
              aria-label={t.yourName}
              maxLength={80}
              className="w-full mb-3 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-400 text-base"
            />

            {/* Comment field */}
            <textarea
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder={t.comment}
              aria-label={t.comment}
              maxLength={500}
              rows={3}
              className="w-full mb-4 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-400 text-base resize-none"
            />
            <p className="text-xs text-gray-500 mb-3">{t.ratingPublic}</p>

            {/* Error message */}
            {submitState === 'error' && (
              <p className="text-red-500 text-sm mb-3">{submitError || t.ratingError}</p>
            )}

            {/* Submit button */}
            <button
              onClick={handleSubmitRating}
              disabled={!Object.values(scores).some(Boolean) || submitState === 'loading' || submitState === 'success'}
              className={`w-full py-4 rounded-2xl font-semibold text-lg transition-all ${submitState === 'success'
                  ? 'bg-green-500 text-white'
                  : !Object.values(scores).some(Boolean) || submitState === 'loading'
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.97] shadow-lg shadow-blue-600/25'
                }`}
            >
              {submitState === 'loading'
                ? '...'
                : submitState === 'success'
                  ? t.ratingSuccess
                  : t.submitRating}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

