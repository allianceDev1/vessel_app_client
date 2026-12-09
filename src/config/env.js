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
    }
}

export default env;

