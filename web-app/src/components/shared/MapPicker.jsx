import { useEffect, useRef, useState, useCallback } from 'react';

/** Fallback only if GPS is denied / unavailable (Lahore area — zoomed out hint). */
const FALLBACK_CENTER = { lat: 31.5204, lng: 74.3587 };

function sameLatLng(a, b) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < 1e-8 && Math.abs(a.lng - b.lng) < 1e-8;
}

export default function MapPicker({ isOpen, onClose, onConfirm, initial }) {
  const mapRef = useRef(null);
  const mapObj = useRef(null);
  const markerRef = useRef(null);
  const posRef = useRef(initial || null);
  const [pos, setPos] = useState(() => initial || null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [searchErr, setSearchErr] = useState('');
  const [searchOk, setSearchOk] = useState('');
  const [mapReady, setMapReady] = useState(false);

  const setPosBoth = useCallback((p) => {
    posRef.current = p;
    setPos(p);
  }, []);

  const moveTo = useCallback((p) => {
    setPosBoth(p);
    if (mapObj.current) mapObj.current.setCenter(p);
    if (markerRef.current) markerRef.current.setPosition(p);
  }, [setPosBoth]);

  // Keep ref in sync when parent passes initial (e.g. reopen to edit)
  useEffect(() => {
    if (initial?.lat != null && initial?.lng != null) {
      if (!sameLatLng(posRef.current, initial)) {
        setPosBoth(initial);
        if (mapReady && mapObj.current && markerRef.current) {
          mapObj.current.setCenter(initial);
          markerRef.current.setPosition(initial);
        }
      }
    }
  }, [initial?.lat, initial?.lng, mapReady, setPosBoth]);

  // ── Open: resolve real position (saved pin OR GPS), then build map once ─────
  useEffect(() => {
    if (!isOpen) {
      setMapReady(false);
      setSearchErr('');
      setSearchOk('');
      setSearchVal('');
      if (markerRef.current) {
        markerRef.current.setMap(null);
        markerRef.current = null;
      }
      if (mapObj.current) {
        mapObj.current = null;
      }
      if (mapRef.current) mapRef.current.innerHTML = '';
      return;
    }

    let cancelled = false;
    let mapTimer;

    const attachListeners = () => {
      if (!markerRef.current || !mapObj.current) return;
      markerRef.current.addListener('dragend', (e) => {
        const p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
        setPosBoth(p);
      });
      mapObj.current.addListener('click', (e) => {
        const p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
        markerRef.current.setPosition(p);
        setPosBoth(p);
      });
    };

    const buildMap = (center) => {
      if (cancelled || !mapRef.current || !window.google) return;
      if (mapObj.current) {
        if (markerRef.current) {
          markerRef.current.setMap(null);
          markerRef.current = null;
        }
        mapRef.current.innerHTML = '';
        mapObj.current = null;
      }

      mapObj.current = new window.google.maps.Map(mapRef.current, {
        center,
        zoom: 16,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
      });

      markerRef.current = new window.google.maps.Marker({
        position: center,
        map: mapObj.current,
        draggable: true,
        animation: window.google.maps.Animation.DROP,
      });

      attachListeners();
      setMapReady(true);
    };

    const start = () => {
      setMapReady(false);
      setSearchErr('');
      setSearchOk('');

      const hasInitial =
        initial &&
        typeof initial.lat === 'number' &&
        typeof initial.lng === 'number' &&
        !Number.isNaN(initial.lat) &&
        !Number.isNaN(initial.lng);

      if (hasInitial) {
        setPosBoth(initial);
        setSearchOk('Adjust the marker if needed, then confirm.');
        mapTimer = setTimeout(() => buildMap(initial), 120);
        return;
      }

      if (!navigator.geolocation) {
        setSearchErr('This browser cannot access GPS. Search or click the map to set your pharmacy.');
        setPosBoth(FALLBACK_CENTER);
        mapTimer = setTimeout(() => buildMap(FALLBACK_CENTER), 120);
        return;
      }

      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (cancelled) return;
          const p = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setPosBoth(p);
          setLocating(false);
          // setSearchOk('Using your current location. Drag the marker to fine-tune, then confirm.');
          mapTimer = setTimeout(() => buildMap(p), 120);
        },
        () => {
          if (cancelled) return;
          setLocating(false);
          setSearchErr(
            'Could not read GPS (permission denied or unavailable). Use “My Location”, search, or tap the map.'
          );
          setPosBoth(FALLBACK_CENTER);
          mapTimer = setTimeout(() => buildMap(FALLBACK_CENTER), 120);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    };

    start();

    return () => {
      cancelled = true;
      clearTimeout(mapTimer);
      setMapReady(false);
      if (markerRef.current) {
        markerRef.current.setMap(null);
        markerRef.current = null;
      }
      mapObj.current = null;
      if (mapRef.current) mapRef.current.innerHTML = '';
    };
  }, [isOpen, initial?.lat, initial?.lng, setPosBoth]);

  const handleSearch = () => {
    if (!searchVal.trim() || !window.google) return;
    setSearchErr('');
    setSearchOk('');
    setSearching(true);

    const q = searchVal.trim();
    const geocoder = new window.google.maps.Geocoder();
    const PS = window.google.maps.places?.PlacesServiceStatus;

    const applyGeocodeResult = (results) => {
      const r = results[0];
      const loc = r.geometry.location;
      const p = { lat: loc.lat(), lng: loc.lng() };
      moveTo(p);
      if (mapObj.current) mapObj.current.setZoom(16);
      setSearchOk(`Found: ${r.formatted_address || q}`);
      setSearching(false);
    };

    /** Geocoder is strict on short queries; try several biases common for Pakistan. */
    const geocodeRequests = [
      { address: q, componentRestrictions: { country: 'pk' }, region: 'pk' },
      { address: `${q}, Pakistan`, region: 'pk' },
      { address: `${q}, Punjab, Pakistan`, region: 'pk' },
      { address: `${q}, Sindh, Pakistan`, region: 'pk' },
      { address: `${q}, Karachi, Pakistan`, region: 'pk' },
      { address: `${q}, Lahore, Pakistan`, region: 'pk' },
      { address: `${q}, Islamabad, Pakistan`, region: 'pk' },
      { address: `${q}, Pakistan` },
      { address: q },
    ];

    let geoIdx = 0;
    const runNextGeocode = () => {
      if (geoIdx >= geocodeRequests.length) {
        runPlacesTextSearch();
        return;
      }
      const req = geocodeRequests[geoIdx++];
      geocoder.geocode(req, (results, status) => {
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          applyGeocodeResult(results);
        } else if (
          status === 'REQUEST_DENIED' ||
          status === 'INVALID_REQUEST'
        ) {
          setSearchErr(
            'Search was denied (check Geocoding API & Places API are enabled for your Google Maps key).'
          );
          setSearching(false);
        } else {
          runNextGeocode();
        }
      });
    };

    /** Places text search usually resolves landmarks better than Geocoder alone. */
    const runPlacesTextSearch = () => {
      if (!mapObj.current || !window.google.maps.places) {
        setSearchErr(
          'No match for that text. Try adding a city (e.g. “DHA Phase 6 Karachi”), use “My location”, or tap the map.'
        );
        setSearching(false);
        return;
      }
      const service = new window.google.maps.places.PlacesService(mapObj.current);
      const placeQueries = [`${q} Pakistan`, `${q}, Pakistan`, q];
      let pq = 0;

      const tryPlaceQuery = () => {
        if (pq >= placeQueries.length) {
          setSearchErr(
            'No match for that text. Try a fuller address (e.g. “DHA Phase 6 Defence Karachi”), GPS, or tap the map.'
          );
          setSearching(false);
          return;
        }
        const query = placeQueries[pq++];
        service.textSearch({ query }, (results, status) => {
          const ok = PS ? status === PS.OK : status === 'OK';
          if (ok && results?.[0]?.geometry?.location) {
            const loc = results[0].geometry.location;
            const p = { lat: loc.lat(), lng: loc.lng() };
            moveTo(p);
            if (mapObj.current) mapObj.current.setZoom(16);
            const name = results[0].formatted_address || results[0].name || query;
            setSearchOk(`Found: ${name}`);
            setSearching(false);
          } else {
            tryPlaceQuery();
          }
        });
      };

      tryPlaceQuery();
    };

    runNextGeocode();
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setSearchErr('Your browser does not support location access.');
      return;
    }
    setLocating(true);
    setSearchErr('');
    setSearchOk('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const p = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        moveTo(p);
        if (mapObj.current) mapObj.current.setZoom(17);
        setSearchOk('Your current location set successfully!');
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          setSearchErr('Location blocked. Allow location in the browser (lock icon → Site settings → Location).');
        } else {
          setSearchErr('Could not get location. Try again or click on the map.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  if (!isOpen) return null;

  const displayPos = pos;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(4px)',
        padding: 16,
      }}
      onClick={onClose}>
      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
          width: '100%',
          maxWidth: 700,
          overflow: 'hidden',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #f1f5f9',
            flexShrink: 0,
          }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', margin: 0 }}>Select Pharmacy Location</h3>
            {/* <p style={{ fontSize: 12, color: '#94a3b8', margin: '3px 0 0' }}>
              We detect your current location automatically when possible. Search, use GPS again, or drag the marker.
            </p> */}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              cursor: 'pointer',
              fontSize: 20,
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
            }}>
            ×
          </button>
        </div>

        <div style={{ padding: '12px 16px 4px', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {/* <input
              type="text"
              value={searchVal}
              onChange={(e) => {
                setSearchVal(e.target.value);
                setSearchErr('');
                setSearchOk('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder='Type area e.g. "Gulberg Lahore", "DHA Karachi"...'
              style={{
                flex: 1,
                minWidth: 160,
                padding: '10px 14px',
                borderRadius: 10,
                border: '2px solid #10b981',
                outline: 'none',
                fontSize: 14,
                color: '#0f172a',
                background: '#f8fafc',
              }}
              autoFocus
            /> */}
            {/* <button
              type="button"
              onClick={handleSearch}
              disabled={searching || !searchVal.trim()}
              style={{
                padding: '10px 18px',
                borderRadius: 10,
                background: searching ? '#94a3b8' : 'linear-gradient(135deg,#10b981,#059669)',
                color: '#fff',
                border: 'none',
                cursor: searching ? 'not-allowed' : 'pointer',
                fontWeight: 700,
                fontSize: 14,
                minWidth: 90,
                transition: 'all 0.2s',
                boxShadow: searching ? 'none' : '0 3px 10px rgba(16,185,129,0.35)',
              }}>
              {searching ? '⏳' : '🔍 Search'}
            </button> */}
            <button
              type="button"
              onClick={getCurrentLocation}
              disabled={locating}
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: locating ? '#94a3b8' : 'linear-gradient(135deg,#3b82f6,#2563eb)',
                color: '#fff',
                border: 'none',
                cursor: locating ? 'not-allowed' : 'pointer',
                fontWeight: 700,
                fontSize: 13,
                whiteSpace: 'nowrap',
                transition: 'all 0.2s',
                boxShadow: locating ? 'none' : '0 3px 10px rgba(59,130,246,0.35)',
              }}>
              {locating ? '⏳ Getting…' : '📍 My location (GPS)'}
            </button>
          </div>
        </div>

        {searchErr && (
          <div
            style={{
              margin: '6px 16px 0',
              padding: '9px 14px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 9,
              fontSize: 13,
              color: '#dc2626',
              flexShrink: 0,
            }}>
            ⚠️ {searchErr}
          </div>
        )}
        {searchOk && !searchErr && (
          <div
            style={{
              margin: '6px 16px 0',
              padding: '9px 14px',
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 9,
              fontSize: 13,
              color: '#16a34a',
              flexShrink: 0,
            }}>
             {searchOk}
          </div>
        )}

        {locating && !mapReady && (
          <div style={{ padding: '14px 16px', textAlign: 'center', fontSize: 14, color: '#475569', flexShrink: 0 }}>
            Getting your location… If the browser asks for permission, choose <strong>Allow</strong>.
          </div>
        )}

        <div ref={mapRef} style={{ width: '100%', flex: 1, minHeight: 300 }} />

        <div
          style={{
            textAlign: 'center',
            padding: '8px',
            background: '#f8fafc',
            borderTop: '1px solid #f1f5f9',
            flexShrink: 0,
          }}>
          <span style={{ fontSize: 13, color: '#64748b' }}>
            📍{' '}
            <strong style={{ color: '#0f172a' }}>
              {displayPos
                ? `${displayPos.lat.toFixed(6)}, ${displayPos.lng.toFixed(6)}`
                : 'Waiting for GPS…'}
            </strong>
            {displayPos ? ' — drag the marker or tap the map to fine-tune' : ''}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 12,
            padding: '12px 20px 18px',
            flexShrink: 0,
            position: 'sticky',
            bottom: 0,
            background: '#fff',
            borderTop: '1px solid #f1f5f9',
            zIndex: 10,
          }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              padding: '12px',
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              background: '#fff',
              color: '#475569',
              fontWeight: 600,
              fontSize: 14,
              cursor: 'pointer',
            }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pos) return;
              onConfirm(pos);
              onClose();
            }}
            disabled={!pos}
            style={{
              flex: 2,
              padding: '12px',
              borderRadius: 12,
              background: !pos ? '#94a3b8' : 'linear-gradient(135deg,#10b981,#059669)',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              fontSize: 15,
              cursor: !pos ? 'not-allowed' : 'pointer',
              boxShadow: !pos ? 'none' : '0 4px 14px rgba(16,185,129,0.4)',
            }}>
             Confirm location
          </button>
        </div>
      </div>
    </div>
  );
}
