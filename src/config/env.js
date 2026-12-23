const localAuth = ['localhost', '127.0.0.1'].includes(window.location.hostname);

const env = {
    PROJECT_STAGE: process.env.REACT_APP_PROJECT_STAGE,
    BASE_URL: process.env.REACT_APP_BASE_APP_URL,
    REDIRECT_URL: process.env.REACT_APP_TIMETRACK_APP_URL,
    API: {
        TIMETRACK: process.env.REACT_APP_API_TIMETRACK_SERVER,
        CONTROLNEX: process.env.REACT_APP_API_CONTROLNEX_SERVER,
        VESSEL: process.env.REACT_APP_API_VESSEL_SERVER,
        FINANCE: process.env.REACT_APP_API_FINANCE
    },
    GOOGLE_MAPS_API_KEY: process.env.REACT_APP_GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '',
    GOOGLE_MAPS_MAP_ID: process.env.REACT_APP_GOOGLE_MAPS_MAP_ID?.trim() || '',
    APP_SETTINGS: {
        TECH_LOCATION_ACCESS: process.env.REACT_APP_SETTINGS_LOCATION_ACCESS,
    },
    CENTRAL_AUTH: {
        API_URL: process.env.REACT_APP_CENTRAL_AUTH_API_URL ||
            (localAuth ? 'http://localhost:8080' : 'https://auth.api.alliancewatersolutions.com'),
        PORTAL_URL: process.env.REACT_APP_CENTRAL_AUTH_PORTAL_URL || process.env.REACT_APP_CENTRAL_AUTH_CLIENT_URL ||
            (localAuth ? 'http://localhost:5174' : 'https://auth.alliancewatersolutions.com'),
        CLIENT_ID: process.env.REACT_APP_SSO_CLIENT_ID || 'service-web',
        CALLBACK_URL: process.env.REACT_APP_SSO_CALLBACK_URL || '',
        AUDIENCE: process.env.REACT_APP_SSO_AUDIENCE || 'alliance-apis',
    },
}

export default env;

