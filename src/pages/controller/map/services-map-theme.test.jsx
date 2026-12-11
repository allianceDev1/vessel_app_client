import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useGoogleMapsLoader } from '../../../hooks/useGoogleMapsLoader';
import { MapContainer } from '../../../components/modules/controller/map/MapContainer';
import ControllerMap from './ControllerMap';
import { MapAreaSelection } from './MapAreaSelection';
import { ServicesMapLayers } from './ServicesMapLayers';
import { cityDensityLabels, getGridDensityBand } from './densityBands';
import { useDensityInspection } from './useDensityInspection';
import { useServicesMapSettings } from './useServicesMapSettings';
import { useServicesMapTheme } from './useServicesMapTheme';

const mockNavigate = jest.fn();
const mockSearchParams = jest.fn();

jest.mock('react-redux', () => ({
    useDispatch: () => jest.fn(),
    useSelector: jest.fn()
}));
jest.mock('react-router-dom', () => ({
    useNavigate: () => mockNavigate,
    useSearchParams: () => mockSearchParams(),
    Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });
jest.mock('../../../api', () => ({
    api: { ssCv2Axios: {
        get: async path => path === '/map/areas' ? { areas: [] } : [],
        post: async (_path, { zoom }) => ({ view: zoom ? 'grid' : 'city', cities: [], cells: [] })
    } }
}));
jest.mock('../../../hooks/useGoogleMapsLoader', () => ({ useGoogleMapsLoader: jest.fn() }));

describe('Services Map styling', () => {
    let mode;
    let originalMatchMedia;

    beforeEach(() => {
        mode = 'light';
        mockNavigate.mockClear();
        mockSearchParams.mockReturnValue([new URLSearchParams(), jest.fn()]);
        useGoogleMapsLoader.mockReturnValue({ isLoaded: false });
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
        window.localStorage.removeItem('vessel.services-map.settings');
        window.sessionStorage.removeItem('vessel.services-map.upcoming-selection');
    });

    it('passes the JavaScript Map ID and active scheme without inline styles', () => {
        render(<MapContainer mapId="custom-map" colorScheme="DARK" styles={[]} />);
        const [, options] = window.google.maps.Map.mock.calls[0];
        expect(options).toMatchObject({ mapId: 'custom-map', colorScheme: 'DARK', gestureHandling: 'greedy', zoomControl: true, fullscreenControl: true });
        expect(options).not.toHaveProperty('styles');
    });

    it('can disable Google fullscreen when the page provides its own control', () => {
        render(<MapContainer fullscreenControl={false} />);
        expect(window.google.maps.Map.mock.calls[0][1].fullscreenControl).toBe(false);
    });

    it('converts the dragged rectangle to map bounds regardless of drag direction', () => {
        window.google.maps.Point = class Point {
            constructor(x, y) { this.x = x; this.y = y; }
        };
        window.google.maps.OverlayView = class OverlayView {
            getProjection() {
                return { fromContainerPixelToLatLng: ({ x, y }) => ({ lng: () => 76 + x / 100, lat: () => 11 - y / 100 }) };
            }
            setMap(map) { if (map) this.draw(); else this.onRemove(); }
        };
        const onSelect = jest.fn();
        const map = { get: key => key === 'gestureHandling' ? 'cooperative' : true, setOptions: jest.fn() };
        const { container, rerender } = render(<MapAreaSelection map={map} active onSelect={onSelect} />);
        expect(map.setOptions).toHaveBeenCalledWith({ gestureHandling: 'none', draggable: false });
        const area = container.firstChild;
        area.setPointerCapture = jest.fn();
        area.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 200 });
        const pointer = (name, clientX, clientY) => fireEvent(area, Object.assign(new Event(name, { bubbles: true }), {
            clientX, clientY, pointerId: 1, button: 0, isPrimary: true
        }));
        pointer('pointerdown', 90, 100);
        pointer('pointerup', 30, 40);
        expect(onSelect).toHaveBeenCalledWith({ west: 76.2, east: 76.8, north: 10.8, south: 10.2 });
        rerender(<MapAreaSelection map={map} active={false} onSelect={onSelect} />);
        expect(map.setOptions).toHaveBeenLastCalledWith({ gestureHandling: 'cooperative', draggable: true });
    });

    it('keeps area selection at grid zoom and waits for confirmation before navigating', async () => {
        useGoogleMapsLoader.mockReturnValue({ isLoaded: true });
        let zoom = 14;
        const coordinate = (lat, lng) => ({ lat: () => lat, lng: () => lng });
        const listeners = new Set();
        const maps = window.google.maps;
        maps.Map.mockReturnValue({
            getBounds: () => ({ getNorthEast: () => coordinate(11, 77), getSouthWest: () => coordinate(10, 76) }),
            getZoom: () => zoom, getCenter: () => null, getMapTypeId: () => 'roadmap',
            addListener: (event, callback) => {
                if (event === 'idle') listeners.add(callback);
                return { remove: () => listeners.delete(callback) };
            },
            setOptions: jest.fn()
        });
        maps.event = { removeListener: listener => listener.remove() };
        maps.LatLngBounds = class { isEmpty() { return true; } };
        maps.Rectangle = jest.fn(() => ({ setMap: jest.fn() }));
        maps.Point = class { constructor(x, y) { this.x = x; this.y = y; } };
        maps.OverlayView = class {
            getProjection() { return { fromContainerPixelToLatLng: ({ x, y }) => coordinate(11 - y / 100, 76 + x / 100) }; }
            setMap(map) { if (map) this.draw(); else this.onRemove(); }
        };
        const client = new QueryClient();
        const { container, unmount } = render(<QueryClientProvider client={client}><ControllerMap /></QueryClientProvider>);
        await screen.findByText('Customers per area');
        expect(screen.getByText('10+')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Select area' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
        fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
        fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-10' } });
        fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
        await screen.findByRole('button', { name: 'Select area' });
        act(() => { zoom = 13; listeners.forEach(listener => listener()); });
        expect(screen.queryByRole('button', { name: 'Select area' })).toBeNull();
        expect(screen.queryByText('Customers per area')).toBeNull();
        act(() => { zoom = 14; listeners.forEach(listener => listener()); });
        fireEvent.click(await screen.findByRole('button', { name: 'Select area' }));
        const area = container.querySelector('.services-map-area-selector');
        area.setPointerCapture = jest.fn();
        area.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
        const pointer = (name, clientX, clientY) => fireEvent(area, Object.assign(new Event(name, { bubbles: true }), {
            clientX, clientY, pointerId: 1, button: 0, isPrimary: true
        }));
        pointer('pointerdown', 20, 20);
        pointer('pointerup', 80, 80);
        expect(mockNavigate).not.toHaveBeenCalled();
        expect(maps.Rectangle).toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'View upcoming services' }));
        const [path] = mockNavigate.mock.lastCall;
        const [pathname, search] = path.split('?');
        expect(pathname).toBe('/controller/upcoming');
        expect(Object.fromEntries(new URLSearchParams(search))).toMatchObject({ from_date: '2026-12-01', west: '76.2000000' });
        unmount();
        client.clear();
    });

    it('includes the map and interactive toolbar in native fullscreen', () => {
        const client = new QueryClient();
        const { container, unmount } = render(<QueryClientProvider client={client}><ControllerMap /></QueryClientProvider>);
        const page = container.querySelector('.services-map-page');
        let fullscreenElement = null;
        const changeFullscreen = element => {
            fullscreenElement = element;
            document.dispatchEvent(new Event('fullscreenchange'));
        };
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenElement });
        page.requestFullscreen = jest.fn(async () => changeFullscreen(page));
        document.exitFullscreen = jest.fn(async () => changeFullscreen(null));

        try {
            fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
            expect(document.fullscreenElement).toBe(page);
            expect(page.contains(screen.getByRole('region', { name: 'Services map' }))).toBe(true);
            for (const name of ['Filters', 'Search', 'Routes', 'Map settings']) {
                const button = screen.getByRole('button', { name });
                expect(page.contains(button)).toBe(true);
                fireEvent.click(button);
                expect(page.contains(screen.getByRole('complementary', { name }))).toBe(true);
            }
            fireEvent.click(screen.getByRole('button', { name: 'Exit fullscreen' }));
            expect(document.fullscreenElement).toBeNull();
            expect(screen.getByRole('complementary', { name: 'Map settings' })).toBeTruthy();
        } finally {
            delete document.fullscreenElement;
            delete document.exitFullscreen;
            unmount();
            client.clear();
        }
    });

    it('expands the map in the browser when fullscreen is denied and exits on Escape', async () => {
        const client = new QueryClient();
        const { container, unmount } = render(<QueryClientProvider client={client}><ControllerMap /></QueryClientProvider>);
        const page = container.querySelector('.services-map-page');
        page.requestFullscreen = jest.fn().mockRejectedValue(new Error('Fullscreen unavailable'));
        fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
        await screen.findByRole('button', { name: 'Exit fullscreen' });
        expect(page.classList.contains('services-map-page--fullscreen')).toBe(true);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(page.classList.contains('services-map-page--fullscreen')).toBe(false);
        unmount();
        client.clear();
    });

    it('opens map controls from shortcuts and keeps shortcuts out of text fields', async () => {
        const client = new QueryClient();
        const { unmount } = render(<QueryClientProvider client={client}><ControllerMap /></QueryClientProvider>);
        const press = (key, target = document) => fireEvent.keyDown(target, { key, shiftKey: true });
        press('F');
        expect(screen.getByRole('complementary', { name: 'Filters' })).toBeTruthy();
        press('S');
        expect(screen.getByRole('complementary', { name: 'Search' })).toBeTruthy();
        press('R', screen.getByLabelText('Customer ID'));
        expect(screen.queryByRole('complementary', { name: 'Routes' })).toBeNull();
        press('R');
        expect(screen.getByRole('complementary', { name: 'Routes' })).toBeTruthy();
        expect(screen.queryByText('Routes are under development.')).toBeNull();
        press('M');
        const shortcuts = within(screen.getByRole('region', { name: 'Keyboard shortcuts' }));
        expect(shortcuts.getAllByRole('definition').map(row => row.textContent)).toEqual(['Shift+F', 'Shift+S', 'Shift+R', 'Shift+M', 'Shift+X']);
        const cityLabels = screen.getByRole('switch', { name: 'Show city labels' });
        expect(cityLabels.getAttribute('aria-checked')).toBe('true');
        fireEvent.click(cityLabels);
        expect(cityLabels.getAttribute('aria-checked')).toBe('false');
        expect(JSON.parse(window.localStorage.getItem('vessel.services-map.settings')).showCityLabels).toBe(false);
        press('X');
        await screen.findByRole('button', { name: 'Exit fullscreen' });
        press('X');
        expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeTruthy();
        unmount();
        client.clear();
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

    it('uses the highest grid color band starting at 10 customers', () => {
        expect([0, 1, 2, 3, 4, 5, 9, 10, 15].map(getGridDensityBand)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    });

    it('highlights the city outline on request and keeps its density fill', () => {
        const layer = { addGeoJson: jest.fn(), setStyle: jest.fn(), setMap: jest.fn() };
        window.google.maps.Data = jest.fn(() => layer);
        const props = {
            map: {}, areas: [{ id: 'kochi', geometry: { type: 'Polygon', coordinates: [] } }], routes: [],
            density: { view: 'city', cities: [{ cityId: 'kochi', mappedCount: 72 }] },
            palette: { cityOutline: '#7531a3', density: [null, '#f6cf8e', '#efae54', '#dd862c', '#a95819'] }
        };
        const style = () => layer.setStyle.mock.lastCall[0]({ getProperty: () => 'kochi' });
        const { rerender } = render(<ServicesMapLayers {...props} />);
        expect(style()).toMatchObject({ strokeWeight: 1.5, strokeOpacity: 0.4, fillColor: '#f6cf8e', fillOpacity: 0.64 });
        rerender(<ServicesMapLayers {...props} highlightCityBoundaries />);
        expect(style()).toMatchObject({ strokeWeight: 3, strokeOpacity: 1, fillColor: '#f6cf8e', fillOpacity: 0.64 });
    });

    it('uses the highest city color band starting at 500 customers', () => {
        const layer = { addGeoJson: jest.fn(), setStyle: jest.fn(), setMap: jest.fn() };
        window.google.maps.Data = jest.fn(() => layer);
        const props = {
            map: {}, areas: [{ id: 'kochi', geometry: { type: 'Polygon', coordinates: [] } }], routes: [],
            palette: { density: [null, '#f6cf8e', '#efae54', '#dd862c', '#a95819'] }
        };
        const density = mappedCount => ({ view: 'city', cities: [{ cityId: 'kochi', mappedCount }] });
        const fillColor = () => layer.setStyle.mock.lastCall[0]({ getProperty: () => 'kochi' }).fillColor;
        const { rerender } = render(<ServicesMapLayers {...props} density={density(499)} />);
        expect(fillColor()).toBe('#dd862c');
        rerender(<ServicesMapLayers {...props} density={density(500)} />);
        expect(fillColor()).toBe('#a95819');
        expect(cityDensityLabels).toEqual(['0', '1–99', '100–249', '250–499', '500+']);
    });

    it('restores map settings on a fresh mount', () => {
        const { result, unmount } = renderHook(useServicesMapSettings);
        expect(result.current[0]).toEqual({
            showCityLabels: true, showCityDots: true, showBasemap: true, highlightCityBoundaries: false
        });
        act(() => {
            const [, setSetting] = result.current;
            setSetting('showCityLabels', false);
            setSetting('showCityDots', false);
            setSetting('showBasemap', false);
            setSetting('highlightCityBoundaries', true);
        });
        const saved = result.current[0];
        unmount();
        expect(renderHook(useServicesMapSettings).result.current[0]).toEqual(saved);
    });

    it('shows the customer identity, address and link at the searched map point', () => {
        const maps = window.google.maps;
        const markerEvents = {};
        const mapEvents = {};
        const listen = events => (name, callback) => {
            events[name] = callback;
            return { remove: () => delete events[name] };
        };
        maps.Marker = jest.fn(() => ({ addListener: listen(markerEvents), setMap: jest.fn() }));
        maps.Point = class { constructor(x, y) { this.x = x; this.y = y; } };
        maps.InfoWindow = jest.fn(({ content }) => ({ open: () => document.body.append(content), close: () => content.remove() }));
        const customer = { id: 'C/20', name: 'Customer name', address: { address: 'Map Avenue', place: 'Aluva' },
            position: { latitude: 10.233, longitude: 76.1946 } };
        const map = { panTo: jest.fn(), getZoom: () => 14, addListener: listen(mapEvents) };
        render(<ServicesMapLayers map={map} areas={[]} routes={[]} customer={customer} palette={{ pin: '#912', markerOutline: '#fff' }} />);
        expect(maps.Marker.mock.calls[0][0]).toMatchObject({
            position: { lat: 10.233, lng: 76.1946 },
            icon: { path: expect.stringMatching(/^M 12,24/), anchor: { x: 12, y: 24 } }
        });
        const identity = screen.getByText('Customer ID C/20').closest('.services-map-customer-identity');
        expect(screen.getByText('Customer name').closest('.services-map-customer-identity')).toBe(identity);
        expect(identity).not.toBeNull();
        expect(screen.getByText('Map Avenue, Aluva').textContent).toBe('Map Avenue, Aluva');
        expect(screen.getByRole('link', { name: 'Open customer information' }).getAttribute('href')).toBe('/controller/customer/C%2F20/about');
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByText('Customer name')).toBeNull();
        markerEvents.click();
        expect(screen.getByText('Customer name')).toBeTruthy();
        mapEvents.click();
        expect(screen.queryByText('Customer name')).toBeNull();
    });

    it('draws separate trips with hover details and one counted customer home', () => {
        const maps = window.google.maps;
        const listen = () => ({ remove: jest.fn() });
        const lineEvents = [];
        const info = { addListener: listen, setContent: jest.fn(), setPosition: jest.fn(), open: jest.fn(), close: jest.fn() };
        maps.InfoWindow = jest.fn(() => info);
        maps.Polyline = jest.fn(() => {
            const events = {};
            lineEvents.push(events);
            return { setMap: jest.fn(), addListener: (name, handler) => { events[name] = handler; return listen(); } };
        });
        maps.Marker = jest.fn(() => ({ setMap: jest.fn(), addListener: listen }));
        maps.Point = class Point {};
        maps.SymbolPath = { CIRCLE: 'circle', FORWARD_CLOSED_ARROW: 'arrow' };
        maps.LatLngBounds = jest.fn(() => ({ extend: jest.fn(), isEmpty: () => true }));
        maps.geometry = { encoding: { decodePath: jest.fn(code => code.split(',').map(value => ({ lat: () => Number(value), lng: () => 76.2 }))) } };
        const points = [10.1, 10.2, 10.3, 10.4].map(latitude => ({ latitude, longitude: 76.2 }));
        const customer = { id: 'C1', name: 'Customer One', place: 'Edappally', home: { latitude: 10.8, longitude: 76.4 } };
        const makeTrip = (id, start, end, extra) => ({ id, start, end, polyline: start.latitude + ',' + end.latitude, customer, distanceMeters: 1400,
            durationSeconds: 65, startedAt: '2026-12-10T04:45:00Z', endedAt: '2026-12-10T04:46:05Z', ...extra });
        const trips = [makeTrip('1', points[0], points[1]), makeTrip('2', points[2], points[3], { stopped: true })];
        render(<ServicesMapLayers map={{}} areas={[]} routes={[{ technicianId: 't1', date: '2026-12-10', technicianName: 'Worker', trips }]}
            palette={{ routes: ['#135'], label: '#123', travelStart: '#173', travelEnd: '#922', markerOutline: '#fff' }} />);
        expect(maps.Polyline.mock.calls.map(([options]) => options.path.map(point => point.lat))).toEqual([[10.1, 10.2], [10.3, 10.4]]);
        expect(maps.Marker.mock.calls.map(([options]) => options.label.text)).toEqual([
            'Travel 1 start', 'Travel 1 end', 'Travel 2 start', 'Travel 2 stopped', '2'
        ]);
        expect(maps.Marker.mock.lastCall[0].position).toEqual({ lat: 10.8, lng: 76.4 });
        lineEvents[0].mouseover({ latLng: points[0] });
        expect(info.setContent.mock.lastCall[0].textContent).toContain('WorkerDate: 2026-12-10Total time: 1 min 5 secRunning time: 10:15 AM – 10:16 AMDistance: 1.4 kmCustomer ID: C1Customer name: Customer OnePlace: Edappally');
        lineEvents[1].mouseover({ latLng: points[2] });
        expect(info.setContent.mock.lastCall[0].textContent).toContain('Status: Travel stopped');
        expect(info.open).toHaveBeenCalled();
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

