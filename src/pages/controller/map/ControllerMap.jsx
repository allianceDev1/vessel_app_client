import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useIsFetching, useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { TbAdjustmentsHorizontal, TbFilter, TbLoader, TbRoute, TbSearch } from 'react-icons/tb';
import moment from 'moment-timezone';
import { api } from '../../../api';
import { MapContainer } from '../../../components/modules/controller/map/MapContainer';
import { useGoogleMapsLoader } from '../../../hooks/useGoogleMapsLoader';
import { useMapBounds } from '../../../hooks/useMapBounds';
import { page } from '../../../redux/features/non_persisted/miniSystemSlice';
import { toStandardText } from '../../../utils/helpers/text-formatting';
import env from '../../../config/env';
import { ServicesMapLayers } from './ServicesMapLayers';
import { useServicesMapTheme } from './useServicesMapTheme';
import './controller-map.scss';

const DATE_FILTERS = [
    ['nextServiceDate', 'Next service date'], ['expiryDate', 'Package expiry date']
];
const INDIA_TIMEZONE = 'Asia/Kolkata';
const CITY_CENTER = { lat: 10.0241, lng: 76.3210 };
const GRID_MIN_ZOOM = 14;
const EMPTY = [];
const privateQuery = { meta: { persist: false } };
const labels = ['0', '1–9', '10–49', '50–199', '200+'];
const number = value => (value ?? 0).toLocaleString();
const PANELS = [
    { id: 'filters', label: 'Filters', Icon: TbFilter },
    { id: 'search', label: 'Search', Icon: TbSearch },
    { id: 'routes', label: 'Routes', Icon: TbRoute },
    { id: 'settings', label: 'Map settings', Icon: TbAdjustmentsHorizontal }
];

function routeDates({ from, to }) {
    if (!from || !to) return EMPTY;
    const start = moment.tz(from, 'YYYY-MM-DD', true, INDIA_TIMEZONE);
    const end = moment.tz(to, 'YYYY-MM-DD', true, INDIA_TIMEZONE);
    const days = end.diff(start, 'days') + 1;
    if (!(days > 0 && days <= 31)) return EMPTY;
    return Array.from({ length: days }, (_, index) => start.clone().add(index, 'day').format('YYYY-MM-DD'));
}

