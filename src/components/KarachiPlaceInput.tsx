import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import type { KarachiArea, SelectedPlace } from '../types';

const KARACHI_BOUNDS = {
  south: 24.65,
  north: 25.35,
  west: 66.55,
  east: 67.55,
};

function isInsideKarachi(lat: number, lng: number): boolean {
  return (
    lat >= KARACHI_BOUNDS.south &&
    lat <= KARACHI_BOUNDS.north &&
    lng >= KARACHI_BOUNDS.west &&
    lng <= KARACHI_BOUNDS.east
  );
}

interface GmpPlace {
  displayName?: string;
  formattedAddress?: string;
  location?: {
    lat: () => number;
    lng: () => number;
  };
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface GmpPlacePrediction {
  placeId?: string;
  text?: { text?: string };
  mainText?: { text?: string };
  secondaryText?: { text?: string };
  toPlace: () => GmpPlace;
}

interface GmpAutocompleteSuggestion {
  placePrediction?: GmpPlacePrediction;
}

interface GmpPlacesLibrary {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: Record<string, unknown>) => Promise<{
      suggestions?: GmpAutocompleteSuggestion[];
    }>;
  };
}

interface KarachiPlaceInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: SelectedPlace;
  presets: KarachiArea[];
  mapsEnabled: boolean;
  accent?: 'navy' | 'amber';
  allowGps?: boolean;
  onSelect: (place: SelectedPlace) => void;
}

interface ShellProps {
  id: string;
  label: string;
  placeholder: string;
  inputValue: string;
  isOpen: boolean;
  isLoading: boolean;
  errorMsg: string | null;
  gpsLoading: boolean;
  gpsError: string | null;
  accent: 'navy' | 'amber';
  allowGps: boolean;
  googleSuggestions: GmpAutocompleteSuggestion[];
  matchingPresets: KarachiArea[];
  source: SelectedPlace['source'];
  onFocus: () => void;
  onBlur: () => void;
  onChangeText: (val: string) => void;
  onClear: () => void;
  onRetry: () => void;
  onUseGps: () => void;
  onPickSuggestion: (s: GmpAutocompleteSuggestion) => void;
  onPickPreset: (area: KarachiArea) => void;
}

