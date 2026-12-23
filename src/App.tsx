import { useState, useEffect, useCallback, useMemo } from 'react';
import { MapView } from './components/Map';
import { OfflineMapView } from './components/OfflineMap';
import { FountainDetails } from './components/FountainDetails';
import { ListView } from './components/ListView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CompassWidget } from './components/CompassWidget';
import { Droplets, AlertTriangle, CheckCircle, Loader2, LocateFixed, Settings, X, WifiOff, Map as MapIcon, List as ListIcon } from 'lucide-react';
import { Fountain } from './types';
import { getDistanceFromLatLonInKm } from './utils/distance';
import { DEFAULT_LOCATION } from './utils/location';
import { filterFountainsByRating } from './utils/ratings';
import { translations, Language, UnitSystem, formatDistance } from './translations';

// Custom Hooks
import { useGeolocation } from './hooks/useGeolocation';
import { useFountains } from './hooks/useFountains';
import { useFountainRatings } from './hooks/useFountainRatings';
import { useDeviceOrientation } from './hooks/useDeviceOrientation';
import { useWakeLock } from './hooks/useWakeLock';
import { useHaptics } from './hooks/useHaptics';
import { useNetworkStatus, useOfflinePackageStatus } from './hooks/useNetworkStatus';
import { useServiceWorkerUpdate } from './hooks/useServiceWorkerUpdate';

/**
 * HydrationIndicator Component
 * Displays a dynamic status bar at the top of the screen indicating the proximity
 * and availability of water fountains based on the user's or selected location.
 */
function HydrationIndicator({
  targetLocation,
  isCustom,
  nearestFountain,
  minDistance,
  isLoading,
  t,
  unitSystem,
  radiusKm,
  isDismissed,
  onDismiss,
  offlinePad,
  ratingFilterActive
}: {
  targetLocation: { lat: number; lng: number } | null,
  isCustom: boolean,
  nearestFountain: Fountain | null,
  minDistance: number | null,
  isLoading: boolean,
  t: any,
  unitSystem: UnitSystem,
  radiusKm: number,
  isDismissed: boolean,
  onDismiss: () => void,
  offlinePad?: boolean,
  ratingFilterActive: boolean
}) {
  if (isDismissed) return null;

  // When the offline banner is shown, shift down so it doesn't overlap
  const topClass = offlinePad
    ? 'top-[calc(3rem+env(safe-area-inset-top))]'
    : 'top-[calc(1rem+env(safe-area-inset-top))]';

  // State 1: Waiting for initial location
  if (!targetLocation) {
    return (
      <div className={`absolute ${topClass} left-4 right-4 z-[1000] oasis-status justify-center`}>
        <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
        {t.locating}
      </div>
    );
  }

  // State 2: Location found, fetching fountains data
  if (isLoading && !nearestFountain) {
    return (
      <div className={`absolute ${topClass} left-4 right-4 z-[1000] oasis-status justify-center`}>
        <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
        {t.searching}
      </div>
    );
  }

  // State 3: No fountains found within the selected radius
  if (!nearestFountain || minDistance === null) {
    return (
      <div className={`absolute ${topClass} left-4 right-4 z-[1000] oasis-status`}>
        <div className="oasis-status-icon bg-rose-50 text-rose-600"><AlertTriangle className="w-5 h-5" /></div>
        <div className="min-w-0 flex-1">
          <div className="oasis-eyebrow">OASIS</div>
          <div className="text-sm font-bold text-slate-800">{ratingFilterActive ? t.noFountainsRating : t.noFountains.replace('{radius}', formatDistance(radiusKm, unitSystem, t))}</div>
        </div>
        <button onClick={onDismiss} aria-label={t.close} className="oasis-icon-button !w-10 !h-10 !shadow-none !bg-slate-100">
          <X className="w-5 h-5" />
        </button>
      </div>
    );
  }

  let statusConfig = { color: 'bg-blue-50 text-blue-600', text: '', icon: <Droplets className="w-5 h-5" /> };
  const formattedDist = formatDistance(minDistance, unitSystem, t);

  if (minDistance <= 0.15) {
    statusConfig = { color: 'bg-blue-50 text-blue-600', text: isCustom ? t.oasisPoint : t.oasisYou, icon: <Droplets className="w-5 h-5" /> };
  } else if (minDistance <= 0.5) {
    statusConfig = { color: 'bg-emerald-50 text-emerald-600', text: (isCustom ? t.safePoint : t.safeYou).replace('{dist}', formattedDist), icon: <CheckCircle className="w-5 h-5" /> };
  } else {
    statusConfig = { color: 'bg-amber-50 text-amber-600', text: (isCustom ? t.cautionPoint : t.cautionYou).replace('{dist}', formattedDist), icon: <AlertTriangle className="w-5 h-5" /> };
  }

  return (
    <div className={`absolute ${topClass} left-4 right-4 z-[1000] oasis-status`}>
      <div className={`oasis-status-icon ${statusConfig.color}`}>{statusConfig.icon}</div>
      <div className="min-w-0 flex-1">
        <div className="oasis-eyebrow">OASIS</div>
        <div className="text-sm font-bold text-slate-800 leading-snug">{statusConfig.text}</div>
      </div>
      <button onClick={onDismiss} aria-label={t.close} className="oasis-icon-button !w-10 !h-10 !shadow-none !bg-slate-100">
        <X className="w-5 h-5" />
      </button>
    </div>
  );
}

