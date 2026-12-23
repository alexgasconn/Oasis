import { useState, useEffect, useRef } from 'react';

export interface Location {
  lat: number;
  lng: number;
}

export function useGeolocation(isFollowModeActive: boolean) {
  const [userLocation, setUserLocation] = useState<Location | null>(null);
  const hasInitialLocation = useRef(false);
  const [mapCenterCommand, setMapCenterCommand] = useState<(Location & { ts: number }) | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      console.error("Geolocation is not supported by this browser.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const newLoc = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(newLoc);
        
        if (!hasInitialLocation.current || isFollowModeActive) {
          setMapCenterCommand({ ...newLoc, ts: Date.now() });
        }
        hasInitialLocation.current = true;
      },
      (error) => {
        console.error("Error getting location:", error);
      },
      { 
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000
      }
    );
    
    return () => navigator.geolocation.clearWatch(watchId);
  }, [isFollowModeActive]);

  return { userLocation, mapCenterCommand, setMapCenterCommand };
}
