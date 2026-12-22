import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, MapPin, Search, Sparkles, X } from 'lucide-react';

interface VaultMapModalProps {
  open: boolean;
  onClose: () => void;
}

interface VaultPin {
  id: string;
  name: string;
  subtitle: string;
  position: { lat: number; lng: number };
  address?: string;
  uri?: string;
}

const STUDIO_VAULT_HUBS: VaultPin[] = [
  {
    id: 'beverly-vault',
    name: 'VannÐiamond XJ — Beverly Hills Gallery Hub',
    subtitle: 'Flagship RWA+ Private Viewing District',
    position: { lat: 34.0696, lng: -118.4004 },
    address: 'Rodeo Drive District, Beverly Hills, CA',
  },
  {
    id: 'nyc-diamond',
    name: 'Manhattan 47th St Diamond Exchange',
    subtitle: 'GIA Grading & Gemological Provenance Corridor',
    position: { lat: 40.7573, lng: -73.9806 },
    address: 'W 47th St, New York, NY',
  },
  {
    id: 'miami-design',
    name: 'Miami Design & Digital Art District',
    subtitle: 'XR Sculpture & Collector Showcase Hub',
    position: { lat: 25.8136, lng: -80.1924 },
    address: 'NE 40th St, Miami, FL',
  },
  {
    id: 'zurich-custody',
    name: 'Zurich Bahnhofstrasse Custody Vaults',
    subtitle: 'European RWA+ Insured Custodial Corridor',
    position: { lat: 47.3717, lng: 8.5386 },
    address: 'Bahnhofstrasse, Zurich, Switzerland',
  },
];

interface MapCanvasInnerProps {
  pins: VaultPin[];
  selectedPin: VaultPin | null;
  onSelectPin: (pin: VaultPin | null) => void;
  searchQuery: string;
  searchTrigger: number;
  onSearchResults: (results: VaultPin[], error: string | null) => void;
}

