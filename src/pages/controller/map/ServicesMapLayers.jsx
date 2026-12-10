import { useEffect } from 'react';
import { MapCustomerPin } from './MapCustomerPin';
import { useDensityInspection } from './useDensityInspection';

const mapsPoint = ({ latitude, longitude }) => ({ lat: latitude, lng: longitude });

function useCityOutlines(map, areas, density, palette, highlighted) {
    useEffect(() => {
        const boundaryAreas = areas.filter(area => area.geometry);
        if (!map || !boundaryAreas.length) return;
        const layer = new window.google.maps.Data({ map });
        const countByCity = new Map(density?.cities?.map(city => [city.cityId, city]));
        const features = boundaryAreas.map(area => ({
            type: 'Feature', geometry: area.geometry, properties: { cityId: area.id }
        }));
        layer.addGeoJson({ type: 'FeatureCollection', features });
        layer.setStyle(feature => {
            const city = countByCity.get(feature.getProperty('cityId'));
            const band = density?.view === 'city' ? city?.legendBand ?? 0 : 0;
            return {
                clickable: false, strokeColor: palette.cityOutline,
                strokeWeight: highlighted ? 3 : 1.5, strokeOpacity: highlighted ? 1 : 0.4,
                fillColor: palette.density[band] || palette.markerOutline, fillOpacity: band ? 0.64 : 0
            };
        });
        return () => layer.setMap(null);
    }, [map, areas, density, palette, highlighted]);
}

function useCityLabels(map, areas, palette, showLabels, showDots) {
    useEffect(() => {
        if (!map || (!showLabels && !showDots)) return;
        const maps = window.google.maps;
        const markers = areas.filter(area => area.center).map(area => new maps.Marker({
            map, position: area.center, title: area.name,
            ...(showLabels && { label: { text: area.name, fontSize: '12px', fontWeight: '600', color: palette.label, className: 'services-map-city-label' } }),
            icon: {
                path: maps.SymbolPath.CIRCLE, scale: 6, labelOrigin: new maps.Point(0, showDots ? 3.5 : 0),
                fillColor: palette.markerOutline, fillOpacity: showDots ? 1 : 0,
                strokeColor: palette.cityOutline, strokeOpacity: showDots ? 1 : 0, strokeWeight: 3
            }
        }));
        return () => markers.forEach(marker => marker.setMap(null));
    }, [map, areas, palette, showLabels, showDots]);
}

