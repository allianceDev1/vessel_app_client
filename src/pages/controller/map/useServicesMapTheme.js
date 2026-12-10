import { useMemo, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';

const schemeQuery = '(prefers-color-scheme: dark)';

function subscribeToScheme(notify) {
    const scheme = window.matchMedia(schemeQuery);
    scheme.addEventListener('change', notify);
    return () => scheme.removeEventListener('change', notify);
}

const systemUsesDark = () => window.matchMedia(schemeQuery).matches;

export function useServicesMapTheme() {
    const mode = useSelector(state => state.system.theme);
    const systemDark = useSyncExternalStore(subscribeToScheme, systemUsesDark);
    const dark = mode === 'dark' || (mode !== 'light' && systemDark);

    return useMemo(() => {
        const style = window.getComputedStyle(document.documentElement);
        const color = name => style.getPropertyValue(name).trim();
        const mode = dark ? 'dark' : 'light';
        const density = [null, ...[200, 400, 600, 700].map(step => color('--color-warning-' + mode + '-' + step))];
        return {
            scheme: dark ? 'DARK' : 'LIGHT',
            density,
            routes: ['--color-success', '--color-danger', '--status-purple-text', '--color-warning', '--text-primary'].map(color)
                .concat(['#1f77b4', '#17becf', '#e377c2', '#8c564b', '#bcbd22', '#7f7f7f']),
            label: color('--text-primary'),
            cityOutline: color('--status-purple-text'),
            pin: color('--color-danger'),
            travelStart: color('--color-success-text'),
            travelEnd: color('--color-danger-text'),
            markerOutline: color('--background'),
            basemapStyles: [
                { elementType: 'geometry', stylers: [{ color: color('--surface') }] },
                { elementType: 'labels.text.fill', stylers: [{ color: color('--text-secondary') }] },
                { elementType: 'labels.text.stroke', stylers: [{ color: color('--surface') }] },
                { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: color('--background') }] },
                { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: color('--border-light') }] },
                { featureType: 'water', elementType: 'geometry', stylers: [{ color: color('--color-primary-bg-hover') }] },
                { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
                { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] }
            ]
        };
    }, [dark]);
}