function MapCanvasInner({
  pins,
  selectedPin,
  onSelectPin,
  searchQuery,
  searchTrigger,
  onSearchResults,
}: MapCanvasInnerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const callbackRef = useRef(onSearchResults);
  callbackRef.current = onSearchResults;
  const lastSearchKeyRef = useRef('');

  useEffect(() => {
    if (selectedPin && map) {
      map.panTo(selectedPin.position);
      map.setZoom(13);
    }
  }, [map, selectedPin]);

  useEffect(() => {
    if (!placesLib || !searchTrigger) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const key = `${searchTrigger}:${trimmed}`;
    if (lastSearchKeyRef.current === key) return;
    lastSearchKeyRef.current = key;

    let cancelled = false;
    const runSearch = async () => {
      try {
        const PlaceClass = (placesLib as unknown as {
          Place?: {
            searchByText: (req: Record<string, unknown>) => Promise<{
              places?: Array<{
                id?: string;
                displayName?: string;
                formattedAddress?: string;
                location?: { lat: () => number; lng: () => number };
                googleMapsURI?: string;
              }>;
            }>;
          };
        }).Place;

        if (!PlaceClass || typeof PlaceClass.searchByText !== 'function') {
          throw new Error('Places API (New) library unavailable.');
        }

        const { places = [] } = await PlaceClass.searchByText({
          textQuery: trimmed,
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
          maxResultCount: 8,
        });

        if (cancelled) return;

        const mapped: VaultPin[] = places
          .filter((p) => p.location)
          .map((p, i) => ({
            id: p.id || `place_${i}`,
            name: p.displayName || 'Gallery / Venue',
            subtitle: 'Places API (New) Match',
            address: p.formattedAddress,
            uri: p.googleMapsURI,
            position: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
          }));

        if (mapped.length > 0 && map) {
          map.panTo(mapped[0].position);
          map.setZoom(12);
        }
        callbackRef.current(mapped, null);
      } catch (err) {
        if (cancelled) return;
        callbackRef.current(
          [],
          err instanceof Error ? err.message : 'Unable to search places right now.'
        );
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [placesLib, searchQuery, searchTrigger, map]);

  return (
    <GoogleMap
      defaultCenter={STUDIO_VAULT_HUBS[0].position}
      defaultZoom={4}
      mapId="DEMO_MAP_ID"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      gestureHandling="greedy"
      className="w-full h-full"
    >
      {pins.map((pin) => (
        <AdvancedMarker
          key={pin.id}
          position={pin.position}
          title={pin.name}
          onClick={() => onSelectPin(pin)}
        >
          <Pin background="#22d3ee" borderColor="#083344" glyphColor="#083344" />
        </AdvancedMarker>
      ))}

      {selectedPin && (
        <InfoWindow
          position={selectedPin.position}
          onCloseClick={() => onSelectPin(null)}
        >
          <div className="max-w-[240px] p-1 text-slate-900">
            <div className="text-xs font-bold">{selectedPin.name}</div>
            <div className="text-[11px] text-slate-600 mt-0.5">{selectedPin.subtitle}</div>
            {selectedPin.address && (
              <div className="text-[11px] text-slate-500 mt-1">{selectedPin.address}</div>
            )}
            {selectedPin.uri && (
              <a
                href={selectedPin.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-semibold text-cyan-700 hover:underline"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export function VaultMapModal({ open, onClose }: VaultMapModalProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [pins, setPins] = useState<VaultPin[]>(STUDIO_VAULT_HUBS);
  const [selectedPin, setSelectedPin] = useState<VaultPin | null>(STUDIO_VAULT_HUBS[0]);
  const [searchInput, setSearchInput] = useState('contemporary art galleries Beverly Hills');
  const [searchTrigger, setSearchTrigger] = useState(0);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Gemini Maps Grounding state
  const [aiQuery, setAiQuery] = useState(
    'Recommend top luxury jewelry galleries and XR art exhibitions near Beverly Hills or Los Angeles'
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiPlaces, setAiPlaces] = useState<Array<{ title: string; uri: string }>>([]);
  const [aiError, setAiError] = useState<string | null>(null);

  if (!open) return null;

  const handlePlacesSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSearchTrigger((n) => n + 1);
  };

  const handleMapsGrounding = async () => {
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiQuery.trim(),
          model: 'gemini-helium',
          grounding: 'maps',
          latLng: selectedPin
            ? { latitude: selectedPin.position.lat, longitude: selectedPin.position.lng }
            : { latitude: 34.0696, longitude: -118.4004 },
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        places?: Array<{ title: string; uri: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Maps grounding failed.');
      setAiReply(data.text ?? null);
      setAiPlaces(data.places ?? []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to run Maps Grounding.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Global Vault & Gallery Explorer Map"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Global Vault & Gallery Map Explorer
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Explore RWA+ custodial hubs, search real-world art galleries with Places API (New), and run Gemini Google Maps Grounding
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vault map"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Search Bar + Preset Hubs */}
          <div className="flex flex-col md:flex-row gap-3">
            <form onSubmit={handlePlacesSearch} className="flex-1 flex gap-2">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search galleries, diamond exchanges, XR venues..."
                className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search Places</span>
              </button>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {STUDIO_VAULT_HUBS.map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => {
                    setPins(STUDIO_VAULT_HUBS);
                    setSelectedPin(hub);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors ${
                    selectedPin?.id === hub.id
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{hub.name.split('—')[0].split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {searchError && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/40 px-3 py-2 text-xs text-amber-200">
              {searchError}
            </div>
          )}

          {/* Map Viewport (Explicit height required) */}
          <div className="w-full h-[380px] sm:h-[420px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
            {apiKey ? (
              <APIProvider apiKey={apiKey} libraries={['places']}>
                <MapCanvasInner
                  pins={pins}
                  selectedPin={selectedPin}
                  onSelectPin={setSelectedPin}
                  searchQuery={searchInput}
                  searchTrigger={searchTrigger}
                  onSearchResults={(results, err) => {
                    if (err) {
                      setSearchError(err);
                      return;
                    }
                    if (results.length > 0) {
                      setPins(results);
                      setSelectedPin(results[0]);
                    } else {
                      setSearchError('No matching venues found for that query.');
                    }
                  }}
                />
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6">
                <Compass className="w-8 h-8 text-slate-600 mb-2" />
                <p className="text-xs font-medium text-slate-300">
                  Google Maps API key not detected in browser environment.
                </p>
              </div>
            )}
          </div>

          {/* Gemini Maps Grounding Concierge */}
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-semibold text-white">
                  Gemini Google Maps Grounding Discovery (`gemini-helium`)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">Live place links & venue context</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                placeholder="Ask Gemini about nearby galleries, museums, or jewelry districts..."
              />
              <button
                type="button"
                onClick={handleMapsGrounding}
                disabled={aiLoading}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60 whitespace-nowrap"
              >
                {aiLoading ? 'Grounding…' : 'Ask Maps AI'}
              </button>
            </div>

            {aiError && <p className="text-xs text-amber-300">{aiError}</p>}

            {aiReply && (
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-2.5">
                <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {aiReply}
                </p>
                {aiPlaces.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                    {aiPlaces.map((pl, idx) => (
                      <a
                        key={`${pl.uri}-${idx}`}
                        href={pl.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{pl.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
