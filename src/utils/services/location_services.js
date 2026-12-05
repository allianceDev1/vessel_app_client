import { decodePolyline, geoPointToLatLng } from '../map.utils';

export const redirectViewLocation = (placeId = null, customerLat, customerLng) => {

    const position = geoPointToLatLng({ lat: customerLat, lng: customerLng });
    if (!placeId && !position) {
        return;
    }

    let mapsUrl;

    if (placeId) {
        mapsUrl = `https://www.google.com/maps/place/?q=place_id:${placeId}`;
    } else if (position) {

        mapsUrl = `https://www.google.com/maps/search/?api=1&query=${customerLat},${customerLng}&z=12&t=m`;
    }

    window.open(mapsUrl, "_blank");
}

export const redirectDirectionLocation = async (placeId, customerLat, customerLng, route = null) => {
    const polyline = typeof route === 'string' ? route : route?.polyline;

    const position = geoPointToLatLng({ lat: customerLat, lng: customerLng });
    if (!placeId && !position && !polyline) {
        return;
    }

    const currentLocation = await getLocation();

    let points = [];
    if (polyline) {
        if (Array.isArray(polyline)) {
            points = polyline;
        } else if (typeof polyline === 'string') {
            try {
                points = decodePolyline(polyline);
            } catch (e) {
                console.error("Failed to decode polyline", e);
            }
        }
    }

    let origin;
    let destination;

    if (currentLocation.success) {
        origin = `${currentLocation.latitude},${currentLocation.longitude}`;
    } else if (points.length > 0) {
        origin = `${points[0].lat},${points[0].lng}`;
    }

    if (placeId) {
        destination = `place_id:${placeId}`;
    } else if (position) {
        destination = `${customerLat},${customerLng}`;
    } else if (points.length > 0) {
        const lastPoint = points[points.length - 1];
        destination = `${lastPoint.lat},${lastPoint.lng}`;
    }

    if (!destination) {
        return;
    }

    let mapsUrl;

    if (points.length > 2) {
        const maxWaypoints = 8;
        const step = (points.length - 1) / (Math.min(points.length - 2, maxWaypoints) + 1);
        const waypoints = [];
        for (let i = 1; i <= Math.min(points.length - 2, maxWaypoints); i++) {
            const pt = points[Math.round(i * step)];
            if (pt) {
                waypoints.push(`${pt.lat},${pt.lng}`);
            }
        }

        const waypointsStr = waypoints.length > 0 ? `&waypoints=${encodeURIComponent(waypoints.join('|'))}` : '';

        if (origin) {
            mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${waypointsStr}`;
        } else {
            mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}${waypointsStr}`;
        }
    } else if (origin) {
        mapsUrl = `https://www.google.com/maps/dir/${origin}/${destination}`;
    } else {
        mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    }

    window.open(mapsUrl, "_blank");

}


export const getLocation = (options = {}) => {
    return new Promise((resolve) => {
        if (!navigator.geolocation) {
            resolve({
                success: false,
                message: "Geolocation is not supported"
            });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude, speed, accuracy } = pos.coords;

                resolve({
                    success: true,
                    latitude,
                    longitude,
                    speed,
                    accuracy,
                    timestamp: pos?.timestamp || Date.now()
                });
            },
            (err) => {
                let message = "Unable to retrieve location";

                if (err.code === err.PERMISSION_DENIED) {
                    message = "Location permission denied";
                } else if (err.code === err.POSITION_UNAVAILABLE) {
                    message = "Location unavailable (check device location settings)";
                } else if (err.code === err.TIMEOUT) {
                    message = "Location request timed out";
                }

                resolve({
                    success: false,
                    message,
                    code: err.code
                });
            },
            {
                enableHighAccuracy: false,
                timeout: 20000,
                maximumAge: 60000,
                ...options
            }
        );
    });
};

export const getRequiredVisitLocation = async () => {
    const { success, latitude, longitude, accuracy } = await getLocation({
        enableHighAccuracy: true,
        maximumAge: 0,
    })
    if (!success || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new Error('Location is required. Turn on location services, allow access, and try again.')
    }

    return {
        location_access: true,
        type: 'Point',
        coordinates: [longitude, latitude],
        coordinate_order: 'LNG_LAT',
        accuracy,
    }
}