function traceBoundary(context, area, toPixel) {
    const polygons = area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates;
    context.beginPath();
    for (const polygon of polygons) {
        for (const ring of polygon) {
            ring.forEach(([lng, lat], index) => {
                const { x, y } = toPixel(lat, lng);
                if (index === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            });
            context.closePath();
        }
    }
}

function useDensityGrid(map, areas, density, palette) {
    useEffect(() => {
        if (!map || density?.view !== 'grid' || !density.cells.length) return;
        const maps = window.google.maps;
        const grid = new maps.OverlayView();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return;
        canvas.className = 'services-map-grid';
        const cellsByCity = new Map();
        for (const cell of density.cells) {
            if (!cellsByCity.has(cell.cityId)) cellsByCity.set(cell.cityId, []);
            cellsByCity.get(cell.cityId).push(cell);
        }
        grid.onAdd = () => grid.getPanes().overlayLayer.appendChild(canvas);
        grid.onRemove = () => canvas.remove();
        grid.draw = () => {
            const projection = grid.getProjection();
            const { clientWidth: width, clientHeight: height } = map.getDiv();
            if (!projection || !width || !height) return;
            const origin = projection.fromLatLngToDivPixel(projection.fromContainerPixelToLatLng(new maps.Point(0, 0)));
            if (!origin) return;
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = width * ratio;
            canvas.height = height * ratio;
            Object.assign(canvas.style, { width: width + 'px', height: height + 'px', left: origin.x + 'px', top: origin.y + 'px' });
            context.scale(ratio, ratio);
            context.globalAlpha = 0.68;
            const toPixel = (lat, lng) => {
                const point = projection.fromLatLngToDivPixel(new maps.LatLng(lat, lng));
                return { x: point.x - origin.x, y: point.y - origin.y };
            };
            const drawCell = cell => {
                const { north, south, east, west } = cell.bounds;
                const start = toPixel(north, west);
                const end = toPixel(south, east);
                context.fillStyle = palette.density[cell.legendBand];
                context.fillRect(start.x, start.y, end.x - start.x, end.y - start.y);
            };
            if (density.byArea) {
                density.cells.forEach(drawCell);
                return;
            }
            for (const area of areas) {
                if (!area.geometry || !cellsByCity.has(area.id)) continue;
                context.save();
                traceBoundary(context, area, toPixel);
                context.clip('evenodd');
                cellsByCity.get(area.id).forEach(drawCell);
                context.restore();
            }
        };
        grid.setMap(map);
        return () => grid.setMap(null);
    }, [map, areas, density, palette]);
}

function showTripDetails(info, map, position, worker, trip) {
    const content = document.createElement('div');
    content.className = 'services-map-customer-popup';
    const heading = document.createElement('strong');
    heading.textContent = worker;
    content.append(heading);
    const distance = trip.distanceMeters === null ? 'Unavailable'
        : (trip.distanceMeters / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' km';
    const seconds = Math.round(trip.durationSeconds);
    const duration = trip.durationSeconds === null ? 'Unavailable'
        : Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' sec';
    for (const [label, value] of [
        ['Distance', distance], ['Travel time', duration],
        ['Customer ID', trip.customer.id], ['Customer name', trip.customer.name || 'Unavailable']
    ]) {
        const line = document.createElement('p');
        line.textContent = label + ': ' + value;
        content.append(line);
    }
    info.setContent(content);
    info.setPosition(position);
    info.open({ map, shouldFocus: false });
}

function useRouteLines(map, routes, palette) {
    useEffect(() => {
        if (!map || !routes.length) return;
        const maps = window.google.maps;
        const overlays = [];
        const listeners = [];
        const homes = new Map();
        const bounds = new maps.LatLngBounds();
        const info = new maps.InfoWindow({ disableAutoPan: true });
        let pinned = false;
        listeners.push(info.addListener('closeclick', () => { pinned = false; }));
        const inspect = (overlay, worker, trip, fallback) => {
            listeners.push(
                overlay.addListener('mouseover', event => {
                    if (!pinned) showTripDetails(info, map, event.latLng ?? fallback, worker, trip);
                }),
                overlay.addListener('mouseout', () => { if (!pinned) info.close(); }),
                overlay.addListener('click', event => {
                    pinned = true;
                    showTripDetails(info, map, event.latLng ?? fallback, worker, trip);
                })
            );
            overlays.push(overlay);
        };

        routes.forEach((route, index) => {
            const color = palette.routes[index % palette.routes.length];
            route.trips.forEach((trip, tripIndex) => {
                const tripName = 'Travel ' + (tripIndex + 1);
                if (trip.path.length >= 2) {
                    const path = trip.path.map(mapsPoint);
                    path.forEach(point => bounds.extend(point));
                    const line = new maps.Polyline({ map, path, strokeColor: color, strokeOpacity: 0.92, strokeWeight: 5 });
                    inspect(line, route.technicianName, trip, path[0]);
                }
                const endpoints = [
                    { point: trip.start, text: tripName + ' start', color: palette.travelStart, icon: maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 3, labelOffset: 5 },
                    { point: trip.end, text: tripName + ' stop', color: palette.travelEnd, icon: maps.SymbolPath.CIRCLE, scale: 5, labelOffset: -4 }
                ];
                for (const endpoint of endpoints) {
                    if (!endpoint.point) continue;
                    const position = mapsPoint(endpoint.point);
                    bounds.extend(position);
                    const marker = new maps.Marker({
                        map, position, title: route.technicianName + ' · ' + endpoint.text, zIndex: 1000,
                        label: { text: endpoint.text, color: endpoint.color, fontSize: '12px', fontWeight: '700', className: 'services-map-travel-label' },
                        icon: {
                            path: endpoint.icon, scale: endpoint.scale, labelOrigin: new maps.Point(0, endpoint.labelOffset),
                            fillColor: endpoint.color, fillOpacity: 1, strokeColor: palette.markerOutline, strokeWeight: 2
                        }
                    });
                    inspect(marker, route.technicianName, trip, position);
                }
                if (trip.customer.home) {
                    const home = homes.get(trip.customer.id) ?? { ...trip.customer, count: 0 };
                    home.count += 1;
                    homes.set(trip.customer.id, home);
                }
            });
        });

        for (const home of homes.values()) {
            const position = mapsPoint(home.home);
            bounds.extend(position);
            overlays.push(new maps.Marker({
                map, position, zIndex: 900,
                title: (home.name || home.id) + ' · ' + home.count + ' trips',
                label: { text: String(home.count), color: palette.label, fontWeight: '700', className: 'services-map-travel-label' },
                icon: {
                    path: 'M -9 0 L 0 -8 L 9 0 L 6 0 L 6 8 L -6 8 L -6 0 Z',
                    scale: 1.2, labelOrigin: new maps.Point(14, 0),
                    fillColor: palette.cityOutline, fillOpacity: 1, strokeColor: palette.markerOutline, strokeWeight: 2
                }
            }));
        }

        if (!bounds.isEmpty()) {
            if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
                map.panTo(bounds.getCenter());
                if (map.getZoom() < 14) map.setZoom(14);
            } else map.fitBounds(bounds, 54);
        }
        return () => {
            listeners.forEach(listener => listener.remove());
            info.close();
            overlays.forEach(overlay => overlay.setMap(null));
        };
    }, [map, routes, palette]);
}


export function ServicesMapLayers({ map, areas, density, customer, customerFocus, routes, palette,
    showCityLabels = true, showCityDots = true, highlightCityBoundaries = false }) {
    const inspection = useDensityInspection(map, areas, density);
    useCityOutlines(map, areas, density, palette, highlightCityBoundaries);
    useCityLabels(map, areas, palette, showCityLabels, showCityDots);
    useDensityGrid(map, areas, density, palette);
    useRouteLines(map, routes, palette);
    return <>
        <MapCustomerPin key={customerFocus} map={map} customer={customer} palette={palette} />
        {inspection && (
        <div className="services-map-density-inspection" style={{ left: inspection.left, top: inspection.top }}
            role={inspection.announce ? 'status' : undefined}>
            <strong>{inspection.grid ? inspection.name + ' · Grid area' : inspection.name}</strong>
            <span>{inspection.count.toLocaleString()} {inspection.count === 1 ? 'customer' : 'customers'}</span>
        </div>
        )}
    </>;
}

