import { useEffect } from 'react';
import { MapCustomerPin } from './MapCustomerPin';
import { useDensityInspection } from './useDensityInspection';

const mapsPoint = ({ latitude, longitude }) => ({ lat: latitude, lng: longitude });
const samePosition = (left, right) => left && right && left.latitude === right.latitude && left.longitude === right.longitude;

function useCityOutlines(map, areas, density, palette) {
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
                clickable: false, strokeColor: palette.cityOutline, strokeWeight: 2, strokeOpacity: 0.9,
                fillColor: palette.density[band] || palette.markerOutline, fillOpacity: band ? 0.64 : 0
            };
        });
        return () => layer.setMap(null);
    }, [map, areas, density, palette]);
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
            for (const area of areas) {
                if (!area.geometry || !cellsByCity.has(area.id)) continue;
                context.save();
                traceBoundary(context, area, toPixel);
                context.clip('evenodd');
                for (const cell of cellsByCity.get(area.id)) {
                    const { north, south, east, west } = cell.bounds;
                    const start = toPixel(north, west);
                    const end = toPixel(south, east);
                    context.fillStyle = palette.density[cell.legendBand];
                    context.fillRect(start.x, start.y, end.x - start.x, end.y - start.y);
                }
                context.restore();
            }
        };
        grid.setMap(map);
        return () => grid.setMap(null);
    }, [map, areas, density, palette]);
}

function useRouteLines(map, routes, palette) {
    useEffect(() => {
        if (!map || !routes.length) return;
        const maps = window.google.maps;
        const overlays = [];
        const bounds = new maps.LatLngBounds();
        routes.forEach((route, index) => {
            const color = palette.routes[index % palette.routes.length];
            for (const segment of route.segments) {
                const path = maps.geometry.encoding.decodePath(segment.polyline);
                for (const point of path) bounds.extend(point);
                overlays.push(new maps.Polyline({ map, path, strokeColor: color, strokeOpacity: 0.92, strokeWeight: 4, clickable: false }));
            }
            const isTravel = route.travelStart !== undefined || route.travelEnd !== undefined;
            const start = isTravel ? route.travelStart : route.stops[0]?.position;
            const end = isTravel ? route.travelEnd : route.stops.at(-1)?.position;
            const startIndex = isTravel ? route.stops.findIndex(stop => stop.status === 'Travel start' && samePosition(stop.position, start)) : 0;
            const endIndex = isTravel ? route.stops.findLastIndex(stop => stop.status !== 'Travel start' && samePosition(stop.position, end)) : route.stops.length - 1;
            const endpoints = [
                { point: start, text: isTravel ? 'Travel start' : 'Start', color: palette.travelStart, icon: maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 3, labelOffset: 5 },
                { point: end, text: isTravel ? 'Travel end' : 'End', color: palette.travelEnd, icon: maps.SymbolPath.CIRCLE, scale: 5, labelOffset: -4 }
            ].filter(endpoint => endpoint.point);
            const stopLabels = new Map();
            let stopNumber = 0;
            route.stops.forEach((stop, stopIndex) => {
                const position = mapsPoint(stop.position);
                bounds.extend(position);
                if (stopIndex === startIndex || stopIndex === endIndex) return;
                const text = 'Stop ' + ++stopNumber;
                const pointKey = position.lat + ':' + position.lng;
                const precedingLabels = stopLabels.get(pointKey) ?? 0;
                stopLabels.set(pointKey, precedingLabels + 1);
                const scale = stop.status === 'In Service' ? 7 : 4;
                const labelOffset = (samePosition(stop.position, start) ? 35 : 18) + precedingLabels * 20;
                overlays.push(new maps.Marker({
                    map, position, title: route.technicianName + ' · ' + text + ' · ' + stop.status,
                    label: { text, color: palette.label, fontSize: '12px', fontWeight: '600', className: 'services-map-travel-label' },
                    icon: {
                        path: maps.SymbolPath.CIRCLE, scale, labelOrigin: new maps.Point(0, labelOffset / scale),
                        fillColor: color, fillOpacity: stop.status === 'In Service' ? 0.35 : 1,
                        strokeColor: palette.markerOutline, strokeWeight: 2
                    }
                }));
            });
            for (const endpoint of endpoints) {
                const position = mapsPoint(endpoint.point);
                bounds.extend(position);
                overlays.push(new maps.Marker({
                    map, position, title: route.technicianName + ' · ' + endpoint.text, zIndex: 1000,
                    label: { text: endpoint.text, color: endpoint.color, fontSize: '12px', fontWeight: '700', className: 'services-map-travel-label' },
                    icon: {
                        path: endpoint.icon, scale: endpoint.scale, labelOrigin: new maps.Point(0, endpoint.labelOffset),
                        fillColor: endpoint.color, fillOpacity: 1, strokeColor: palette.markerOutline, strokeWeight: 2
                    }
                }));
            }
        });
        if (!bounds.isEmpty()) {
            if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
                map.panTo(bounds.getCenter());
                if (map.getZoom() < 14) map.setZoom(14);
            } else map.fitBounds(bounds, 54);
        }
        return () => overlays.forEach(overlay => overlay.setMap(null));
    }, [map, routes, palette]);
}

export function ServicesMapLayers({ map, areas, density, customer, customerFocus, routes, palette, showCityLabels = true, showCityDots = true }) {
    const inspection = useDensityInspection(map, areas, density);
    useCityOutlines(map, areas, density, palette);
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

