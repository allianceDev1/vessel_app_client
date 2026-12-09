import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useSelector } from 'react-redux';
import { MapContainer } from '../../../components/modules/controller/map/MapContainer';
import { ServicesMapLayers } from './ServicesMapLayers';
import { useDensityInspection } from './useDensityInspection';
import { useServicesMapTheme } from './useServicesMapTheme';

jest.mock('react-redux', () => ({
    useDispatch: () => jest.fn(),
    useSelector: jest.fn()
}));
jest.mock('react-router-dom', () => ({
    Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });

describe('Services Map styling', () => {
    let mode;
    let originalMatchMedia;

    beforeEach(() => {
        mode = 'light';
        useSelector.mockImplementation(selector => selector({ map: {}, system: { theme: mode } }));
        originalMatchMedia = window.matchMedia;
        window.matchMedia = jest.fn(() => ({
            matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn()
        }));
        window.google = {
            maps: {
                Map: jest.fn(() => ({ addListener: () => ({ remove: jest.fn() }), getMapTypeId: () => 'roadmap' })),
                MapTypeId: { ROADMAP: 'roadmap' }
            }
        };
    });

    afterEach(() => {
        delete window.google;
        window.matchMedia = originalMatchMedia;
        document.documentElement.removeAttribute('style');
    });

    it('passes the JavaScript Map ID and active scheme without inline styles', () => {
        render(<MapContainer mapId="custom-map" colorScheme="DARK" styles={[]} />);
        const [, options] = window.google.maps.Map.mock.calls[0];
        expect(options).toMatchObject({ mapId: 'custom-map', colorScheme: 'DARK', gestureHandling: 'greedy', zoomControl: true });
        expect(options).not.toHaveProperty('styles');
    });

    it('uses inline palette styles when no Map ID is configured', () => {
        const styles = [{ featureType: 'water', stylers: [{ color: '#123456' }] }];
        render(<MapContainer colorScheme="LIGHT" styles={styles} />);
        const [, options] = window.google.maps.Map.mock.calls[0];
        expect(options.styles).toBe(styles);
        expect(options).not.toHaveProperty('mapId');
    });

    it('switches only the basemap, keeping overlay children mounted', () => {
        const maps = window.google.maps;
        maps.Size = class Size {};
        let mapTypeId = 'roadmap';
        const map = {
            mapTypes: new Map(), getMapTypeId: () => mapTypeId,
            setMapTypeId: jest.fn(value => { mapTypeId = value; }),
            addListener: () => ({ remove: jest.fn() })
        };
        maps.Map.mockReturnValue(map);
        const { rerender } = render(<MapContainer mapId="custom-map"><span>Service overlay</span></MapContainer>);
        const overlay = screen.getByText('Service overlay');
        rerender(<MapContainer mapId="custom-map" showBasemap={false}><span>Service overlay</span></MapContainer>);
        expect(screen.getByText('Service overlay')).toBe(overlay);
        expect(mapTypeId).toBe('services-map-overlays-only');
        expect(map.mapTypes.get(mapTypeId).getTile(null, 4, document).tagName).toBe('DIV');
        rerender(<MapContainer mapId="custom-map" showBasemap><span>Service overlay</span></MapContainer>);
        expect(mapTypeId).toBe('roadmap');
        expect(maps.Map).toHaveBeenCalledTimes(1);
    });

    it('limits zoom out to the India viewport', () => {
        const width = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(950);
        const height = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
        try {
            render(<MapContainer limitZoomToIndia />);
            expect(window.google.maps.Map.mock.calls[0][1].minZoom).toBe(4);
        } finally {
            width.mockRestore();
            height.mockRestore();
        }
    });

    it('shows a visible city marker even when the official polygon is missing', () => {
        const marker = jest.fn(() => ({ setMap: jest.fn() }));
        window.google.maps.Marker = marker;
        window.google.maps.Point = class Point {};
        window.google.maps.SymbolPath = { CIRCLE: 'circle' };
        const center = { lat: 9.9312, lng: 76.2673 };
        const props = { map: {}, areas: [{ id: 'city', name: 'Kochi', center, geometry: null }],
            routes: [], palette: { markerOutline: '#fff', cityOutline: '#135', label: '#123' } };
        const { rerender } = render(<ServicesMapLayers {...props} />);
        expect(marker).toHaveBeenCalledWith(expect.objectContaining({
            position: center, label: expect.objectContaining({ text: 'Kochi' }),
            icon: expect.objectContaining({ scale: 6, strokeColor: '#135' })
        }));
        rerender(<ServicesMapLayers {...props} showCityLabels={false} />);
        expect(marker.mock.lastCall[0]).toMatchObject({ position: center, icon: { scale: 6 } });
        expect(marker.mock.lastCall[0]).not.toHaveProperty('label');
        rerender(<ServicesMapLayers {...props} showCityLabels />);
        expect(marker.mock.lastCall[0].label.text).toBe('Kochi');
        rerender(<ServicesMapLayers {...props} showCityDots={false} />);
        expect(marker.mock.lastCall[0]).toMatchObject({ label: { text: 'Kochi' }, icon: { fillOpacity: 0, strokeOpacity: 0 } });
    });

    it('shows the customer address and link at the searched map point', () => {
        const maps = window.google.maps;
        maps.Marker = jest.fn(() => ({ addListener: () => ({ remove: jest.fn() }), setMap: jest.fn() }));
        maps.SymbolPath = { CIRCLE: 'circle' };
        maps.InfoWindow = jest.fn(({ content }) => ({ open: () => document.body.append(content), close: () => content.remove() }));
        const customer = { id: 'C/20', name: 'Customer name', address: { address: 'Map Avenue', place: 'Aluva' },
            position: { latitude: 10.233, longitude: 76.1946 } };
        const map = { panTo: jest.fn(), getZoom: () => 14 };
        render(<ServicesMapLayers map={map} areas={[]} routes={[]} customer={customer} palette={{ pin: '#912', markerOutline: '#fff' }} />);
        expect(maps.Marker.mock.calls[0][0].position).toEqual({ lat: 10.233, lng: 76.1946 });
        expect(screen.getByText('Map Avenue, Aluva').textContent).toBe('Map Avenue, Aluva');
        expect(screen.getByRole('link', { name: 'Open customer information' }).getAttribute('href')).toBe('/controller/customer/C%2F20/about');
    });

    it('labels each route stop and distinguishes start and end by color', () => {
        const maps = window.google.maps;
        maps.Marker = jest.fn(() => ({ setMap: jest.fn() }));
        maps.Point = class Point {};
        maps.SymbolPath = { CIRCLE: 'circle', FORWARD_CLOSED_ARROW: 'arrow' };
        maps.LatLngBounds = jest.fn(() => ({ extend: jest.fn(), isEmpty: () => true }));
        const travelStart = { latitude: 10.2, longitude: 76.2 };
        const travelEnd = { latitude: 10.4, longitude: 76.3 };
        const stops = [
            { position: travelStart, status: 'Travel start' },
            { position: { latitude: 10.3, longitude: 76.3 }, status: 'Travel end' },
            { position: travelStart, status: 'Travel start' },
            { position: travelEnd, status: 'Travel end' }
        ];
        render(<ServicesMapLayers map={{}} areas={[]} routes={[{ travelStart, travelEnd, technicianName: 'Worker', segments: [], stops }]}
            palette={{ routes: ['#135'], label: '#123', travelStart: '#173', travelEnd: '#922', markerOutline: '#fff' }} />);
        expect(maps.Marker.mock.calls.map(([options]) => [options.label.text, options.label.color, options.icon.path])).toEqual([
            ['Stop 1', '#123', 'circle'], ['Stop 2', '#123', 'circle'],
            ['Travel start', '#173', 'arrow'], ['Travel end', '#922', 'circle']
        ]);
    });

    it('inspects the count that colored the city or grid cell', async () => {
        const element = document.createElement('div');
        const point = { lat: () => 10.2, lng: () => 76.2 };
        const listeners = new Map();
        const map = {
            getDiv: () => element, getCenter: () => point,
            addListener(name, handler) {
                listeners.set(name, handler);
                return { remove: () => listeners.delete(name) };
            }
        };
        window.google.maps.Polygon = class Polygon {};
        window.google.maps.geometry = { poly: { containsLocation: () => true } };
        const bounds = { west: 76, east: 77, south: 10, north: 11 };
        const areas = [{ id: 'city', name: 'Kochi', bounds, geometry: {
            type: 'Polygon', coordinates: [[[76, 10], [77, 10], [77, 11], [76, 10]]]
        } }];
        const cityDensity = { view: 'city', cities: [{ cityId: 'city', mappedCount: 72, workloadTotal: 90 }], cells: [] };
        const { result, rerender } = renderHook(({ density }) => useDensityInspection(map, areas, density), {
            initialProps: { density: cityDensity }
        });
        act(() => listeners.get('mousemove')({ latLng: point }));
        await waitFor(() => expect(result.current).toMatchObject({ count: 72, grid: false, announce: false }));
        act(() => listeners.get('mouseout')());
        expect(result.current).toBeNull();

        rerender({ density: { ...cityDensity, view: 'grid', cells: [{ cityId: 'city', x: 76, y: 10, mappedCount: 7, bounds }] } });
        act(() => listeners.get('click')({ latLng: point }));
        expect(result.current).toMatchObject({ count: 7, grid: true, announce: true });
        fireEvent.keyDown(element, { key: 'Escape' });
        expect(result.current).toBeNull();
        fireEvent.keyDown(element, { key: 'Enter' });
        expect(result.current).toMatchObject({ count: 7, grid: true });
    });

    it('uses the existing density palette when switching from light to the OS dark scheme', () => {
        const { style } = document.documentElement;
        style.setProperty('--color-warning-light-200', '#fde68a');
        style.setProperty('--color-warning-dark-200', '#f6cf8e');
        style.setProperty('--color-primary-bg-hover', '#dceafe');
        style.setProperty('--status-purple-text', '#6d28d9');
        const { result, rerender } = renderHook(() => useServicesMapTheme());
        expect(result.current.scheme).toBe('LIGHT');
        expect(result.current.density[1]).toBe('#fde68a');
        expect(result.current.cityOutline).toBe('#6d28d9');
        expect(result.current.basemapStyles.find(item => item.featureType === 'water')?.stylers[0].color).toBe('#dceafe');

        mode = 'os-default';
        rerender();
        expect(result.current.scheme).toBe('DARK');
        expect(result.current.density[1]).toBe('#f6cf8e');
    });
});

