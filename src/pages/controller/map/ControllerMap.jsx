import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useIsFetching, useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TbAdjustmentsHorizontal, TbFilter, TbLoader, TbMaximize, TbMinimize, TbRoute, TbSearch } from 'react-icons/tb';
import moment from 'moment-timezone';
import { api } from '../../../api';
import { MapContainer } from '../../../components/modules/controller/map/MapContainer';
import { useGoogleMapsLoader } from '../../../hooks/useGoogleMapsLoader';
import { useMapBounds } from '../../../hooks/useMapBounds';
import { page } from '../../../redux/features/non_persisted/miniSystemSlice';
import { toStandardText } from '../../../utils/helpers/text-formatting';
import env from '../../../config/env';
import { ServicesMapLayers } from './ServicesMapLayers';
import { technicianColorMap } from './technicianRouteColor';
import { MapAreaSelection } from './MapAreaSelection';
import { useServicesMapFullscreen } from './useServicesMapFullscreen';
import { useServicesMapSettings } from './useServicesMapSettings';
import { useServicesMapTheme } from './useServicesMapTheme';
import './controller-map.scss';

const SERVICE_TYPES = [{ id: 'SERVICE', name: 'Service' }, { id: 'RENEWAL', name: 'Renewal' }];
const MAP_RETURN_KEY = 'vessel.services-map.upcoming-selection';
const INDIA_TIMEZONE = 'Asia/Kolkata';
const CITY_CENTER = { lat: 10.0241, lng: 76.3210 };
const GRID_MIN_ZOOM = 14;
const EMPTY = [];
const privateQuery = { meta: { persist: false } };
const CITY_DENSITY_LABELS = ['0', '1–99', '100–499', '500–1,499', '1,500+'];
const GRID_DENSITY_LABELS = ['0', '1–9', '10–49', '50–149', '150+'];
const number = value => (value ?? 0).toLocaleString();
const PANELS = [
    { id: 'filters', label: 'Filters', key: 'F', Icon: TbFilter },
    { id: 'search', label: 'Search', key: 'S', Icon: TbSearch },
    { id: 'routes', label: 'Routes', key: 'R', Icon: TbRoute },
    { id: 'settings', label: 'Map settings', key: 'M', Icon: TbAdjustmentsHorizontal }
];
const FULLSCREEN_KEY = 'X';
const MAP_SHORTCUTS = [...PANELS, { id: 'fullscreen', label: 'Toggle fullscreen', key: FULLSCREEN_KEY }];
const MAP_SETTINGS = [
    ['showCityLabels', 'Show city labels'],
    ['showCityDots', 'Show city dots'],
    ['highlightCityBoundaries', 'Highlight city boundaries'],
    ['showBasemap', 'Show Google map']
];

function routeDates({ from, to }) {
    if (!from || !to) return EMPTY;
    const start = moment.tz(from, 'YYYY-MM-DD', true, INDIA_TIMEZONE);
    const end = moment.tz(to, 'YYYY-MM-DD', true, INDIA_TIMEZONE);
    const days = end.diff(start, 'days') + 1;
    if (!(days > 0 && days <= 31)) return EMPTY;
    return Array.from({ length: days }, (_, index) => start.clone().add(index, 'day').format('YYYY-MM-DD'));
}

