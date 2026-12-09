import Cookies from 'js-cookie';

const COOKIE_NAME = 'color_mode';
const SHARED_DOMAIN = 'alliancewatersolutions.com';
const DEFAULT_THEME = 'os-default';

export const getThemeCookie = () => {
    const theme = Cookies.get(COOKIE_NAME);
    return theme === 'dark' || theme === 'light' ? theme : DEFAULT_THEME;
};

export const setThemeCookie = (theme) => {
    const { hostname, protocol } = window.location;
    const secure = protocol === 'https:';
    const useSharedDomain = secure && (
        hostname === SHARED_DOMAIN || hostname.endsWith('.' + SHARED_DOMAIN)
    );
    const options = { path: '/', expires: 365, secure, sameSite: 'Lax' };

    if (useSharedDomain) {
        // An older host-only cookie can shadow the shared value on refresh.
        Cookies.remove(COOKIE_NAME, { path: '/', secure, sameSite: 'None' });
        Cookies.set(COOKIE_NAME, theme, {
            ...options,
            domain: SHARED_DOMAIN,
            sameSite: 'None',
        });
    } else {
        Cookies.set(COOKIE_NAME, theme, options);
    }
};
