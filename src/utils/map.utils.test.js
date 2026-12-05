import { getCustomerMapPosition } from './map.utils';

const mapPosition = { lat: 10.338544, lng: 76.147624 };

test('uses the profile address map position for directions', () => {
    expect(getCustomerMapPosition({
        address: { map_position: mapPosition },
        map_position: { lat: 76.147624, lng: 10.338544 },
    })).toEqual(mapPosition);
});

test('reads longitude-first GeoJSON when the profile has no named position', () => {
    expect(getCustomerMapPosition({
        location: { type: 'Point', coordinates: [76.147624, 10.338544] },
    })).toEqual(mapPosition);
});

test('accepts a legacy array and respects a cleared address location', () => {
    expect(getCustomerMapPosition({ address: { location: [10.338544, 76.147624] } })).toEqual(mapPosition);
    expect(getCustomerMapPosition({
        address: { map_position: null, location: [10.338544, 76.147624] },
    })).toBeNull();
});
