import { useCallback, useEffect, useRef, useState } from 'react';

export function useServicesMapFullscreen() {
    const pageRef = useRef(null);
    const [nativeFullscreen, setNativeFullscreen] = useState(false);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        const syncFullscreen = () => setNativeFullscreen(document.fullscreenElement === pageRef.current);
        document.addEventListener('fullscreenchange', syncFullscreen);
        return () => document.removeEventListener('fullscreenchange', syncFullscreen);
    }, []);

    useEffect(() => {
        if (!expanded) return;
        const exitOnEscape = event => {
            if (event.key === 'Escape') setExpanded(false);
        };
        document.addEventListener('keydown', exitOnEscape);
        return () => document.removeEventListener('keydown', exitOnEscape);
    }, [expanded]);

    const toggleFullscreen = useCallback(async () => {
        const page = pageRef.current;
        if (!page) return;
        if (document.fullscreenElement === page) {
            await document.exitFullscreen().catch(() => {});
        } else if (expanded) {
            setExpanded(false);
        } else {
            try {
                await page.requestFullscreen();
            } catch {
                // Expand within the browser when native fullscreen is unavailable.
                setExpanded(true);
            }
        }
    }, [expanded]);

    return { pageRef, fullscreen: nativeFullscreen || expanded, toggleFullscreen };
}
