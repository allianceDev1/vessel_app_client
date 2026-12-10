import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { TbExternalLink } from 'react-icons/tb';

const CUSTOMER_PIN_PATH = 'M 12,24 C 9,21 3,15 3,9 A 9,9 0 1 1 21,9 C 21,15 15,21 12,24 Z'
    + ' M 12,6 A 3,3 0 1 0 12,12 A 3,3 0 1 0 12,6 Z';

export function MapCustomerPin({ map, customer, palette }) {
    const [content] = useState(() => document.createElement('div'));

    useEffect(() => {
        if (!map || !customer?.position) return;
        const maps = window.google.maps;
        const { latitude: lat, longitude: lng } = customer.position;
        const position = { lat, lng };
        const marker = new maps.Marker({
            map, position, title: customer.name, zIndex: 2000,
            icon: {
                path: CUSTOMER_PIN_PATH, anchor: new maps.Point(12, 24), scale: 1.35,
                fillColor: palette.pin, fillOpacity: 1, strokeColor: palette.markerOutline, strokeWeight: 2
            }
        });
        const info = new maps.InfoWindow({ content, maxWidth: 280, headerDisabled: true, ariaLabel: customer.name });
        const open = () => info.open({ map, anchor: marker, shouldFocus: false });
        const markerClick = marker.addListener('click', open);
        const mapClick = map.addListener('click', () => info.close());
        const closeOnEscape = event => {
            if (event.key === 'Escape' && !event.defaultPrevented) info.close();
        };
        document.addEventListener('keydown', closeOnEscape);
        map.panTo(position);
        if (map.getZoom() < 14) map.setZoom(14);
        open();

        return () => {
            markerClick.remove();
            mapClick.remove();
            document.removeEventListener('keydown', closeOnEscape);
            info.close();
            marker.setMap(null);
        };
    }, [map, customer, palette, content]);

    if (!customer?.position) return null;
    const { address, place, post, land_mark, state, pin_code } = customer.address ?? {};
    const addressLine = [address, place, post, land_mark, state, pin_code].filter(Boolean).join(', ');

    return createPortal(
        <div className="services-map-customer-card">
            <div className="services-map-customer-identity">
                <strong>{customer.name}</strong>
                <span className="services-map-customer-id">Customer ID {customer.id}</span>
                <p>{addressLine || 'Address unavailable'}</p>
            </div>
            <Link className="services-map-customer-link" to={'/controller/customer/' + encodeURIComponent(customer.id) + '/about'}
                title="Open customer information" aria-label="Open customer information"><TbExternalLink aria-hidden="true" /></Link>
        </div>,
        content
    );
}

