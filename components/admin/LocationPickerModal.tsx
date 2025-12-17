
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { IconClose, IconSearch, IconCheck, IconMap } from '../Icons';

// Fix for default Leaflet markers in React/Webpack environments
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface LocationPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialLat?: number;
    initialLng?: number;
    onConfirm: (lat: number, lng: number) => void;
}

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({ 
    isOpen, 
    onClose, 
    initialLat, 
    initialLng, 
    onConfirm 
}) => {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<L.Map | null>(null);
    const markerRef = useRef<L.Marker | null>(null);
    
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [currentPos, setCurrentPos] = useState<{lat: number, lng: number} | null>(
        initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null
    );

    // Update marker helper
    const updateMarker = (lat: number, lng: number) => {
        const map = mapInstanceRef.current;
        if (!map) return;

        if (markerRef.current) {
            markerRef.current.setLatLng([lat, lng]);
        } else {
            const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
            marker.on('dragend', (event) => {
                const marker = event.target;
                const position = marker.getLatLng();
                setCurrentPos({ lat: position.lat, lng: position.lng });
            });
            markerRef.current = marker;
        }
        setCurrentPos({ lat, lng });
    };

    // Initialize Map
    useEffect(() => {
        if (!isOpen) return;

        // Cleanup previous instance if any (safety check)
        if (mapInstanceRef.current) {
            mapInstanceRef.current.remove();
            mapInstanceRef.current = null;
            markerRef.current = null;
        }

        if (mapContainerRef.current) {
            const defaultCenter: [number, number] = initialLat && initialLng ? [initialLat, initialLng] : [41.9028, 12.4964]; // Default Rome
            const defaultZoom = initialLat && initialLng ? 13 : 5;

            const map = L.map(mapContainerRef.current).setView(defaultCenter, defaultZoom);

            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            }).addTo(map);

            map.on('click', (e) => {
                updateMarker(e.latlng.lat, e.latlng.lng);
            });

            mapInstanceRef.current = map;

            // Add initial marker if exists
            if (initialLat && initialLng) {
                updateMarker(initialLat, initialLng);
            }
            
            // CRITICAL FIX: Force resize calculation after mount animation finishes
            setTimeout(() => {
                map.invalidateSize();
                if (initialLat && initialLng) {
                    map.setView([initialLat, initialLng], 13, { animate: false });
                }
            }, 300);
        }

        return () => {
            // Cleanup on close/unmount
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
                markerRef.current = null;
            }
        };
    }, [isOpen]); // Re-run when opened

    const handleSearch = async () => {
        if (!searchQuery.trim()) return;
        setIsSearching(true);
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`);
            const data = await response.json();
            if (data && data.length > 0) {
                const { lat, lon } = data[0];
                const newLat = parseFloat(lat);
                const newLng = parseFloat(lon);
                
                mapInstanceRef.current?.setView([newLat, newLng], 13);
                updateMarker(newLat, newLng);
            } else {
                alert("Luogo non trovato");
            }
        } catch (e) {
            console.error("Search failed", e);
            alert("Errore durante la ricerca");
        } finally {
            setIsSearching(false);
        }
    };

    const handleConfirm = () => {
        if (currentPos) {
            onConfirm(currentPos.lat, currentPos.lng);
            onClose();
        } else {
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-4xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden relative">
                
                {/* Header */}
                <div className="p-4 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900 z-10">
                    <h3 className="text-xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                        <IconMap /> Seleziona Posizione
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                </div>

                {/* Search Bar Overlay */}
                <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[400] w-full max-w-md px-4">
                    <div className="flex bg-white dark:bg-neutral-800 rounded-full shadow-xl border border-neutral-200 dark:border-white/10 overflow-hidden">
                        <input 
                            type="text" 
                            className="flex-1 px-6 py-3 bg-transparent outline-none text-sm"
                            placeholder="Cerca città o indirizzo..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                        />
                        <button 
                            onClick={handleSearch}
                            disabled={isSearching}
                            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors flex items-center justify-center"
                        >
                            {isSearching ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/> : <IconSearch width={18} height={18} />}
                        </button>
                    </div>
                </div>

                {/* Map Container */}
                <div className="flex-1 relative bg-neutral-200 dark:bg-neutral-800">
                    <div ref={mapContainerRef} className="w-full h-full z-0 text-black" /> 
                    {/* Note: Leaflet renders controls with high z-index, ensure container is z-0 */}
                </div>

                {/* Footer Info & Actions */}
                <div className="p-4 border-t border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 flex justify-between items-center z-10">
                    <div className="text-xs text-neutral-500 font-mono hidden md:block">
                        {currentPos ? `LAT: ${currentPos.lat.toFixed(6)} | LNG: ${currentPos.lng.toFixed(6)}` : 'Clicca sulla mappa per posizionare il pin'}
                    </div>
                    <div className="flex gap-3 w-full md:w-auto">
                        <button onClick={onClose} className="flex-1 md:flex-none px-6 py-2.5 text-neutral-500 font-bold hover:text-black dark:hover:text-white transition-colors">Annulla</button>
                        <button 
                            onClick={handleConfirm}
                            disabled={!currentPos} 
                            className="flex-1 md:flex-none px-8 py-2.5 bg-blue-600 text-white rounded-full font-bold shadow-lg shadow-blue-600/30 hover:bg-blue-500 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <IconCheck /> Conferma Posizione
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