/**
 * Main Application Content
 * Manages state for location, fountains, settings, and view modes.
 */
function AppContent() {
  // Settings State (Persisted)
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem('language') as Language) || 'en');
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(() => (localStorage.getItem('unitSystem') as UnitSystem) || 'metric');
  const [radiusKm, setRadiusKm] = useState<number>(() => Number(localStorage.getItem('radiusKm')) || 2);
  const [mapType, setMapType] = useState<'standard' | 'satellite' | 'terrain' | 'light' | 'dark'>(() => (localStorage.getItem('mapType') as any) || 'standard');
  const [minimumRating, setMinimumRating] = useState<number>(() => {
    const saved = Number(localStorage.getItem('minimumRating'));
    return [1, 2, 3, 4, 5].includes(saved) ? saved : 0;
  });
  const [isWakeLockActive, setIsWakeLockActive] = useState(true);

  // UI State
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedFountain, setSelectedFountain] = useState<Fountain | null>(null);
  const [isCompassActive, setIsCompassActive] = useState(false);
  const [isIndicatorDismissed, setIsIndicatorDismissed] = useState(false);
  const [customLocation, setCustomLocation] = useState<{ lat: number; lng: number } | null>(null);

  // Custom Hooks for Logic
  const [isFollowModeActive, setIsFollowModeActive] = useState(true);
  const { userLocation, mapCenterCommand, setMapCenterCommand } = useGeolocation(isFollowModeActive);
  const targetLocation = customLocation || userLocation || DEFAULT_LOCATION;
  const { fountains: nearbyFountains, isLoading, error: fountainsError, retry: retryFountains } = useFountains(targetLocation, radiusKm);
  const deviceHeading = useDeviceOrientation(isCompassActive);
  useWakeLock(isWakeLockActive);
  const { trigger: haptic } = useHaptics();
  const isOnline = useNetworkStatus();
  const { ratings, status: loadedRatingsStatus, refresh: refreshRatings } = useFountainRatings(nearbyFountains, isOnline);
  const ratingsStatus = !isOnline && nearbyFountains.length > 0 ? 'error' : loadedRatingsStatus;
  const ratingFilterActive = minimumRating > 0 && ratingsStatus === 'ready';
  const fountains = useMemo(() => {
    if (!ratingFilterActive) return nearbyFountains;
    return filterFountainsByRating(nearbyFountains, ratings, minimumRating);
  }, [nearbyFountains, ratings, minimumRating, ratingFilterActive]);
  const offlinePackageStatus = useOfflinePackageStatus();
  const updateAvailable = useServiceWorkerUpdate();
  const effectiveMapType = !isOnline && (mapType === 'satellite' || mapType === 'terrain') ? 'standard' : mapType;

  const t = translations[language];

  const handleFountainSelect = useCallback((fountain: Fountain) => {
    haptic('selection');
    setSelectedFountain(fountain);
  }, [haptic]);

  // Calculate nearest fountain for the indicator and compass
  const { minDistance, nearestFountain } = useMemo(() => {
    if (!targetLocation || fountains.length === 0) return { minDistance: null, nearestFountain: null };
    let min = Infinity;
    let nearest = null;
    for (const f of fountains) {
      const d = getDistanceFromLatLonInKm(targetLocation.lat, targetLocation.lng, f.lat, f.lng);
      if (d < min) { min = d; nearest = f; }
    }
    return { minDistance: min, nearestFountain: nearest };
  }, [targetLocation, fountains]);

  // Auto-reset indicator when location changes; re-show after 5 minutes if dismissed
  useEffect(() => { setIsIndicatorDismissed(false); }, [customLocation]);
  useEffect(() => {
    if (!isIndicatorDismissed) return;
    const timer = setTimeout(() => setIsIndicatorDismissed(false), 5 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [isIndicatorDismissed]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSettingsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isSettingsOpen]);

  // Persist settings
  useEffect(() => {
    localStorage.setItem('language', language);
    localStorage.setItem('unitSystem', unitSystem);
    localStorage.setItem('radiusKm', radiusKm.toString());
    localStorage.setItem('mapType', mapType);
    localStorage.setItem('minimumRating', minimumRating.toString());
  }, [language, unitSystem, radiusKm, mapType, minimumRating]);

  const handleMapClick = useCallback((latlng: { lat: number; lng: number }) => {
    haptic('light');
    setCustomLocation(latlng);
    setIsFollowModeActive(false);
    setMapCenterCommand({ ...latlng, ts: Date.now() });
  }, [haptic, setMapCenterCommand]);

  const handleLocateMe = useCallback(() => {
    haptic('medium');
    setCustomLocation(null);
    setIsFollowModeActive(true);
    if (userLocation) setMapCenterCommand({ ...userLocation, ts: Date.now() });
  }, [haptic, userLocation, setMapCenterCommand]);

  // Radius options with display labels
  const radiusOptions: { value: number; label: string }[] = [
    { value: 0.1, label: '100m' }, { value: 0.5, label: '500m' },
    { value: 1, label: '1km' }, { value: 2, label: '2km' },
    { value: 5, label: '5km' }, { value: 10, label: '10km' },
    { value: 20, label: '20km' },
  ];

  const mapTypeOptions: { value: 'standard' | 'satellite' | 'terrain' | 'light' | 'dark'; label: string }[] = [
    { value: 'standard', label: t.mapStandard },
    { value: 'satellite', label: t.mapSatellite },
    { value: 'terrain', label: t.mapTerrain },
    { value: 'light', label: t.mapLight },
    { value: 'dark', label: t.mapDark },
  ];

  return (
    <div className="h-[100dvh] w-full relative overflow-hidden bg-gray-50">

      {/* ── Offline Banner ─────────────────────────────────────────────── */}
      {!isOnline && (
        <div className="absolute top-0 left-0 right-0 z-[3000] bg-gray-900/95 text-white text-sm font-medium flex items-center justify-center gap-2 py-2 px-4"
          style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}>
          <WifiOff className="w-4 h-4 shrink-0" />
          {t.offline}
        </div>
      )}

      {/* ── Fountains Error Banner ───────────────────────────────────── */}
      {fountainsError && (
        <div className="absolute top-0 left-0 right-0 z-[3001] bg-red-600 text-white text-sm font-medium flex items-center justify-between gap-2 py-2 px-4"
          style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>{fountainsError}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { haptic('selection'); retryFountains(); }}
              className="bg-white text-red-600 px-3 py-1.5 rounded-xl font-semibold"
            >
              {t.retry}
            </button>
            <button onClick={() => { /* dismiss */ }} className="p-1 text-white/80">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── Hydration Safety Indicator ──────────────────────────────────── */}
      <HydrationIndicator
        targetLocation={targetLocation}
        isCustom={!!customLocation || !userLocation}
        nearestFountain={nearestFountain}
        minDistance={minDistance}
        isLoading={isLoading}
        t={t}
        unitSystem={unitSystem}
        radiusKm={radiusKm}
        isDismissed={isIndicatorDismissed}
        onDismiss={() => { haptic('light'); setIsIndicatorDismissed(true); }}
        offlinePad={!isOnline}
        ratingFilterActive={ratingFilterActive && nearbyFountains.length > 0}
      />

      <div className="oasis-notices absolute bottom-[calc(11rem+env(safe-area-inset-bottom))] left-4 right-[4.75rem] sm:right-4 z-[998] flex flex-col gap-2 pointer-events-none">
        {minimumRating > 0 && ratingsStatus !== 'ready' && (
          <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 shadow-md flex items-center justify-between gap-2 pointer-events-auto">
            <span>{ratingsStatus === 'loading' ? t.ratingFilterLoading : t.ratingFilterUnavailable}</span>
            {ratingsStatus === 'error' && isOnline && (
              <button type="button" onClick={refreshRatings} className="min-h-11 px-2 font-semibold underline">{t.retry}</button>
            )}
          </div>
        )}
        {updateAvailable && (
          <div role="status" className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900 shadow-md flex items-center justify-between gap-2 pointer-events-auto">
            <span>{t.updateAvailable}</span>
            <button type="button" onClick={() => window.location.reload()} className="min-h-11 px-2 font-semibold underline shrink-0">{t.updateNow}</button>
          </div>
        )}
      </div>

      {/* ── Clear Custom Pin ────────────────────────────────────────────── */}
      {customLocation && (
        <div className={`absolute left-1/2 -translate-x-1/2 z-[1000] transition-all duration-300 ${isIndicatorDismissed ? 'top-[calc(1rem+env(safe-area-inset-top))]' : 'top-[calc(5.5rem+env(safe-area-inset-top))]'}`}>
          <button
            onClick={() => {
              haptic('light');
              setCustomLocation(null);
              setIsFollowModeActive(true);
              if (userLocation) setMapCenterCommand({ ...userLocation, ts: Date.now() });
            }}
            className="bg-white/90 backdrop-blur-md px-4 py-2.5 rounded-full shadow-md text-gray-700 font-medium border border-gray-200 flex items-center gap-2 active:scale-95 transition-all"
          >
            <X className="w-4 h-4" />
            {t.clearPin}
          </button>
        </div>
      )}

      {/* ── Main Content ────────────────────────────────────────────────── */}
      <div className="h-full w-full">
        {viewMode === 'map' ? (
          isOnline ? (
            <MapView
              userLocation={userLocation}
              customLocation={customLocation}
              fountains={fountains}
              onFountainSelect={handleFountainSelect}
              onMapClick={handleMapClick}
              mapType={effectiveMapType}
              mapCenterCommand={mapCenterCommand}
              nearestFountain={isCompassActive ? nearestFountain : null}
              isFollowMode={isFollowModeActive}
              heading={deviceHeading}
              isOnline={isOnline}
            />
          ) : (
            <OfflineMapView
              userLocation={userLocation}
              customLocation={customLocation}
              fountains={fountains}
              onFountainSelect={handleFountainSelect}
              onMapClick={handleMapClick}
              mapCenterCommand={mapCenterCommand}
              mapType={effectiveMapType}
              nearestFountain={isCompassActive ? nearestFountain : null}
            />
          )
        ) : (
          <ListView
            fountains={fountains}
            onClose={() => { haptic('selection'); setViewMode('map'); }}
            offlinePad={!isOnline}
            onSelectFountain={handleFountainSelect}
            targetLocation={targetLocation}
            isCustomLocation={!!customLocation || !userLocation}
            t={t}
            unitSystem={unitSystem}
            radiusKm={radiusKm}
            ratings={ratings}
            ratingsStatus={ratingsStatus}
            ratingFilterActive={ratingFilterActive && nearbyFountains.length > 0}
          />
        )}
      </div>

      {/* ── Floating Controls Bottom-Right ──────────────────────────────── */}
      <div className="absolute bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-[1000] flex flex-col gap-3">
        {viewMode === 'map' && (
          <button
            onClick={handleLocateMe}
            className={`oasis-icon-button ${isFollowModeActive ? '!bg-blue-600 !text-white' : '!text-blue-600'}`}
            aria-label={t.backToLocation}
          >
            <LocateFixed className="w-6 h-6" />
          </button>
        )}
        <button
          onClick={() => { haptic('selection'); setIsSettingsOpen(true); }}
          className="oasis-icon-button"
          aria-label={t.settings}
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      {/* ── Compass Widget Bottom-Left ──────────────────────────────────── */}
      {viewMode === 'map' && (
        <div className="absolute bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 z-[1000]">
          <CompassWidget
            userLocation={userLocation}
            nearestFountain={nearestFountain}
            isActive={isCompassActive}
            onActivate={() => { haptic('medium'); setIsCompassActive(prev => !prev); }}
            heading={deviceHeading}
          />
        </div>
      )}

      {/* ── View Toggle Bar ─────────────────────────────────────────────── */}
      <div className="absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-4 right-4 mx-auto max-w-xs z-[1000] oasis-tabbar">
        <button
          onClick={() => { haptic('selection'); setViewMode('map'); }}
          aria-pressed={viewMode === 'map'}
          className={`oasis-tab ${viewMode === 'map' ? 'oasis-tab-active' : ''}`}
        >
          <MapIcon className="w-5 h-5" aria-hidden="true" />
          {t.map}
        </button>
        <button
          onClick={() => { haptic('selection'); setViewMode('list'); }}
          aria-pressed={viewMode === 'list'}
          className={`oasis-tab ${viewMode === 'list' ? 'oasis-tab-active' : ''}`}
        >
          <ListIcon className="w-5 h-5" aria-hidden="true" />
          {t.list}
          {fountains.length > 0 && (
            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${viewMode === 'list' ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-700'}`}>
              {fountains.length}
            </span>
          )}
        </button>
      </div>

      {/* ── Fountain Details Bottom Sheet ───────────────────────────────── */}
      <FountainDetails
        fountain={selectedFountain}
        onClose={() => { haptic('light'); setSelectedFountain(null); }}
        userLocation={targetLocation}
        t={t}
        unitSystem={unitSystem}
        onRatingSaved={refreshRatings}
      />

      {/* ── Settings Bottom Sheet ───────────────────────────────────────── */}
      {isSettingsOpen && (
        <div className="absolute inset-0 z-[2000]">
          {/* Scrim */}
          <div
            className="absolute inset-0 bg-black/50 animate-fade-in"
            onClick={() => setIsSettingsOpen(false)}
          />
          {/* Sheet – slides up from bottom, max 90dvh for long devices */}
          <div role="dialog" aria-modal="true" aria-labelledby="settings-title" className="absolute bottom-0 left-0 right-0 mx-auto max-w-lg bg-white rounded-t-[30px] shadow-2xl max-h-[90dvh] flex flex-col animate-slide-up">
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-0 shrink-0">
              <div className="w-10 h-1.5 bg-slate-200 rounded-full" />
            </div>
            {/* Header */}
            <div className="px-6 pt-3 pb-4 flex items-center justify-between border-b border-gray-100 shrink-0">
              <div>
                <h2 id="settings-title" className="text-2xl font-bold tracking-tight text-slate-900">{t.settings}</h2>
                <p className="mt-1 text-sm text-slate-500">{t.settingsSubtitle}</p>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                aria-label={t.close}
                className="oasis-icon-button !w-11 !h-11 !shadow-none !bg-slate-100"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Scrollable settings content */}
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">

              {/* Language – segmented chips */}
              <div>
                <label className="block text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t.language}</label>
                <div className="flex gap-2">
                  {(['es', 'ca', 'en'] as Language[]).map(lang => (
                    <button
                      key={lang}
                      onClick={() => { haptic('selection'); setLanguage(lang); }}
                      aria-pressed={language === lang}
                      className={`flex-1 min-h-11 rounded-xl font-semibold text-sm transition-all active:scale-95 ${language === lang ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {lang === 'es' ? 'ES' : lang === 'ca' ? 'CA' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Units – segmented toggle */}
              <div>
                <label className="block text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t.units}</label>
                <div className="flex bg-gray-100 rounded-xl p-1">
                  {(['metric', 'imperial'] as UnitSystem[]).map(u => (
                    <button
                      key={u}
                      onClick={() => { haptic('selection'); setUnitSystem(u); }}
                      aria-pressed={unitSystem === u}
                      className={`flex-1 min-h-11 rounded-lg font-semibold text-sm transition-all active:scale-95 ${unitSystem === u ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
                    >
                      {u === 'metric' ? 'km / m' : 'mi / ft'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-blue-50/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="radius-slider" className="text-sm font-bold text-slate-700">{t.radius}</label>
                  <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-blue-700">{formatDistance(radiusKm, unitSystem, t)}</span>
                </div>
                <input
                  id="radius-slider"
                  className="oasis-range"
                  type="range"
                  min={0}
                  max={radiusOptions.length - 1}
                  step={1}
                  value={Math.max(0, radiusOptions.findIndex(option => option.value === radiusKm))}
                  aria-valuetext={formatDistance(radiusKm, unitSystem, t)}
                  onChange={event => {
                    haptic('selection');
                    setRadiusKm(radiusOptions[Number(event.target.value)].value);
                  }}
                />
                <div className="flex justify-between text-xs font-medium text-slate-500">
                  <span>{formatDistance(radiusOptions[0].value, unitSystem, t)}</span>
                  <span>{formatDistance(radiusOptions[radiusOptions.length - 1].value, unitSystem, t)}</span>
                </div>
              </div>

              {/* Minimum overall rating */}
              <div>
                <label className="block text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t.ratingFilter}</label>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2, 3, 4, 5].map(value => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => { haptic('selection'); setMinimumRating(value); }}
                      aria-pressed={minimumRating === value}
                      className={`min-h-11 px-2 rounded-xl font-semibold text-sm transition-all active:scale-95 ${minimumRating === value ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {value === 0 ? t.ratingAll : t.ratingMinimum.replace('{n}', String(value))}
                    </button>
                  ))}
                </div>
              </div>

              {/* Map type – scrollable chips */}
              <div>
                <label className="block text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t.mapType}</label>
                <p role="status" className="text-sm text-gray-500 mb-3">
                  {offlinePackageStatus === 'ready' ? t.offlineReady : offlinePackageStatus === 'preparing' ? t.offlinePreparing : t.offlineUnavailable}
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {mapTypeOptions.map(({ value, label }) => (
                    <button
                      key={value}
                      onClick={() => { haptic('selection'); setMapType(value); }}
                      disabled={!isOnline && (value === 'satellite' || value === 'terrain')}
                      aria-pressed={effectiveMapType === value}
                      className={`shrink-0 min-h-11 px-4 rounded-xl font-semibold text-sm transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${effectiveMapType === value ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Keep screen on – large toggle */}
              <div className="flex items-center justify-between py-1">
                <span className="text-base font-medium text-gray-800">{t.keepScreenOn}</span>
                <button
                  onClick={() => { haptic('medium'); setIsWakeLockActive(prev => !prev); }}
                  role="switch"
                  aria-label={t.keepScreenOn}
                  aria-checked={isWakeLockActive}
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors focus:outline-none ${isWakeLockActive ? 'bg-blue-600' : 'bg-gray-200'}`}
                >
                  <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${isWakeLockActive ? 'translate-x-8' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
