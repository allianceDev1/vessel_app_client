/**
 * Alliance Central Authentication — Drop-In Web Frontend Client (Plain JavaScript)
 * Copy this single file into TimeTrack Web, Sales Web, or Service Web (`src/auth/centralAuthClient.js`).
 *
 * Security guarantees:
 * 1. Refresh Token is NEVER stored in localStorage/JS — it lives exclusively in Central Auth's HttpOnly cookie (`alliance_rt`).
 * 2. 15-minute Access Token lives strictly in JS memory (`inMemoryAccessToken`).
 * 3. Single-flight `refreshPromise` lock prevents concurrent 401 requests from causing refresh-token reuse revocation.
 * 4. Supports Authorization Code + PKCE (S256) SSO, Axios interceptors, and native `fetch`.
 */

const DEVICE_ID_STORAGE_KEY = 'alliance_web_dvc_id';
const PKCE_VERIFIER_KEY = 'alliance_sso_pkce_verifier';
const OAUTH_STATE_KEY = 'alliance_sso_oauth_state';
const RETURN_TO_KEY = 'alliance_sso_return_to';

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function detectBrowserAndOs() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = 'Desktop';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return { browser, os };
}

function detectWebDeviceType() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    return 'tablet';
  }
  if (
    (typeof navigator !== 'undefined' && navigator.userAgentData?.mobile === true) ||
    /Mobi|iPhone|iPod|Android/i.test(ua)
  ) {
    return 'mobile';
  }
  return 'desktop';
}

export function getWebDeviceMetadata(appId = 'alliance-web-client') {
  let deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!deviceId || deviceId.length < 8) {
    deviceId = generateRandomId();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  }

  const { browser, os } = detectBrowserAndOs();
  return {
    device_id: deviceId,
    device_name: `${browser} on ${os}`,
    device_type: detectWebDeviceType(),
    platform: 'WEB',
    app_id: appId,
    browser_name: browser,
    os_name: os,
  };
}

export async function getEnhancedWebDeviceMetadata(appId = 'alliance-web-client') {
  const base = getWebDeviceMetadata(appId);
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.userAgentData &&
      typeof navigator.userAgentData.getHighEntropyValues === 'function'
    ) {
      const hints = await navigator.userAgentData.getHighEntropyValues([
        'model',
        'platform',
        'platformVersion',
      ]);
      if (typeof hints?.model === 'string' && hints.model.trim()) {
        base.device_model = hints.model.trim();
      }
      if (typeof hints?.platformVersion === 'string' && hints.platformVersion.trim()) {
        base.os_version = hints.platformVersion.trim();
      }
    }
  } catch {
    // Fallback gracefully to synchronous UA metadata
  }
  return base;
}

function inferAudienceFromClientId(clientId) {
  if (!clientId) return 'alliance-apis';
  if (clientId.startsWith('timetrack')) return 'timetrack';
  if (clientId.startsWith('sales')) return 'sales';
  if (clientId.startsWith('service')) return 'service';
  return 'alliance-apis';
}

/**
 * Creates a Central Auth client instance for a Web Frontend application.
 *
 * @param {Object} options
 * @param {string} options.authApiUrl    Central Auth Backend URL (e.g. 'https://auth.api.alliancewatersolutions.com')
 * @param {string} options.authPortalUrl Central Auth Login UI URL (e.g. 'https://auth.alliancewatersolutions.com')
 * @param {string} options.clientId      Registered SSO client_id ('timetrack-web' | 'sales-web' | 'service-web')
 * @param {string} [options.redirectUri] Exact registered callback URL (defaults to `${window.location.origin}/auth/callback`)
 * @param {string} [options.audience]    Target JWT audience ('timetrack' | 'sales' | 'service' | 'alliance-apis')
 */