function SelectField({ label, value, onChange, options, placeholder = 'All', disabled = false }) {
    return (
        <label className="services-map-field">
            <span>{label}</span>
            <select value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
                <option value="">{placeholder}</option>
                {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
        </label>
    );
}

function FilterForm({ options, value, onApply }) {
    const [draft, setDraft] = useState(value);
    const setField = (key, field) => setDraft(previous => ({ ...previous, [key]: field }));
    const codeOptions = values => (values ?? EMPTY).map(id => ({ id, name: toStandardText(id) }));
    const packages = (options?.packages ?? EMPTY).filter(pack => pack.productType === draft.productType);
    const submit = event => {
        event.preventDefault();
        onApply(Object.fromEntries(Object.entries(draft).filter(([, field]) =>
            typeof field === 'object' ? field.from || field.to : field)));
    };

    return (
        <section className="services-map-section">
            <form className="services-map-filter-form" onSubmit={submit}>
                <SelectField label="Product type" value={draft.productType ?? ''}
                    onChange={productType => setDraft(previous => ({ ...previous, productType, packageId: '' }))}
                    options={codeOptions(options?.productTypes)} />
                <SelectField label="Package" value={draft.packageId ?? ''} disabled={!draft.productType}
                    placeholder={draft.productType ? 'All' : 'Select a product type'} onChange={value => setField('packageId', value)} options={packages} />
                <SelectField label="Registration type" value={draft.registrationType ?? ''} onChange={value => setField('registrationType', value)} options={codeOptions(options?.registrationTypes)} />
                <SelectField label="Service type" value={draft.serviceType ?? ''} options={SERVICE_TYPES}
                    placeholder="Service and renewal" onChange={type => setField('serviceType', type)} />
                    <fieldset className="services-map-range">
                        <legend>Upcoming date range</legend>
                        {['from', 'to'].map(part => (
                            <label className="services-map-field" key={part}>
                                <span>{part === 'from' ? 'From' : 'To'}</span>
                                <input type="date" value={draft.upcomingDate?.[part] ?? ''}
                                    required={Boolean(draft.serviceType || draft.upcomingDate?.[part === 'from' ? 'to' : 'from'])}
                                    min={part === 'to' ? draft.upcomingDate?.from : undefined}
                                    max={part === 'from' ? draft.upcomingDate?.to : undefined}
                                    onChange={event => setField('upcomingDate', { ...draft.upcomingDate, [part]: event.target.value })} />
                            </label>
                        ))}
                    </fieldset>
                <div className="services-map-actions">
                    <button type="submit" className="services-map-primary">Apply filters</button>
                    <button type="button" onClick={() => { setDraft({}); onApply({}); }}>Clear</button>
                </div>
            </form>
        </section>
    );
}

function SearchCity({ areas, onSelect }) {
    const [input, setInput] = useState('');
    const term = input.trim().toLowerCase();
    const matches = term ? areas.filter(area => area.name.toLowerCase().includes(term)) : EMPTY;
    const selection = matches.length === 1 ? matches[0] : matches.find(area => area.name.toLowerCase() === term);

    return (
        <section className="services-map-section">
            <form className="services-map-search" onSubmit={event => {
                event.preventDefault();
                if (selection) onSelect(selection.id);
            }}>
                <label className="services-map-field">
                    <span>City name</span>
                    <input type="search" value={input} onChange={event => setInput(event.target.value)} placeholder="Find a service city" />
                </label>
                <button type="submit" className="services-map-primary" disabled={!selection}>Focus</button>
            </form>
            {matches.length > 0 && <ul className="services-map-cities">
                {matches.map(area => <li key={area.id}>
                    <button type="button" onClick={() => onSelect(area.id)}><span>{area.name}</span></button>
                </li>)}
            </ul>}
            {term && !matches.length && <p role="status">No matching service cities.</p>}
        </section>
    );
}

function SearchCustomer({ query, onSearch, customerId }) {
    const [input, setInput] = useState(customerId);
    return (
        <section className="services-map-section">
            <form className="services-map-search" onSubmit={event => { event.preventDefault(); onSearch(input.trim()); }}>
                <label className="services-map-field">
                    <span>Customer ID</span>
                    <input value={input} onChange={event => setInput(event.target.value)} maxLength={80} required placeholder="Enter exact ID" />
                </label>
                <button type="submit" className="services-map-primary" disabled={!input.trim()}>Find</button>
                {customerId && <button type="button" onClick={() => { onSearch(''); setInput(''); }}>Clear</button>}
            </form>
            {query.isFetching && <p role="status">Finding customer…</p>}
            {query.isError && <p role="alert">{query.error?.message ?? 'Unable to look up this customer.'}</p>}
            {query.data && !query.data.position && <p>No saved location for this customer.</p>}
        </section>
    );
}

function CityList({ areas, city, density, onSelect, fetching }) {
    const byCity = new Map(density?.cities?.map(row => [row.cityId, row]));
    const items = city ? areas.filter(area => area.id === city) : areas;
    return (
        <section className="services-map-section">
            <SelectField label="City" value={city} onChange={onSelect} options={areas} placeholder="All cities" />
            {fetching && <p className="services-map-subtle" role="status">Updating counts…</p>}
            <ul className="services-map-cities">
                {items.map(area => {
                    const row = byCity.get(area.id);
                    return (
                        <li key={area.id}>
                            <button type="button" onClick={() => onSelect(area.id)}>
                                <span>{area.name}</span>
                                {row && <strong>{number(row.workloadTotal)} workload</strong>}
                            </button>
                            <div>
                                {area.center && <span>{area.center.lat.toFixed(4)}, {area.center.lng.toFixed(4)}</span>}
                                {!area.geometry ? <span>Boundary unavailable</span> :
                                    row && <span>{number(row.mappedCount)} on map</span>}
                                {row?.outsideBoundaryCount > 0 && <span>{number(row.outsideBoundaryCount)} outside boundary</span>}
                                {row?.missingLocationCount > 0 && <span>{number(row.missingLocationCount)} unlocated</span>}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function RoutePanel({ technicians, technician, onTechnician, dateRange, onDates, dates, query, routes, routeColors, onLoad, onClear }) {
    const technicianColors = useMemo(() => technicianColorMap(routes, routeColors), [routes, routeColors]);
    return (
        <section className="services-map-section services-map-route-panel">
            <p className="services-map-subtle">Calculated start-to-end road route, not the exact path travelled.</p>
            <SelectField label="Route technician" value={technician} onChange={onTechnician} options={technicians} placeholder="All technicians" />
            <fieldset className="services-map-range">
                <legend>Travel dates</legend>
                <label className="services-map-field"><span>From date</span><input type="date" required value={dateRange.from}
                    onChange={event => {
                        const from = event.target.value;
                        onDates({ from, to: dateRange.to === dateRange.from || from > dateRange.to ? from : dateRange.to });
                    }} /></label>
                <label className="services-map-field"><span>To date</span><input type="date" required value={dateRange.to}
                    min={dateRange.from || undefined} onChange={event => onDates({ ...dateRange, to: event.target.value })} /></label>
            </fieldset>
            {dateRange.from && dateRange.to && !dates.length && <p role="alert">Select a date range of 1 to 31 days.</p>}

            <div className="services-map-actions">
                <button type="button" className="services-map-primary" onClick={onLoad} disabled={!dates.length || query.isFetching}>Show routes</button>
                <button type="button" onClick={onClear}>Clear routes</button>
            </div>
            {query.isFetching && <p role="status">Loading recorded trips…</p>}
            {query.isError && <p role="alert">{query.error?.message || 'Could not load routes.'}</p>}
            {query.isSuccess && !routes.length && <p>No ended travel sessions for these dates.</p>}
            {routes.length > 0 && <ul className="services-map-route-list">
                {routes.map(route => (
                    <li key={route.date + ':' + route.technicianId}>
                        <span className="services-map-swatch" style={{ background: technicianColors.get(route.technicianId) }} />
                        <div>
                            <strong>{route.technicianName} · {route.date}</strong>
                            <span>{number(route.trips.length)} {route.trips.length === 1 ? 'trip' : 'trips'}
                                {route.trips.some(trip => trip.stopped) && ' · includes stopped travel'}</span>
                        </div>
                    </li>
                ))}
            </ul>}
            {query.hasNextPage && <button type="button" disabled={query.isFetching} onClick={() => query.fetchNextPage()}>Load more routes</button>}
        </section>
    );
}

export default function ControllerMap() {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const customerId = searchParams.get('customer_id') ?? '';
    const [restored] = useState(() => {
        try { return JSON.parse(window.sessionStorage.getItem(MAP_RETURN_KEY)); }
        catch { return null; }
    });
    const { isLoaded, loadError } = useGoogleMapsLoader();
    const palette = useServicesMapTheme();
    const { pageRef, fullscreen, toggleFullscreen } = useServicesMapFullscreen();
    const [map, setMap] = useState(null);
    const camera = useRef(restored?.camera ?? null);
    const framedAreas = useRef(null);
    const restoreCamera = useRef(Boolean(restored?.camera));
    const [view, setView] = useState('density');
    const [panel, setPanel] = useState(() => customerId ? 'search' : null);
    const [mapSettings, setMapSetting] = useServicesMapSettings();
    const [city, setCity] = useState(restored?.city ?? '');
    const [cityFocus, setCityFocus] = useState(0);
    const [filters, setFilters] = useState(restored?.filters ?? {});
    const [selection, setSelection] = useState(restored?.selection ?? null);
    const [selectingArea, setSelectingArea] = useState(false);
    const hasUpcomingRange = Boolean(filters.upcomingDate?.from && filters.upcomingDate?.to);
    const [customerFocus, setCustomerFocus] = useState(0);
    const [technician, setTechnician] = useState('');
    const [dateRange, setDateRange] = useState(() => {
        const day = moment.tz(INDIA_TIMEZONE).format('YYYY-MM-DD');
        return { from: day, to: day };
    });
    const dates = useMemo(() => routeDates(dateRange), [dateRange]);
    const [routeRequest, setRouteRequest] = useState(null);
    const { debouncedBounds, zoom } = useMapBounds(map);
    const areasQuery = useQuery({
        ...privateQuery, queryKey: ['services-map', 'areas'],
        queryFn: ({ signal }) => api.ssCv2Axios.get('/map/areas', { signal }), staleTime: 60_000
    });
    const techniciansQuery = useQuery({
        ...privateQuery, queryKey: ['services-map', 'technicians'],
        queryFn: ({ signal }) => api.ssCv2Axios.get('/map/technicians', { signal }), staleTime: 60_000
    });
    const areas = areasQuery.data?.areas ?? EMPTY;
    const displayedAreas = useMemo(() => city ? areas.filter(area => area.id === city) : areas, [areas, city]);
    const hasVisibleBoundary = displayedAreas.some(area => area.geometry);
    const gridZoom = zoom >= GRID_MIN_ZOOM && debouncedBounds && debouncedBounds.west < debouncedBounds.east
        ? Math.min(16, Math.floor(zoom)) : 0;

    const densityQuery = useQuery({
        ...privateQuery, queryKey: ['services-map', 'density', city, filters, gridZoom, gridZoom ? debouncedBounds : null],
        queryFn: ({ signal }) => api.ssCv2Axios.post('/map/density', {
            cityIds: city ? [city] : undefined, filters, zoom: gridZoom, bounds: gridZoom ? debouncedBounds : undefined
        }, { signal }),
        enabled: areasQuery.isSuccess && view === 'density', placeholderData: keepPreviousData, staleTime: 25_000, gcTime: 60_000
    });
    const density = !gridZoom && densityQuery.data?.view === 'grid' ? undefined : densityQuery.data;
    const isGridDensity = density?.view === 'grid';
    const canSelectArea = Boolean(map && view === 'density' && hasUpcomingRange && isGridDensity);
    const densityLabels = isGridDensity ? GRID_DENSITY_LABELS : CITY_DENSITY_LABELS;
    const customerQuery = useQuery({
        ...privateQuery, queryKey: ['services-map', 'customer', customerId],
        queryFn: ({ signal }) => api.ssCv2Axios.get('/map/customers/' + encodeURIComponent(customerId), { signal }),
        enabled: Boolean(customerId), gcTime: 0, retry: false
    });
    const hasCustomerPosition = Boolean(customerQuery.data?.position);
    const prioritizeCustomer = Boolean(customerId && cityFocus === 0 && (customerQuery.isPending || hasCustomerPosition));
    useEffect(() => {
        if (hasCustomerPosition) setPanel(open => open === 'search' ? null : open);
    }, [hasCustomerPosition, customerFocus]);
    const routeQuery = useInfiniteQuery({
        ...privateQuery, queryKey: ['services-map', 'routes', routeRequest],
        queryFn: ({ pageParam, signal }) => api.ssCv2Axios.post('/map/travel-routes', {
            dates: routeRequest.dates, technicianId: routeRequest.technician || undefined, cursor: pageParam
        }, { signal }),
        enabled: Boolean(routeRequest), initialPageParam: null, getNextPageParam: response => response.nextCursor ?? undefined,
        staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false
    });
    const routes = useMemo(() => routeQuery.data?.pages.flatMap(result => result.routes) ?? EMPTY, [routeQuery.data]);
    const routeLegend = useMemo(() => {
        const colors = technicianColorMap(routes, palette.routes);
        return new Map(routes.map(route => [route.technicianId, { name: route.technicianName, color: colors.get(route.technicianId) }]));
    }, [routes, palette.routes]);
    const { fetchNextPage, hasNextPage, isFetching, isSuccess } = routeQuery;
    const fetchingMapResources = useIsFetching({ queryKey: ['services-map'] });
    const loadingMapResources = fetchingMapResources > 0 || (!isLoaded && !loadError);

    useEffect(() => {
        if (view === 'routes' && isSuccess && hasNextPage && !isFetching) fetchNextPage();
    }, [view, isSuccess, hasNextPage, isFetching, fetchNextPage]);

    useEffect(() => {
        if (!canSelectArea) setSelectingArea(false);
    }, [canSelectArea]);

    useEffect(() => {
        dispatch(page.config({ title: 'Services Map', note: 'Customer coverage and technician work routes', unsetPageContainer: true }));
    }, [dispatch]);

    useEffect(() => {
        if (!map) return;
        const listener = map.addListener('idle', () => {
            const center = map.getCenter();
            if (center) camera.current = { center: center.toJSON(), zoom: map.getZoom() };
        });
        return () => listener.remove();
    }, [map]);

    useEffect(() => {
        if (!map || prioritizeCustomer || (framedAreas.current?.areas === displayedAreas && framedAreas.current.focus === cityFocus)) return;
        if (restoreCamera.current && areasQuery.isSuccess) {
            restoreCamera.current = false;
            framedAreas.current = { areas: displayedAreas, focus: cityFocus };
            return;
        }
        const bounds = new window.google.maps.LatLngBounds();
        for (const area of displayedAreas) {
            if (area.bounds) {
                bounds.extend({ lat: area.bounds.south, lng: area.bounds.west });
                bounds.extend({ lat: area.bounds.north, lng: area.bounds.east });
            } else if (area.center) bounds.extend(area.center);
        }
        if (bounds.isEmpty()) return;
        framedAreas.current = { areas: displayedAreas, focus: cityFocus };
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
            map.setCenter(bounds.getCenter());
            map.setZoom(10);
            return;
        }
        const listener = window.google.maps.event.addListenerOnce(map, 'idle', () => {
            const maxZoom = city ? GRID_MIN_ZOOM - 1 : 10;
            if (map.getZoom() > maxZoom) map.setZoom(maxZoom);
        });
        map.fitBounds(bounds, 48);
        return () => listener.remove();
    }, [map, city, displayedAreas, cityFocus, areasQuery.isSuccess, prioritizeCustomer]);

    useEffect(() => {
        try { window.sessionStorage.removeItem(MAP_RETURN_KEY); }
        catch { /* The map still works without session storage. */ }
    }, []);

    const openUpcoming = bounds => {
        const { from, to } = filters.upcomingDate;
        const params = new URLSearchParams({ fl: 'Yes', view_type: 'product', from_date: from, end_date: to });
        for (const [key, value] of Object.entries(bounds)) params.set(key, value.toFixed(7));
        for (const [key, value] of Object.entries({ city_id: city, product_type: filters.productType,
            package_id: filters.packageId, service_type: filters.serviceType, registration_type: filters.registrationType })) {
            if (value) params.set(key, value);
        }
        try { window.sessionStorage.setItem(MAP_RETURN_KEY, JSON.stringify({ camera: camera.current, city, filters, selection: bounds })); }
        catch { /* Navigation still works without session storage. */ }
        navigate('/controller/upcoming?' + params);
    };

    const selectCity = id => {
        setSelection(null);
        setSelectingArea(false);
        setCity(id);
        setCityFocus(value => value + 1);
        setView('density');
    };

    const togglePanel = useCallback(id => {
        setSelectingArea(false);
        setPanel(open => open === id ? null : id);
        if (id === 'filters') setView('density');
        if (id === 'routes') setView('routes');
    }, []);

    useEffect(() => {
        const handleShortcut = event => {
            if (event.defaultPrevented || event.repeat || event.isComposing || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.target?.isContentEditable || event.target?.closest?.('input, textarea, select, [role="textbox"], [role="combobox"]')) return;
            const key = event.key.toUpperCase();
            const destination = PANELS.find(item => item.key === key);
            if (!destination && key !== FULLSCREEN_KEY) return;
            event.preventDefault();
            if (destination) togglePanel(destination.id);
            else toggleFullscreen();
        };
        document.addEventListener('keydown', handleShortcut);
        return () => document.removeEventListener('keydown', handleShortcut);
    }, [togglePanel, toggleFullscreen]);

    const searchCustomer = id => {
        if (id !== customerId) {
            const params = new URLSearchParams(searchParams);
            if (id) params.set('customer_id', id);
            else params.delete('customer_id');
            setSearchParams(params, { replace: true });
        }
        if (id) setCustomerFocus(value => value + 1);
    };

    return (
        <div ref={pageRef} className={fullscreen ? 'services-map-page services-map-page--fullscreen' : 'services-map-page'}>
            <div className="services-map-overlays">
                <div className="services-map-toolbar" role="group" aria-label="Services Map controls">
                    {PANELS.map(({ id, label, key, Icon }) => (
                        <button type="button" key={id} aria-expanded={panel === id}
                            title={label + ' (Shift+' + key + ')'} aria-keyshortcuts={'Shift+' + key}
                            aria-controls={panel === id ? 'services-map-panel' : undefined} onClick={() => togglePanel(id)}>
                            <Icon aria-hidden="true" />{label}{id === 'filters' && Object.keys(filters).length > 0 && ' (' + Object.keys(filters).length + ')'}
                        </button>
                    ))}
                    <button type="button" onClick={toggleFullscreen} aria-keyshortcuts={'Shift+' + FULLSCREEN_KEY}
                        title={(fullscreen ? 'Exit fullscreen' : 'Fullscreen') + ' (Shift+' + FULLSCREEN_KEY + ')'}>
                        {fullscreen ? <TbMinimize aria-hidden="true" /> : <TbMaximize aria-hidden="true" />}
                        {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    </button>
                    {canSelectArea && <button type="button" aria-pressed={selectingArea} onClick={() => {
                        setPanel(null);
                        setSelectingArea(active => !active);
                    }}>{selectingArea ? 'Cancel area selection' : 'Select area'}</button>}
                    {canSelectArea && selection && !selectingArea && <>
                        <button type="button" className="services-map-primary" onClick={() => openUpcoming(selection)}>View upcoming services</button>
                        <button type="button" onClick={() => setSelection(null)}>Clear selection</button>
                    </>}
                </div>
                {canSelectArea && selectingArea && <p className="services-map-area-instruction" role="status">Drag a rectangle on the map.</p>}
                {panel && <aside id="services-map-panel" className="services-map-sidebar" aria-label={PANELS.find(item => item.id === panel)?.label}>
                    {panel === 'search' && <>
                        <SearchCity areas={areas} onSelect={id => { selectCity(id); setPanel(null); }} />
                        <SearchCustomer key={customerId} query={customerQuery} customerId={customerId} onSearch={searchCustomer} />
                    </>}
                    {panel === 'filters' && <>
                        <FilterForm options={areasQuery.data?.filters} value={filters} onApply={value => {
                            setFilters(value);
                            setSelection(null);
                            setSelectingArea(false);
                        }} />
                        {areasQuery.isLoading && <p className="services-map-notice" role="status">Loading service cities…</p>}
                        {(areasQuery.isError || densityQuery.isError) && <p className="services-map-notice" role="alert">{(areasQuery.error ?? densityQuery.error)?.message}</p>}
                        <CityList areas={areas} city={city} density={densityQuery.data} onSelect={selectCity} fetching={densityQuery.isFetching} />
                    </>}
                    {panel === 'routes' && <>
                        <RoutePanel technicians={techniciansQuery.data ?? EMPTY} technician={technician} onTechnician={setTechnician}
                            dateRange={dateRange} dates={dates} onDates={setDateRange} query={routeQuery} routes={routes} routeColors={palette.routes}
                            onLoad={() => setRouteRequest({ technician, dates, requestedAt: Date.now() })}
                            onClear={() => setRouteRequest(null)} />
                        {techniciansQuery.isError && <p className="services-map-notice" role="alert">Could not load the technician list.</p>}
                    </>}
                    {panel === 'settings' && <div className="services-map-settings">
                        {MAP_SETTINGS.map(([key, label]) => (
                            <button key={key} type="button" className="services-map-switch" role="switch" aria-checked={mapSettings[key]}
                                onClick={() => setMapSetting(key, !mapSettings[key])}>
                                {label}<span className="services-map-switch-track" aria-hidden="true" />
                            </button>
                        ))}
                        <section className="services-map-shortcuts" aria-labelledby="services-map-shortcuts-heading">
                            <h2 id="services-map-shortcuts-heading">Keyboard shortcuts</h2>
                            <dl>
                                {MAP_SHORTCUTS.map(({ id, label, key }) => (
                                    <div key={id}>
                                        <dt>{label}</dt>
                                        <dd><kbd>Shift+{key}</kbd></dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    </div>}
                </aside>}
            </div>
            {loadingMapResources && <div className="services-map-loading" role="status" aria-label="Loading map resources"><TbLoader aria-hidden="true" /></div>}
            <section className="services-map-canvas" aria-label="Services map" aria-busy={loadingMapResources}>
                {loadError && <p className="services-map-unavailable" role="alert">{loadError}</p>}
                {isLoaded && <MapContainer key={palette.scheme} initialCenter={camera.current?.center ?? CITY_CENTER} initialZoom={camera.current?.zoom ?? 8}
                    mapId={env.GOOGLE_MAPS_MAP_ID} colorScheme={palette.scheme} styles={palette.basemapStyles} onMapReady={setMap}
                    backgroundColor={palette.markerOutline} showBasemap={mapSettings.showBasemap}
                    densityInspection={view === 'density' && (hasVisibleBoundary || isGridDensity)} limitZoomToIndia fullscreenControl={false}>
                    <ServicesMapLayers map={map} areas={displayedAreas} density={view === 'density' ? density : undefined}
                        customer={customerQuery.data} customerFocus={customerFocus} routes={view === 'routes' ? routes : EMPTY}
                        palette={palette} showCityLabels={mapSettings.showCityLabels} showCityDots={mapSettings.showCityDots}
                        highlightCityBoundaries={mapSettings.highlightCityBoundaries} />
                    <MapAreaSelection map={map} active={selectingArea && canSelectArea}
                        selection={canSelectArea ? selection : null} color={palette.cityOutline} onSelect={bounds => {
                            setSelection(bounds);
                            setSelectingArea(false);
                        }} />
                </MapContainer>}
                {isLoaded && view === 'density' && (hasVisibleBoundary || isGridDensity) && <div className="services-map-legend">
                    <strong>{isGridDensity ? 'Customers per area' : 'Customers inside city boundary'}</strong>
                    <div>{densityLabels.map((label, index) => <span key={label}><i className="services-map-swatch" style={{ background: palette.density[index] ?? undefined }} />{label}</span>)}</div>
                    <span>Hover or select a colored area for its count</span>
                </div>}
                {isLoaded && view === 'density' && displayedAreas.length > 0 && !hasVisibleBoundary && !isGridDensity && <div className="services-map-legend">
                    <strong>City locations</strong>
                    <span>Official city boundary data is unavailable.</span>
                </div>}
                {isLoaded && view === 'routes' && routes.length > 0 && <div className="services-map-legend">
                    <strong>Calculated technician routes</strong>
                    <div>{[...routeLegend].map(([id, item]) => <span key={id}><i className="services-map-swatch" style={{ background: item.color }} />{item.name}</span>)}</div>
                    <span>Hover or select a route for details · ▶ start · ● end · ⌂ customer</span>
                </div>}
            </section>
        </div>
    );
}

