import { useEffect, useState } from 'react';

const STORAGE_KEY = 'vessel.services-map.settings';
const DEFAULT_SETTINGS = {
    showCityLabels: true,
    showCityDots: true,
    showBasemap: true,
    highlightCityBoundaries: false
};

function readSettings() {
    try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
        return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, defaultValue]) => [
            key, typeof saved?.[key] === 'boolean' ? saved[key] : defaultValue
        ]));
    } catch {
        return DEFAULT_SETTINGS;
    }
}

export function useServicesMapSettings() {
    const [settings, setSettings] = useState(readSettings);

    useEffect(() => {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch {
            // The toggles still work when browser storage is unavailable.
        }
    }, [settings]);

    const setSetting = (key, value) => setSettings(previous => ({ ...previous, [key]: value }));
    return [settings, setSetting];
}
