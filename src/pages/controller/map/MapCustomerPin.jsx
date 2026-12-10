import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { TbArrowUpRight, TbX } from 'react-icons/tb';

export function MapCustomerPin({ map, customer, palette }) {
    const [content] = useState(() => document.createElement('div'));
    const popup = useRef(null);

    useEffect(() => {
        if (!map || !customer?.position) return;
        const maps = window.google.maps;
        const { latitude: lat, longitude: lng } = customer.position;
        const position = { lat, lng };
        const marker = new maps.Marker({
            map, position, title: customer.name, zIndex: 2000,
            icon: { path: maps.SymbolPath.CIRCLE, scale: 8, fillColor: palette.pin, fillOpacity: 1, strokeColor: palette.markerOutline, strokeWeight: 3 }
        });
        const info = new maps.InfoWindow({ content, maxWidth: 290, headerDisabled: true, ariaLabel: customer.name });
        popup.current = info;
        const open = () => info.open({ map, anchor: marker, shouldFocus: false });
        const click = marker.addListener('click', open);
        map.panTo(position);
        if (map.getZoom() < 14) map.setZoom(14);
        open();

        return () => {
            click.remove();
            info.close();
            marker.setMap(null);
            popup.current = null;
        };
    }, [map, customer, palette, content]);

    if (!customer?.position) return null;
    const { address, place, post, land_mark, state, pin_code } = customer.address;
    const addressLine = [address, place, post, land_mark, state, pin_code].filter(Boolean).join(', ');

    return createPortal(
        <div className="services-map-customer-popup">
            <div>
                <div className="services-map-customer-identity">
                    <strong>{customer.name}</strong>
                    <span>Customer ID {customer.id}</span>
                </div>
                <Link to={'/controller/customer/' + encodeURIComponent(customer.id) + '/about'}
                    title="Open customer information" aria-label="Open customer information"><TbArrowUpRight /></Link>
                <button type="button" title="Close" aria-label="Close customer information" onClick={() => popup.current?.close()}><TbX /></button>
            </div>
            <p>{addressLine || 'Address unavailable'}</p>
        </div>,
        content
    );
}

