import { getMapPosition } from '../../../../utils/map.utils';
import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { MapContext } from './MapContext';
import { clearSelection, clearFitBoundsRequest } from '../../../../redux/features/mapSlice';

const indiaExtent = { south: 6.75, north: 37.1, west: 68.11, east: 97.42 };
const overlayOnlyMapType = 'services-map-overlays-only';
const mercatorY = lat => Math.asinh(Math.tan(lat * Math.PI / 180)) / (2 * Math.PI);

function indiaMinimumZoom(width, height) {
    const longitudeFraction = (indiaExtent.east - indiaExtent.west) / 360;
    const latitudeFraction = mercatorY(indiaExtent.north) - mercatorY(indiaExtent.south);
    const scale = Math.min(width / (256 * longitudeFraction), height / (256 * latitudeFraction));
    return Math.max(0, Math.floor(Math.log2(scale)));
}

export const MapContainer = ({
    children,
    onMapReady,
    initialCenter = { lat: 10.0241, lng: 76.3210 }, // Default Edappally/Kochi operations center
    initialZoom = 12,
    mapId,
    colorScheme,
    styles,
    backgroundColor,
    showBasemap = true,
    densityInspection = false,
    limitZoomToIndia = false,
    fullscreenControl = true,
}) => {
    const mapRef = useRef(null);
    const [mapInstance, setMapInstance] = useState(null);
    const dispatch = useDispatch();
    const { fitBoundsRequest } = useSelector((state) => state.map);

    // Initialize Google Map instance once
    useEffect(() => {
        if (!mapRef.current || !window.google || mapInstance) return;

        const map = new window.google.maps.Map(mapRef.current, {
            center: initialCenter,
            zoom: initialZoom,
            disableDefaultUI: true,
            gestureHandling: 'greedy',
            zoomControl: true,
            fullscreenControl,
            backgroundColor,
            ...(limitZoomToIndia && { minZoom: indiaMinimumZoom(mapRef.current.clientWidth, mapRef.current.clientHeight) }),
            ...(mapId ? {
                mapId, colorScheme, heading: 0, tilt: 0,
                headingInteractionEnabled: false, tiltInteractionEnabled: false,
            } : { styles }),
            mapTypeId: window.google.maps.MapTypeId.ROADMAP,
        });

        setMapInstance(map);

        if (onMapReady) {
            onMapReady(map);
        }
    }, [initialCenter, initialZoom, mapInstance, onMapReady, mapId, colorScheme, styles, backgroundColor, limitZoomToIndia, fullscreenControl]);

    useEffect(() => {
        if (!mapInstance) return;
        const maps = window.google.maps;
        if (showBasemap) {
            if (mapInstance.getMapTypeId() === overlayOnlyMapType) mapInstance.setMapTypeId(maps.MapTypeId.ROADMAP);
            return;
        }
        if (!mapInstance.mapTypes.get(overlayOnlyMapType)) {
            mapInstance.mapTypes.set(overlayOnlyMapType, {
                name: 'Overlays only',
                tileSize: new maps.Size(256, 256),
                maxZoom: 22,
                getTile: (_coordinate, _zoom, ownerDocument) => ownerDocument.createElement('div')
            });
        }
        mapInstance.setMapTypeId(overlayOnlyMapType);
    }, [mapInstance, showBasemap]);

    useEffect(() => {
        if (!mapInstance || !limitZoomToIndia || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            if (width && height) mapInstance.setOptions({ minZoom: indiaMinimumZoom(width, height) });
        });
        observer.observe(mapRef.current);
        return () => observer.disconnect();
    }, [mapInstance, limitZoomToIndia]);

    useEffect(() => {
        if (!mapInstance) return;
        const listener = mapInstance.addListener('click', () => dispatch(clearSelection()));
        return () => listener.remove();
    }, [mapInstance, dispatch]);

    // Handle fit bounds requests from Redux actions
    useEffect(() => {
        if (!mapInstance || !fitBoundsRequest || !window.google) return;

        const { type, payload } = fitBoundsRequest;

        try {
            if (type === 'ALL_TECH') {
                const technicians = payload || [];
                const validPoints = technicians
                    .map(getMapPosition)
                    .filter(Boolean);

                if (validPoints.length === 1) {
                    mapInstance.panTo(validPoints[0]);
                    mapInstance.setZoom(15);
                } else if (validPoints.length > 1) {
                    const bounds = new window.google.maps.LatLngBounds();
                    validPoints.forEach((pt) => bounds.extend(pt));
                    mapInstance.fitBounds(bounds, { top: 60, bottom: 60, left: 60, right: 60 });
                }
            } else if (type === 'PAN_TO' && payload) {
                mapInstance.panTo({ lat: Number(payload.lat), lng: Number(payload.lng) });
                if (payload.zoom) {
                    mapInstance.setZoom(payload.zoom);
                }
            } else if (type === 'FIT_COORDINATES' && Array.isArray(payload) && payload.length > 0) {
                if (payload.length === 1) {
                    mapInstance.panTo(payload[0]);
                    mapInstance.setZoom(15);
                } else {
                    const bounds = new window.google.maps.LatLngBounds();
                    payload.forEach((pt) => bounds.extend(pt));
                    mapInstance.fitBounds(bounds, { top: 60, bottom: 60, left: 60, right: 60 });
                }
            }
        } catch (e) {
            console.warn('Error executing fitBounds:', e);
        } finally {
            dispatch(clearFitBoundsRequest());
        }
    }, [mapInstance, fitBoundsRequest, dispatch]);

    return (
        <MapContext.Provider value={{ map: mapInstance }}>
            <div className="map-wrapper" style={{ width: '100%', height: '100%', position: 'relative' }}>
                <div
                    ref={mapRef}
                    className="google-map-canvas"
                    tabIndex={densityInspection ? 0 : undefined}
                    aria-label={densityInspection ? 'Map. Press Enter to check the customer count at the map center.' : undefined}
                    style={{ width: '100%', height: '100%' }}
                />
                {mapInstance && children}
            </div>
        </MapContext.Provider>
    );
};

export default MapContainer;

