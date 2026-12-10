import { useEffect, useRef, useState } from 'react';

export function MapAreaSelection({ map, active, selection, color, onSelect }) {
    const projection = useRef(null);
    const origin = useRef(null);
    const [drag, setDrag] = useState(null);

    useEffect(() => {
        if (!map || !active) return;
        const gestureHandling = map.get?.('gestureHandling') ?? 'greedy';
        const draggable = map.get?.('draggable') ?? true;
        map.setOptions?.({ gestureHandling: 'none', draggable: false });
        const overlay = new window.google.maps.OverlayView();
        overlay.onAdd = () => {};
        overlay.draw = () => { projection.current = overlay.getProjection(); };
        overlay.onRemove = () => { projection.current = null; };
        overlay.setMap(map);
        return () => {
            map.setOptions?.({ gestureHandling, draggable });
            origin.current = null;
            setDrag(null);
            overlay.setMap(null);
        };
    }, [map, active]);

    useEffect(() => {
        if (!map || !selection) return;
        const rectangle = new window.google.maps.Rectangle({
            map, bounds: selection, clickable: false, strokeColor: color, strokeWeight: 2,
            fillColor: color, fillOpacity: 0.12
        });
        return () => rectangle.setMap(null);
    }, [map, selection, color]);

    if (!active) return null;

    const position = event => {
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(width, event.clientX - left)),
            y: Math.max(0, Math.min(height, event.clientY - top))
        };
    };
    const resetDrag = () => {
        setDrag(null);
        origin.current = null;
    };
    const move = end => {
        const start = origin.current;
        return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y),
            width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
    };

    return <div className="services-map-area-selector"
        onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 || !projection.current) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            origin.current = position(event);
            setDrag(move(origin.current));
        }}
        onPointerMove={event => {
            if (event.isPrimary && origin.current) setDrag(move(position(event)));
        }}
        onPointerCancel={resetDrag}
        onPointerUp={event => {
            if (!event.isPrimary || !origin.current) return;
            const { left, top, width, height } = move(position(event));
            resetDrag();
            if (width < 5 || height < 5 || !projection.current) return;
            const toPoint = (x, y) => projection.current.fromContainerPixelToLatLng(new window.google.maps.Point(x, y));
            const nw = toPoint(left, top);
            const se = toPoint(left + width, top + height);
            if (nw && se && nw.lng() < se.lng()) onSelect({ west: nw.lng(), north: nw.lat(), east: se.lng(), south: se.lat() });
        }}>
        {drag && <div className="services-map-drag-rectangle" style={drag} />}
    </div>;
}