function formatTravelDuration(seconds) {
    const total = Math.round(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total % 3600 / 60);
    const remainder = total % 60;
    return [hours && hours + ' h', minutes && minutes + ' min', remainder && remainder + ' s'].filter(Boolean).join(' ') || '0 s';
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
                {DATE_FILTERS.map(([key, label]) => (
                    <fieldset key={key} className="services-map-range">
                        <legend>{label}</legend>
                        {['from', 'to'].map(part => (
                            <label className="services-map-field" key={part}>
                                <span>{part === 'from' ? 'From' : 'To'}</span>
                                <input type="date" value={draft[key]?.[part] ?? ''}
                                    min={part === 'to' ? draft[key]?.from : undefined}
                                    max={part === 'from' ? draft[key]?.to : undefined}
                                    onChange={event => setField(key, { ...draft[key], [part]: event.target.value })} />
                            </label>
                        ))}
                    </fieldset>
                ))}
                <div className="services-map-actions">
                    <button type="submit" className="services-map-primary">Apply filters</button>
                    <button type="button" onClick={() => { setDraft({}); onApply({}); }}>Clear</button>
                </div>
            </form>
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

function RoutePanel({ technicians, technician, onTechnician, routeSource, onRouteSource, dateRange, onDates, dates, query, routes, routeColors, onLoad, onClear }) {
    const travel = routeSource === 'travel';
    return (
        <section className="services-map-section services-map-route-panel">
            <label className="services-map-field">
                <span>Route source</span>
                <select value={routeSource} onChange={event => onRouteSource(event.target.value)}>
                    <option value="travel">Travel sessions</option>
                    <option value="work-stops">Work stops</option>
                </select>
            </label>
            <SelectField label="Route technician" value={technician} onChange={onTechnician} options={technicians} placeholder="All technicians" />
            <fieldset className="services-map-range">
                <legend>{travel ? 'Travel dates' : 'Visit dates'}</legend>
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
            {query.isFetching && <p role="status">Calculating road routes…</p>}
            {query.isError && <p role="alert">{query.error?.message || 'Could not load routes.'}</p>}
            {query.isSuccess && !routes.length && <p>{travel ? 'No ended travel sessions for these dates.' : 'No Completed or In Service visits for these dates.'}</p>}
            {routes.length > 0 && <ul className="services-map-route-list">
                {routes.map((route, index) => (
                    <li key={route.date + ':' + route.technicianId}>
                        <span className="services-map-swatch" style={{ background: routeColors[index % routeColors.length] }} />
                        <div>
                            <strong>{route.technicianName} · {route.date}</strong>
                            {travel ? <>
                                <span>{number(route.sessionCount)} travel {route.sessionCount === 1 ? 'session' : 'sessions'}</span>
                                <span>{route.recordedDistanceMeters === null ? 'Recorded distance unavailable' :
                                    (route.recordedDistanceMeters / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' km recorded'}</span>
                                <span>{route.recordedDurationSeconds === null ? 'Recorded duration unavailable' : formatTravelDuration(route.recordedDurationSeconds) + ' recorded travel time'}</span>
                                {(route.distanceSessionCount < route.sessionCount || route.durationSessionCount < route.sessionCount) &&
                                    <span>Some sessions have incomplete travel totals</span>}
                            </> : <>
                                <span>{number(route.stops.length)} stops{route.stops.some(stop => stop.status === 'In Service') && ' · In Service'}</span>
                                {route.distanceMeters !== null && <span>{(route.distanceMeters / 1000).toFixed(1)} km · {Math.ceil(route.durationSeconds / 60)} min estimated</span>}
                            </>}
                            {route.status === 'partial' && <span>Partial route estimate</span>}
                            {route.status === 'unavailable' && <span>Road estimate unavailable</span>}
                            {route.missingLocationCount > 0 && <span>{route.missingLocationCount} {travel ? 'sessions with missing locations' : 'visits without coordinates'}</span>}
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
    const { isLoaded, loadError } = useGoogleMapsLoader();
    const palette = useServicesMapTheme();
    const [map, setMap] = useState(null);
    const camera = useRef(null);
    const framedAreas = useRef(null);
    const [view, setView] = useState('density');
    const [panel, setPanel] = useState(null);
    const [showCityLabels, setShowCityLabels] = useState(true);
    const [showCityDots, setShowCityDots] = useState(true);
    const [showBasemap, setShowBasemap] = useState(true);
    const [city, setCity] = useState('');
    const [filters, setFilters] = useState({});
    const [customerId, setCustomerId] = useState('');
    const [customerFocus, setCustomerFocus] = useState(0);
    const [technician, setTechnician] = useState('');
    const [routeSource, setRouteSource] = useState('travel');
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
    const customerQuery = useQuery({
        ...privateQuery, queryKey: ['services-map', 'customer', customerId],
        queryFn: ({ signal }) => api.ssCv2Axios.get('/map/customers/' + encodeURIComponent(customerId), { signal }),
        enabled: Boolean(customerId), gcTime: 0, retry: false
    });
    const hasCustomerPosition = Boolean(customerQuery.data?.position);
    useEffect(() => {
        if (hasCustomerPosition) setPanel(open => open === 'search' ? null : open);
    }, [hasCustomerPosition, customerFocus]);
    const routeQuery = useInfiniteQuery({
        ...privateQuery, queryKey: ['services-map', 'routes', routeRequest],
        queryFn: ({ pageParam, signal }) => api.ssCv2Axios.post(routeRequest.source === 'travel' ? '/map/travel-routes' : '/map/routes', {
            dates: routeRequest.dates, technicianId: routeRequest.technician || undefined, cursor: pageParam
        }, { signal }),
        enabled: Boolean(routeRequest), initialPageParam: null, getNextPageParam: response => response.nextCursor ?? undefined,
        staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false
    });
    const routes = useMemo(() => routeQuery.data?.pages.flatMap(result => result.routes) ?? EMPTY, [routeQuery.data]);
    const { fetchNextPage, hasNextPage, isFetching, isSuccess } = routeQuery;
    const fetchingMapResources = useIsFetching({ queryKey: ['services-map'] });
    const loadingMapResources = fetchingMapResources > 0 || (!isLoaded && !loadError);

    useEffect(() => {
        if (view === 'routes' && isSuccess && hasNextPage && !isFetching) fetchNextPage();
    }, [view, isSuccess, hasNextPage, isFetching, fetchNextPage]);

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
        if (!map || framedAreas.current === displayedAreas) return;
        const bounds = new window.google.maps.LatLngBounds();
        for (const area of displayedAreas) {
            if (area.bounds) {
                bounds.extend({ lat: area.bounds.south, lng: area.bounds.west });
                bounds.extend({ lat: area.bounds.north, lng: area.bounds.east });
            }
            if (area.center) bounds.extend(area.center);
        }
        if (bounds.isEmpty()) return;
        framedAreas.current = displayedAreas;
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
            map.setCenter(bounds.getCenter());
            map.setZoom(10);
            return;
        }
        const listener = window.google.maps.event.addListenerOnce(map, 'idle', () => {
            if (map.getZoom() > 10) map.setZoom(10);
        });
        map.fitBounds(bounds, 48);
        return () => listener.remove();
    }, [map, displayedAreas]);

    const togglePanel = id => {
        setPanel(open => open === id ? null : id);
        if (id === 'filters') setView('density');
        if (id === 'routes') setView('routes');
    };

    const searchCustomer = id => {
        setCustomerId(id);
        if (id) setCustomerFocus(value => value + 1);
    };

    return (
        <div className="services-map-page">
            <div className="services-map-overlays">
                <div className="services-map-toolbar" role="group" aria-label="Services Map controls">
                    {PANELS.map(({ id, label, Icon }) => (
                        <button type="button" key={id} aria-expanded={panel === id}
                            aria-controls={panel === id ? 'services-map-panel' : undefined} onClick={() => togglePanel(id)}>
                            <Icon aria-hidden="true" />{label}{id === 'filters' && Object.keys(filters).length > 0 && ' (' + Object.keys(filters).length + ')'}
                        </button>
                    ))}
                </div>
                {panel && <aside id="services-map-panel" className="services-map-sidebar" aria-label={PANELS.find(item => item.id === panel)?.label}>
                    {panel === 'search' && <SearchCustomer query={customerQuery} customerId={customerId} onSearch={searchCustomer} />}
                    {panel === 'filters' && <>
                        <FilterForm options={areasQuery.data?.filters} value={filters} onApply={setFilters} />
                        {areasQuery.isLoading && <p className="services-map-notice" role="status">Loading service cities…</p>}
                        {(areasQuery.isError || densityQuery.isError) && <p className="services-map-notice" role="alert">{(areasQuery.error ?? densityQuery.error)?.message}</p>}
                        <CityList areas={areas} city={city} density={densityQuery.data} onSelect={setCity} fetching={densityQuery.isFetching} />
                    </>}
                    {panel === 'routes' && <>
                        <RoutePanel technicians={techniciansQuery.data ?? EMPTY} technician={technician} onTechnician={setTechnician}
                            dateRange={dateRange} dates={dates} onDates={setDateRange} query={routeQuery} routes={routes} routeColors={palette.routes}
                            routeSource={routeSource} onRouteSource={source => { setRouteSource(source); setRouteRequest(null); }}
                            onLoad={() => setRouteRequest({ technician, dates, source: routeSource, requestedAt: Date.now() })}
                            onClear={() => setRouteRequest(null)} />
                        {techniciansQuery.isError && <p className="services-map-notice" role="alert">Could not load the technician list.</p>}
                    </>}
                    {panel === 'settings' && <div className="services-map-settings">
                        <label className="services-map-label-toggle">
                            <input type="checkbox" checked={showCityLabels} onChange={event => setShowCityLabels(event.target.checked)} /> Show city labels
                        </label>
                        <label className="services-map-label-toggle">
                            <input type="checkbox" checked={showCityDots} onChange={event => setShowCityDots(event.target.checked)} /> Show city dots
                        </label>
                        <label className="services-map-label-toggle">
                            <input type="checkbox" checked={showBasemap} onChange={event => setShowBasemap(event.target.checked)} /> Show Google map
                        </label>
                    </div>}
                </aside>}
            </div>
            {loadingMapResources && <div className="services-map-loading" role="status" aria-label="Loading map resources"><TbLoader aria-hidden="true" /></div>}
            <section className="services-map-canvas" aria-label="Services map" aria-busy={loadingMapResources}>
                {loadError && <p className="services-map-unavailable" role="alert">{loadError}</p>}
                {isLoaded && <MapContainer key={palette.scheme} initialCenter={camera.current?.center ?? CITY_CENTER} initialZoom={camera.current?.zoom ?? 8}
                    mapId={env.GOOGLE_MAPS_MAP_ID} colorScheme={palette.scheme} styles={palette.basemapStyles} onMapReady={setMap}
                    backgroundColor={palette.markerOutline} showBasemap={showBasemap}
                    densityInspection={view === 'density' && hasVisibleBoundary} limitZoomToIndia>
                    <ServicesMapLayers map={map} areas={displayedAreas} density={view === 'density' ? densityQuery.data : undefined}
                        customer={customerQuery.data} customerFocus={customerFocus} routes={view === 'routes' ? routes : EMPTY}
                        palette={palette} showCityLabels={showCityLabels} showCityDots={showCityDots} />
                </MapContainer>}
                {isLoaded && view === 'density' && hasVisibleBoundary && <div className="services-map-legend">
                    <strong>{densityQuery.data?.view === 'grid' ? 'Customers per area' : 'Customers inside city boundary'}</strong>
                    <div>{labels.map((label, index) => <span key={label}><i className="services-map-swatch" style={{ background: palette.density[index] ?? undefined }} />{label}</span>)}</div>
                    <span>Hover or select a colored area for its count</span>
                </div>}
                {isLoaded && view === 'density' && displayedAreas.length > 0 && !hasVisibleBoundary && <div className="services-map-legend">
                    <strong>City locations</strong>
                    <span>Official city boundary data is unavailable.</span>
                </div>}
                {isLoaded && view === 'routes' && routes.length > 0 && <div className="services-map-legend">
                    <strong>Estimated road routes</strong>
                    <span>{routeSource === 'travel' ? 'First recorded travel start to last recorded travel end' : 'First to last recorded work stop'}</span>
                </div>}
            </section>
        </div>
    );
}