export function createCentralAuthClient({
  authApiUrl,
  authPortalUrl,
  clientId,
  redirectUri,
  audience,
} = {}) {
  if (!authApiUrl || !authPortalUrl || !clientId) {
    throw new Error(
      'createCentralAuthClient requires authApiUrl, authPortalUrl, and clientId.'
    );
  }

  const cleanApiUrl = authApiUrl.replace(/\/+$/, '');
  const cleanPortalUrl = authPortalUrl.replace(/\/+$/, '');
  const resolvedAudience = audience || inferAudienceFromClientId(clientId);

  // Strictly in-memory token state (never saved to localStorage)
  let inMemoryAccessToken = null;
  let inMemoryCsrfToken = null;
  let inMemorySessionId = null;
  let refreshPromise = null;
  let ssoRedirectInFlight = false;
  const authListeners = new Set();

  function decodeJwtPayload(token) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return null;
      const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
      return JSON.parse(atob(base64));
    } catch {
      return null;
    }
  }

  function getRedirectUri() {
    if (redirectUri) return redirectUri;
    return `${window.location.origin}/auth/callback`;
  }

  function notifyListeners() {
    const isAuthenticated = Boolean(inMemoryAccessToken);
    authListeners.forEach((listener) => {
      try {
        listener({ isAuthenticated, accessToken: inMemoryAccessToken, sessionId: inMemorySessionId });
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  function setTokens({ accessToken = null, csrfToken = null, sessionId = null } = {}) {
    inMemoryAccessToken = accessToken || null;
    if (csrfToken) {
      inMemoryCsrfToken = csrfToken;
    }
    if (sessionId) {
      inMemorySessionId = sessionId;
    }
    notifyListeners();
  }

  function clearMemoryAuth() {
    inMemoryAccessToken = null;
    inMemorySessionId = null;
    inMemoryCsrfToken = null;
    notifyListeners();
  }

  // Web Locks serialize cookie writes across tabs on the canonical Vessel origin.
  function withSessionLock(action) {
    const locks = typeof navigator === 'undefined' ? null : navigator.locks;
    if (!locks) return action();
    return locks.request(`central-auth-session:${new URL(cleanApiUrl).origin}`, action);
  }

  async function fetchCsrfToken(forceRefresh = false) {
    if (inMemoryCsrfToken && !forceRefresh) {
      return inMemoryCsrfToken;
    }

    const res = await fetch(`${cleanApiUrl}/v1/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'X-Client-Platform': 'WEB',
      },
    });

    if (!res.ok) {
      throw new Error('Failed to initialize CSRF token from Central Auth');
    }

    const body = await res.json();
    const token = body?.data?.csrf_token || null;
    inMemoryCsrfToken = token;
    return token;
  }

  async function executeRefreshCall(csrfToken) {
    return fetch(`${cleanApiUrl}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Platform': 'WEB',
        'X-Auth-Token-Delivery': 'cookie',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      body: JSON.stringify({ audience: resolvedAudience }),
    });
  }

  /**
   * Silently exchanges the browser's HttpOnly `alliance_rt` cookie for a fresh 15-minute access_token.
   * Concurrent callers share the exact same in-flight promise to prevent refresh-token reuse race errors.
   */
  async function silentRefresh() {
    if (refreshPromise) {
      return refreshPromise;
    }

    refreshPromise = withSessionLock(async () => {
      try {
        let csrf = await fetchCsrfToken(true);
        let res = await executeRefreshCall(csrf);

        // If another tab rotated the CSRF cookie, resync once and retry
        if (res.status === 403) {
          csrf = await fetchCsrfToken(true);
          res = await executeRefreshCall(csrf);
        }

        // If another tab/origin just rotated the refresh cookie inside Central Auth's grace window,
        // wait briefly for the browser cookie jar to settle and retry once.
        if (res.status === 409) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          csrf = await fetchCsrfToken(true);
          res = await executeRefreshCall(csrf);
        }

        if (!res.ok) {
          clearMemoryAuth();
          return null;
        }

        const body = await res.json();
        const data = body?.data || {};
        setTokens({
          accessToken: data.access_token || null,
          csrfToken: data.csrf_token || null,
          sessionId: data.session?.session_id || null,
        });
        return inMemoryAccessToken;
      } catch {
        clearMemoryAuth();
        return null;
      }
    }).finally(() => { refreshPromise = null; });

    return refreshPromise;
  }

  /**
   * Call once when the React/Web app mounts (e.g. inside AuthProvider useEffect).
   * Restores the session after page reload (F5) without prompting for login.
   */
  async function initSession() {
    const token = await silentRefresh();
    return {
      authenticated: Boolean(token),
      accessToken: token,
    };
  }

  /**
   * Generates PKCE S256 verifier & challenge and redirects the browser to Central Auth SSO Portal.
   */
  async function startSsoLogin({ returnTo } = {}) {
    if (ssoRedirectInFlight) {
      return;
    }
    ssoRedirectInFlight = true;

    try {
      const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
      const codeVerifier = base64UrlEncode(verifierBytes);

      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(codeVerifier)
      );
      const codeChallenge = base64UrlEncode(digest);

      const stateBytes = crypto.getRandomValues(new Uint8Array(16));
      const state = base64UrlEncode(stateBytes);

      const targetReturnPath =
        returnTo ||
        `${window.location.pathname}${window.location.search}${window.location.hash}`;

      sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
      sessionStorage.setItem(OAUTH_STATE_KEY, state);
      if (targetReturnPath && !targetReturnPath.startsWith('/auth/callback')) {
        sessionStorage.setItem(RETURN_TO_KEY, targetReturnPath);
      }

      const authorizeUrl = new URL(`${cleanPortalUrl}/sso/authorize`);
      authorizeUrl.searchParams.set('client_id', clientId);
      authorizeUrl.searchParams.set('redirect_uri', getRedirectUri());
      authorizeUrl.searchParams.set('code_challenge', codeChallenge);
      authorizeUrl.searchParams.set('code_challenge_method', 'S256');
      authorizeUrl.searchParams.set('state', state);

      window.location.assign(authorizeUrl.toString());
    } catch (err) {
      ssoRedirectInFlight = false;
      throw err;
    }
  }

  /**
   * Call inside your `/auth/callback` route component to exchange `?code=...&state=...`
   * for an in-memory access_token and HttpOnly refresh cookie.
   */
  async function handleSsoCallback(searchString = window.location.search) {
    const params = new URLSearchParams(searchString);
    const code = params.get('code');
    const returnedState = params.get('state');

    const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
    const codeVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
    const returnTo = sessionStorage.getItem(RETURN_TO_KEY) || '/';

    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);

    if (!code || !codeVerifier) {
      throw new Error('Missing SSO authorization code or PKCE verifier.');
    }

    if (!expectedState || returnedState !== expectedState) {
      throw new Error('Invalid SSO state parameter. Please try signing in again.');
    }

    const res = await withSessionLock(async () => fetch(`${cleanApiUrl}/v1/auth/sso/token`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Platform': 'WEB',
        'X-Auth-Token-Delivery': 'cookie',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        code_verifier: codeVerifier,
        client_id: clientId,
        redirect_uri: getRedirectUri(),
        audience: resolvedAudience,
        device: await getEnhancedWebDeviceMetadata(clientId),
      }),
    }));

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        body?.error?.message || body?.message || 'SSO token exchange failed.';
      throw new Error(msg);
    }

    const data = body?.data || {};
    setTokens({
      accessToken: data.access_token || null,
      csrfToken: data.csrf_token || null,
      sessionId: data.session?.session_id || null,
    });

    // If audience differs from what the token actually carries (e.g., an older API release),
    // immediately refresh once to mint the requested audience token.
    const jwtClaims = decodeJwtPayload(inMemoryAccessToken);
    const tokenAudiences = Array.isArray(jwtClaims?.aud)
      ? jwtClaims.aud
      : jwtClaims?.aud
        ? [jwtClaims.aud]
        : [];
    const hasRequestedAudience = !audience || tokenAudiences.includes(resolvedAudience);

    if (
      !hasRequestedAudience &&
      inMemoryAccessToken
    ) {
      await silentRefresh();
    }

    return {
      worker: data.worker || null,
      session: data.session || null,
      accessToken: inMemoryAccessToken,
      returnTo,
    };
  }

  /**
   * Logs out the current browser device session on Central Auth, clears cookies & memory,
   * and optionally redirects back to SSO login.
   */
  async function logout({ redirectToLogin = true, returnTo = '/' } = {}) {
    await withSessionLock(async () => {
      const sendLogout = (csrf) => fetch(`${cleanApiUrl}/v1/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Client-Platform': 'WEB',
          'X-Auth-Token-Delivery': 'cookie',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({}),
      });
      let response = await sendLogout(await fetchCsrfToken(true));
      if (response.status === 403) response = await sendLogout(await fetchCsrfToken(true));
      if (!response.ok) throw new Error('Could not sign out. Please try again.');
      clearMemoryAuth();
    });
    if (redirectToLogin) await startSsoLogin({ returnTo });
  }

  /**
   * Attaches automatic Bearer token injection and 401 silent-refresh retry onto any Axios instance
   * (e.g. your Sales API, TimeTrack API, or Service API axios client).
   */
  function attachAxiosInterceptors(
    axiosInstance,
    { redirectOnAuthFailure = true } = {}
  ) {
    const reqInterceptorId = axiosInstance.interceptors.request.use(
      async (config) => {
        if (!inMemoryAccessToken) {
          await silentRefresh();
        }
        if (inMemoryAccessToken) {
          config.headers = config.headers || {};
          config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
        }
        return config;
      }
    );

    const resInterceptorId = axiosInstance.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error?.config;
        const status = error?.response?.status;

        if (status === 401 && originalRequest && !originalRequest._centralAuthRetried) {
          originalRequest._centralAuthRetried = true;
          const freshToken = await silentRefresh();

          if (freshToken) {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${freshToken}`;
            return axiosInstance(originalRequest);
          }

          if (redirectOnAuthFailure) {
            await startSsoLogin();
          }
        }

        return Promise.reject(error);
      }
    );

    return function detachInterceptors() {
      axiosInstance.interceptors.request.eject(reqInterceptorId);
      axiosInstance.interceptors.response.eject(resInterceptorId);
    };
  }

  /**
   * Native `fetch` wrapper with automatic Bearer token injection and 401 silent-refresh retry.
   */
  async function authFetch(url, options = {}, { redirectOnAuthFailure = true } = {}) {
    if (!inMemoryAccessToken) {
      await silentRefresh();
    }

    const buildHeaders = (token) => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    };

    let response = await fetch(url, {
      ...options,
      headers: buildHeaders(inMemoryAccessToken),
    });

    if (response.status === 401) {
      const freshToken = await silentRefresh();
      if (freshToken) {
        response = await fetch(url, {
          ...options,
          headers: buildHeaders(freshToken),
        });
      } else if (redirectOnAuthFailure) {
        await startSsoLogin();
      }
    }

    return response;
  }

  /**
   * Subscribe to auth token changes in React state if needed.
   * Returns an unsubscribe function.
   */
  function subscribe(listener) {
    authListeners.add(listener);
    return () => authListeners.delete(listener);
  }

  return {
    getAccessToken: () => inMemoryAccessToken,
    getSessionId: () => inMemorySessionId,
    isAuthenticated: () => Boolean(inMemoryAccessToken),
    initSession,
    silentRefresh,
    startSsoLogin,
    handleSsoCallback,
    logout,
    attachAxiosInterceptors,
    authFetch,
    subscribe,
  };
}
