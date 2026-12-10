// A technician keeps the same colour on every date and page.
export function technicianRouteColor(technicianId, colors) {
    if (!colors?.length) return undefined;
    let hash = 0;
    for (const char of String(technicianId ?? '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return colors[hash % colors.length];
}

// Assign distinct colours in order of first appearance; fall back to hashing once the palette is used up.
export function technicianColorMap(routes, colors) {
    const map = new Map();
    for (const route of routes) {
        if (!map.has(route.technicianId)) {
            map.set(route.technicianId, map.size < colors.length
                ? colors[map.size] : technicianRouteColor(route.technicianId, colors));
        }
    }
    return map;
}
