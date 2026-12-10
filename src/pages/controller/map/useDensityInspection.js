import { useEffect, useState } from 'react';

function buildHitTest(maps, areas, density) {
    const grid = density.view === 'grid';
    const rows = new Map(density.cities.map(row => [row.cityId, row]));
    const cell = density.cells[0];
    const step = cell ? cell.bounds.east - cell.bounds.west : 0;
    if (density.byArea) {
        const counts = new Map(density.cells.map(({ x, y, mappedCount }) => [x + ':' + y, mappedCount]));
        return point => {
            if (!point || !step) return null;
            const count = counts.get(Math.floor(point.lng() / step) + ':' + Math.floor(point.lat() / step));
            return count ? { name: 'Grid area', count, grid: false } : null;
        };
    }
    const cells = new Map(density.cells.map(({ cityId, x, y, mappedCount }) =>
        [cityId + ':' + x + ':' + y, mappedCount]));
    const relevantCities = grid ? new Set(density.cells.map(row => row.cityId))
        : new Set(density.cities.filter(row => row.mappedCount > 0).map(row => row.cityId));

    const shapes = areas.filter(area => area.geometry && relevantCities.has(area.id)).map(area => {
        const geometry = area.geometry;
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        return {
            ...area,
            polygons: polygons.map(rings => rings.map(ring =>
                new maps.Polygon({ paths: ring.map(([lng, lat]) => ({ lat, lng })) })))
        };
    });

    return point => {
        if (!point || !shapes.length) return null;
        const lat = point.lat();
        const lng = point.lng();
        const cellKey = grid ? ':' + Math.floor(lng / step) + ':' + Math.floor(lat / step) : '';
        const contains = polygon => maps.geometry.poly.containsLocation(point, polygon);

        for (const area of shapes) {
            const count = grid ? cells.get(area.id + cellKey) : rows.get(area.id)?.mappedCount;
            if (!count) continue;
            const bounds = area.bounds;
            if (bounds && (lat < bounds.south || lat > bounds.north || lng < bounds.west || lng > bounds.east)) continue;
            if (area.polygons.some(([outer, ...holes]) => contains(outer) && !holes.some(contains))) {
                return { name: area.name, count, grid };
            }
        }
        return null;
    };
}

function inspectPosition(element, event) {
    const { left, top, width, height } = element.getBoundingClientRect();
    const pointer = event?.changedTouches?.[0] ?? event;
    const x = typeof pointer?.clientX === 'number' ? pointer.clientX - left : width / 2;
    const y = typeof pointer?.clientY === 'number' ? pointer.clientY - top : height / 2;
    return {
        left: Math.max(8, Math.min(x + 12, width - 200)),
        top: Math.max(8, Math.min(y + 12, height - 70))
    };
}

export function useDensityInspection(map, areas, density) {
    const [inspection, setInspection] = useState(null);

    useEffect(() => {
        setInspection(null);
        const maps = window.google?.maps;
        if (!map || !density || !maps?.geometry?.poly) return;

        const hitTest = buildHitTest(maps, areas, density);
        const element = map.getDiv();
        let selected = false;
        let pendingFrame;
        const cancelHover = () => {
            if (pendingFrame !== undefined) window.cancelAnimationFrame(pendingFrame);
            pendingFrame = undefined;
        };
        const show = (point, event, announce = false) => {
            const result = hitTest(point);
            setInspection(result ? { ...result, ...inspectPosition(element, event), announce } : null);
            return Boolean(result);
        };
        const clear = () => {
            cancelHover();
            selected = false;
            setInspection(null);
        };
        const keyboard = event => {
            if (event.key === 'Escape') clear();
            if (event.key === 'Enter' && event.target === element) {
                cancelHover();
                selected = show(map.getCenter(), undefined, true);
            }
        };

        const listeners = [
            map.addListener('mousemove', event => {
                if (selected) return;
                cancelHover();
                pendingFrame = window.requestAnimationFrame(() => {
                    pendingFrame = undefined;
                    show(event.latLng, event.domEvent);
                });
            }),
            map.addListener('click', event => {
                cancelHover();
                selected = show(event.latLng, event.domEvent, true);
            }),
            map.addListener('mouseout', () => {
                if (!selected) clear();
            }),
            map.addListener('bounds_changed', clear)
        ];
        element.addEventListener('keydown', keyboard);
        return () => {
            cancelHover();
            listeners.forEach(listener => listener.remove());
            element.removeEventListener('keydown', keyboard);
        };
    }, [map, areas, density]);

    return inspection;
}