function PlaceInputShell({
  id,
  label,
  placeholder,
  inputValue,
  isOpen,
  isLoading,
  errorMsg,
  gpsLoading,
  gpsError,
  accent,
  allowGps,
  googleSuggestions,
  matchingPresets,
  source,
  onFocus,
  onBlur,
  onChangeText,
  onClear,
  onRetry,
  onUseGps,
  onPickSuggestion,
  onPickPreset,
}: ShellProps) {
  const showDropdown =
    isOpen && (isLoading || Boolean(errorMsg) || googleSuggestions.length > 0 || matchingPresets.length > 0);

  return (
    <div className="relative">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-slate-600">
          {label}
          {source === 'google' && (
            <span className="ml-1.5 text-[11px] font-normal text-teal-700">· Google Maps</span>
          )}
          {source === 'gps' && (
            <span className="ml-1.5 text-[11px] font-normal text-teal-700">· GPS</span>
          )}
        </label>
        {allowGps && (
          <button
            type="button"
            onClick={onUseGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F1F3D] hover:text-amber-700 disabled:opacity-50"
          >
            {gpsLoading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <LocateFixed className="h-3 w-3 text-teal-700" />
            )}
            Use GPS
          </button>
        )}
      </div>

      <div className="relative">
        <MapPin
          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
            accent === 'amber' ? 'text-amber-600' : 'text-slate-400'
          }`}
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          autoComplete="off"
          value={inputValue}
          onFocus={onFocus}
          onBlur={onBlur}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={placeholder}
          className="h-11 w-full rounded-md border border-slate-300 bg-white pl-9 pr-9 text-sm font-medium text-[#0F1F3D] placeholder:font-normal placeholder:text-slate-400 focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
        />
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          ) : inputValue ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClear}
              aria-label={`Clear ${label}`}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Search className="h-3.5 w-3.5 text-slate-300" />
          )}
        </div>
      </div>

      {gpsError && (
        <p className="mt-1 text-[11px] text-amber-700">{gpsError}</p>
      )}

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          {errorMsg && (
            <div className="flex items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <span>{errorMsg}</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onRetry}
                className="shrink-0 font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {googleSuggestions.length > 0 && (
            <div>
              <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-500">
                Google Maps results
              </p>
              {googleSuggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                const main = pred.mainText?.text || pred.text?.text || 'Selected place';
                const secondary = pred.secondaryText?.text || '';
                const key = pred.placeId || pred.text?.text || main;
                return (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected="false"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onPickSuggestion(s)}
                    className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3 py-2.5 text-left text-xs transition-colors last:border-b-0 hover:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#0F1F3D]">{main}</p>
                      {secondary && (
                        <p className="truncate text-[11px] text-slate-500">{secondary}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {matchingPresets.length > 0 && (
            <div>
              <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-500">
                Major Karachi stops
              </p>
              {matchingPresets.slice(0, googleSuggestions.length > 0 ? 4 : 8).map((area) => (
                <button
                  key={area.id}
                  type="button"
                  role="option"
                  aria-selected="false"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onPickPreset(area)}
                  className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#0F1F3D]">{area.name}</span>
                    <span className="ml-1.5 text-[11px] text-slate-500">{area.zone}</span>
                  </div>
                  <span className="font-urdu shrink-0 text-[11px] text-slate-400">
                    {area.urdu}
                  </span>
                </button>
              ))}
            </div>
          )}

          {isLoading && googleSuggestions.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Searching Karachi on Google Maps...
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function useGpsLocate(onSelect: (place: SelectedPlace) => void) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const triggerGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Location is not supported in this browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const { latitude, longitude } = pos.coords;
        if (!isInsideKarachi(latitude, longitude)) {
          setGpsError('Your GPS location is outside Karachi. Please search a Karachi place.');
          return;
        }
        onSelect({
          name: 'My Current Location',
          address: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
          lat: latitude,
          lng: longitude,
          source: 'gps',
        });
      },
      () => {
        setGpsLoading(false);
        setGpsError('Location permission denied. Type any Karachi area or landmark.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [onSelect]);

  return { gpsLoading, gpsError, triggerGps };
}

function KarachiPlaceInputWithGoogle({
  id,
  label,
  placeholder,
  value,
  presets,
  accent = 'navy',
  allowGps = false,
  onSelect,
}: Omit<KarachiPlaceInputProps, 'mapsEnabled'>) {
  const placesLib = useMapsLibrary('places') as unknown as GmpPlacesLibrary | null;

  const [inputValue, setInputValue] = useState(value.name);
  const [isOpen, setIsOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [suggestions, setSuggestions] = useState<GmpAutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setInputValue(value.name);
    setIsDirty(false);
  }, [value.name, value.lat, value.lng]);

  const trimmed = inputValue.trim();

  useEffect(() => {
    if (!placesLib || !isOpen || !isDirty) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setErrorMsg(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed.toLowerCase()}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }

      setIsLoading(true);
      setErrorMsg(null);

      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['pk'],
        language: 'en',
        region: 'pk',
        locationRestriction: KARACHI_BOUNDS,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          // Latch failed key so we never auto-retry on error
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          setErrorMsg('Google Places unavailable. Showing Karachi transit hubs.');
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, isOpen, isDirty, trimmed, retryCount]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setErrorMsg(null);
    setIsLoading(false);
  }, []);

  const handlePickSuggestion = useCallback(
    async (s: GmpAutocompleteSuggestion) => {
      const pred = s.placePrediction;
      if (!pred) return;
      setIsLoading(true);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (!loc) {
          setErrorMsg('Could not get coordinates for this place.');
          setIsLoading(false);
          return;
        }
        const lat = loc.lat();
        const lng = loc.lng();
        if (!isInsideKarachi(lat, lng)) {
          setErrorMsg('Please select a location within Karachi.');
          setIsLoading(false);
          return;
        }
        const displayName =
          place.displayName || pred.mainText?.text || pred.text?.text || trimmed;
        onSelect({
          name: displayName,
          address: place.formattedAddress || pred.secondaryText?.text,
          lat,
          lng,
          placeId: pred.placeId,
          source: 'google',
        });
        setInputValue(displayName);
        setIsDirty(false);
        setIsOpen(false);
        resetSession();
      } catch {
        // Never auto-retry failed fetchFields calls
        setIsLoading(false);
        setErrorMsg('Could not load place details. Please pick another suggestion.');
      }
    },
    [onSelect, resetSession, trimmed]
  );

  const handlePickPreset = useCallback(
    (area: KarachiArea) => {
      onSelect({
        name: area.name,
        address: `${area.zone}, Karachi`,
        lat: area.lat,
        lng: area.lng,
        source: 'preset',
      });
      setInputValue(area.name);
      setIsDirty(false);
      setIsOpen(false);
      resetSession();
    },
    [onSelect, resetSession]
  );

  const matchingPresets = useMemo(() => {
    const q = isDirty ? trimmed.toLowerCase() : '';
    if (!q) return presets;
    return presets.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.zone.toLowerCase().includes(q) ||
        a.urdu.includes(trimmed)
    );
  }, [presets, isDirty, trimmed]);

  const { gpsLoading, gpsError, triggerGps } = useGpsLocate((place) => {
    setInputValue(place.name);
    setIsDirty(false);
    setIsOpen(false);
    resetSession();
    onSelect(place);
  });

  return (
    <PlaceInputShell
      id={id}
      label={label}
      placeholder={placeholder}
      inputValue={inputValue}
      isOpen={isOpen}
      isLoading={isLoading}
      errorMsg={errorMsg}
      gpsLoading={gpsLoading}
      gpsError={gpsError}
      accent={accent}
      allowGps={allowGps}
      googleSuggestions={isDirty ? suggestions : []}
      matchingPresets={matchingPresets}
      source={value.source}
      onFocus={() => setIsOpen(true)}
      onBlur={() => {
        window.setTimeout(() => setIsOpen(false), 180);
      }}
      onChangeText={(val) => {
        setInputValue(val);
        setIsDirty(true);
        setIsOpen(true);
        setErrorMsg(null);
      }}
      onClear={() => {
        setInputValue('');
        setIsDirty(true);
        setIsOpen(true);
        resetSession();
      }}
      onRetry={() => {
        lastFetchedKeyRef.current = null;
        setErrorMsg(null);
        setRetryCount((c) => c + 1);
      }}
      onUseGps={triggerGps}
      onPickSuggestion={(s) => {
        void handlePickSuggestion(s);
      }}
      onPickPreset={handlePickPreset}
    />
  );
}

function KarachiPlaceInputPresetOnly({
  id,
  label,
  placeholder,
  value,
  presets,
  accent = 'navy',
  allowGps = false,
  onSelect,
}: Omit<KarachiPlaceInputProps, 'mapsEnabled'>) {
  const [inputValue, setInputValue] = useState(value.name);
  const [isOpen, setIsOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    setInputValue(value.name);
    setIsDirty(false);
  }, [value.name, value.lat, value.lng]);

  const trimmed = inputValue.trim();
  const matchingPresets = useMemo(() => {
    const q = isDirty ? trimmed.toLowerCase() : '';
    if (!q) return presets;
    return presets.filter(
      (a) => a.name.toLowerCase().includes(q) || a.zone.toLowerCase().includes(q)
    );
  }, [presets, isDirty, trimmed]);

  const { gpsLoading, gpsError, triggerGps } = useGpsLocate((place) => {
    setInputValue(place.name);
    setIsDirty(false);
    setIsOpen(false);
    onSelect(place);
  });

  return (
    <PlaceInputShell
      id={id}
      label={label}
      placeholder={placeholder}
      inputValue={inputValue}
      isOpen={isOpen}
      isLoading={false}
      errorMsg={null}
      gpsLoading={gpsLoading}
      gpsError={gpsError}
      accent={accent}
      allowGps={allowGps}
      googleSuggestions={[]}
      matchingPresets={matchingPresets}
      source={value.source}
      onFocus={() => setIsOpen(true)}
      onBlur={() => {
        window.setTimeout(() => setIsOpen(false), 180);
      }}
      onChangeText={(val) => {
        setInputValue(val);
        setIsDirty(true);
        setIsOpen(true);
      }}
      onClear={() => {
        setInputValue('');
        setIsDirty(true);
        setIsOpen(true);
      }}
      onRetry={() => {}}
      onUseGps={triggerGps}
      onPickSuggestion={() => {}}
      onPickPreset={(area) => {
        onSelect({
          name: area.name,
          address: `${area.zone}, Karachi`,
          lat: area.lat,
          lng: area.lng,
          source: 'preset',
        });
        setInputValue(area.name);
        setIsDirty(false);
        setIsOpen(false);
      }}
    />
  );
}

export default function KarachiPlaceInput(props: KarachiPlaceInputProps) {
  if (props.mapsEnabled) {
    return <KarachiPlaceInputWithGoogle {...props} />;
  }
  return <KarachiPlaceInputPresetOnly {...props} />;
}
