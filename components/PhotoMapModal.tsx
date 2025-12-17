
import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Photo } from '../types';
import { IconClose, IconMap } from './Icons';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import Supercluster from 'supercluster';

// Fix for default Leaflet marker icons in Webpack/Vite environments
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface PhotoMapModalProps {
    isOpen: boolean;
    onClose: () => void;
    photos: Photo[];
    apiKey?: string; // Kept for interface compatibility but ignored
}

export const PhotoMapModal: React.FC<PhotoMapModalProps> = ({ isOpen, onClose, photos }) => {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<L.Map | null>(null);
    const markersLayerRef = useRef<L.LayerGroup | null>(null);
    const navigate = useNavigate();

    // Filtra solo le foto con GPS valido e memoizza per evitare ricalcoli
    const geoPhotos = useMemo(() => 
        photos.filter(p => p.gps && p.gps.lat !== 0 && p.gps.lng !== 0),
    [photos]);

    // 1. Inizializzazione Mappa (Solo al montaggio/apertura)
    useEffect(() => {
        if (!isOpen || !mapContainerRef.current) return;
        
        // Se la mappa esiste già, non ricrearla
        if (mapInstanceRef.current) return;

        // 1. Configurazione Base Layer - Esri World Imagery (Satellite)
        const satelliteUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        const attribution = 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

        // 2. Configurazione Overlay Layer - Etichette (Strade, Città, Luoghi)
        const labelsUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

        // Crea la mappa centrata su Roma (default)
        const map = L.map(mapContainerRef.current).setView([41.9028, 12.4964], 5);

        // Aggiungi livello Satellite
        L.tileLayer(satelliteUrl, {
            attribution: attribution,
            maxZoom: 19,
            subdomains: 'abcd'
        }).addTo(map);

        // Aggiungi livello Etichette (Sovraimpresso)
        L.tileLayer(labelsUrl, {
            maxZoom: 19,
            subdomains: 'abcd'
        }).addTo(map);

        // Layer Group per i marker
        const markersLayer = L.layerGroup().addTo(map);
        markersLayerRef.current = markersLayer;
        mapInstanceRef.current = map;

        // Fix per il rendering corretto di Leaflet (resize)
        setTimeout(() => {
            map.invalidateSize();
        }, 100);

        // Cleanup alla chiusura
        return () => {
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
                markersLayerRef.current = null;
            }
        };
    }, [isOpen]);

    // 2. Gestione Dati e Marker (Si aggiorna quando cambiano le foto o si apre la modale)
    useEffect(() => {
        if (!isOpen || !mapInstanceRef.current || !markersLayerRef.current) return;

        const map = mapInstanceRef.current;
        const markersLayer = markersLayerRef.current;

        // --- SUPERCLUSTER SETUP ---
        const index = new Supercluster({
            radius: 60,
            maxZoom: 18,
        });

        // Convert photos to GeoJSON points
        const points = geoPhotos.map(p => ({
            type: 'Feature' as const,
            properties: { cluster: false, photoId: p.id, ...p },
            geometry: {
                type: 'Point' as const,
                coordinates: [p.gps!.lng, p.gps!.lat]
            }
        }));

        index.load(points as any);

        const updateMarkers = () => {
            const bounds = map.getBounds();
            const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
            const zoom = map.getZoom();

            const clusters = index.getClusters(bbox as any, zoom);
            
            markersLayer.clearLayers();

            clusters.forEach((cluster: any) => {
                const [lng, lat] = cluster.geometry.coordinates;
                const isCluster = cluster.properties.cluster;

                if (isCluster) {
                    // Cluster Marker
                    const count = cluster.properties.point_count;
                    const size = count < 10 ? 30 : count < 100 ? 40 : 50;
                    const colorClass = count < 10 ? 'bg-blue-600' : count < 100 ? 'bg-indigo-600' : 'bg-purple-600';

                    const icon = L.divIcon({
                        html: `<div class="flex items-center justify-center w-full h-full ${colorClass} text-white rounded-full font-bold border-2 border-white shadow-lg text-sm bg-opacity-90">${count}</div>`,
                        className: 'bg-transparent',
                        iconSize: [size, size],
                    });

                    const marker = L.marker([lat, lng], { icon });
                    
                    marker.on('click', (e) => {
                        e.originalEvent.stopPropagation();
                        // Get all photos in this cluster
                        const leaves = index.getLeaves(cluster.id, 999999);
                        const ids = leaves.map((l: any) => l.properties.photoId);
                        
                        // Close modal and navigate to dynamic gallery (search with filter)
                        onClose();
                        navigate('/search', { state: { clusterPhotoIds: ids } });
                    });

                    markersLayer.addLayer(marker);
                } else {
                    // Individual Photo Marker
                    const photo = cluster.properties; // has photoId, url, title etc mixed in
                    
                    const marker = L.marker([lat, lng]);
                    
                    // Costruisci il contenuto del popup HTML
                    const popupDiv = document.createElement('div');
                    popupDiv.className = "flex flex-col items-center gap-2 min-w-[160px] text-center";
                    popupDiv.innerHTML = `
                        <div style="width:100%; height:100px; background-image:url('${photo.url}'); background-size:cover; background-position:center; border-radius:8px; margin-bottom:4px;"></div>
                        <div style="font-weight:bold; font-size:12px; color:#333; width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${photo.title || 'Senza Titolo'}</div>
                        <button id="nav-btn-${photo.id}" style="background:#2563eb; color:white; border:none; padding:4px 12px; border-radius:12px; font-size:10px; font-weight:bold; cursor:pointer; margin-top:4px;">Vedi Foto</button>
                    `;

                    marker.bindPopup(popupDiv);
                    
                    // Gestione click sul bottone "Vedi Foto" dentro il popup
                    marker.on('popupopen', () => {
                        const btn = document.getElementById(`nav-btn-${photo.id}`);
                        if (btn) {
                            btn.onclick = (e) => {
                                e.stopPropagation();
                                onClose();
                                navigate(`/view/${photo.id}`);
                            };
                        }
                    });

                    markersLayer.addLayer(marker);
                }
            });
        };

        map.on('moveend', updateMarkers);
        
        // Initial load sequence
        const timer = setTimeout(() => {
            map.invalidateSize();
            if (geoPhotos.length > 0) {
                const bounds = L.latLngBounds(geoPhotos.map(p => [p.gps!.lat, p.gps!.lng]));
                map.fitBounds(bounds, { padding: [50, 50] });
            }
            updateMarkers(); // Ensure markers are drawn
        }, 150);

        // Cleanup listeners
        return () => {
            map.off('moveend', updateMarkers);
            clearTimeout(timer);
        };
    }, [isOpen, geoPhotos]); 

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex flex-col bg-white dark:bg-[#121212] animate-fade-in">
            {/* Header */}
            <div className="h-16 px-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-white/90 dark:bg-black/90 backdrop-blur-md z-10 absolute top-0 left-0 right-0 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full">
                        <IconMap width={20} height={20} />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-neutral-900 dark:text-white leading-none">Mappa Foto</h2>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{geoPhotos.length} foto geolocalizzate</p>
                    </div>
                </div>
                <button 
                    onClick={onClose} 
                    className="p-2 bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/20 text-neutral-600 dark:text-neutral-300 rounded-full transition-colors"
                >
                    <IconClose width={24} height={24} />
                </button>
            </div>

            {/* Map Container */}
            <div className="flex-1 w-full h-full relative bg-neutral-200 dark:bg-[#171717]">
                <div ref={mapContainerRef} className="w-full h-full outline-none z-0" />
            </div>
        </div>
    );
};
