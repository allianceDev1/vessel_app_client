import { useEffect, useRef } from 'react';
import { centralAuth } from '../../../auth/centralAuth';

const ROTATE_INTERVAL_MS = 13 * 60 * 1000; // 13 minutes (for 15m Central Auth RS256 access token)
const EXPIRY_BUFFER_MS = 2 * 60 * 1000;   // 2 minute buffer before 15m expiry

const shouldRotateToken = (lastRotatedAt) => {
    const token = centralAuth.getAccessToken();
    if (!token) return true;

    try {
        const part = token.split('.')[1];
        const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
        const payload = JSON.parse(atob(base64));
        if (payload?.exp) {
            return payload.exp * 1000 - Date.now() <= EXPIRY_BUFFER_MS;
        }
    } catch {
        // If token is not a decodable JWT, fall back to elapsed time check
    }

    return Date.now() - lastRotatedAt >= ROTATE_INTERVAL_MS;
};

const RotateToken = () => {
    const lastRotatedAtRef = useRef(Date.now());

    useEffect(() => {
        const rotate = () => {
            centralAuth.silentRefresh()
                .then((token) => {
                    if (token) {
                        lastRotatedAtRef.current = Date.now();
                    }
                })
                .catch(() => {});
        };

        const checkAndRotate = () => {
            if (document.visibilityState === 'visible' && shouldRotateToken(lastRotatedAtRef.current)) {
                rotate();
            }
        };

        checkAndRotate();

        const interval = setInterval(rotate, ROTATE_INTERVAL_MS);

        document.addEventListener('visibilitychange', checkAndRotate);
        window.addEventListener('focus', checkAndRotate);
        window.addEventListener('online', checkAndRotate);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', checkAndRotate);
            window.removeEventListener('focus', checkAndRotate);
            window.removeEventListener('online', checkAndRotate);
        };
    }, []);

    return null;
}

export default RotateToken
