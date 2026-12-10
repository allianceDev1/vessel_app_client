import React, { useState } from 'react'
import './about-customer.scss'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { IconCurrentLocation } from '@tabler/icons-react'
import { api } from '../../../../api'
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid'
import ErrorState from '../../../UI_Primitives/ui-states/ErrorState'
import { TbEye, TbEyeOff, TbMoodSpark } from 'react-icons/tb'
import { geoPointToLatLng } from '../../../../utils/map.utils'
import Badge from '../../../UI_Primitives/badge/Badge'

const AboutCustomer = () => {
    const { customer_id } = useParams();
    // Only one contact number is visible at a time (privacy)
    const [visibleNumber, setVisibleNumber] = useState(null)

    const { data, isLoading, error } = useQuery({
        queryKey: ['customer_profile', customer_id],
        queryFn: async () => {
            const data = await api.cnAv1Axios(`/customer/${customer_id}/profile`)
            return data;
        },
        staleTime: 60_000
    })

    const mapPosition = geoPointToLatLng(data?.address?.map_position)
    const coordinates = mapPosition ? `${mapPosition.lat}, ${mapPosition.lng}` : null
    const googleMapsLink = mapPosition
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mapPosition.lat},${mapPosition.lng}`)}`
        : null
    const servicesMapLink = '/controller/map?' + new URLSearchParams({ customer_id })

    const renderNumberItem = (key, label, value) => {
        const hasValue = Boolean(value)
        const isVisible = visibleNumber === key
        return (
            <div className="item">
                <p className='label'>{label}</p>
                <div>
                    <p className='text-value'>
                        {!hasValue ? 'Not available' : isVisible ? value : '••••••••••'}
                    </p>
                    {hasValue && (
                        <span className='right-icon' style={{ cursor: 'pointer' }}
                            title={isVisible ? 'Hide number' : 'Show number'}
                            onClick={() => setVisibleNumber(isVisible ? null : key)}>
                            {isVisible ? <TbEyeOff /> : <TbEye />}
                        </span>
                    )}
                </div>
            </div>
        )
    }

    if (isLoading) {
        return <div>
            <SkeletonGrid rows={4} columns={3} height={'60px'} gap={'10px'} responsive={{
                md: { rows: 6, columns: 2 },
                sm: { rows: 8, columns: 1 },
            }} />
            <SkeletonGrid rows={3} columns={3} height={'60px'} gap={'10px'} style={{ marginTop: '30px' }} responsive={{
                md: { rows: 4, columns: 2 },
                sm: { rows: 5, columns: 1 },
            }} />
        </div>
    }

    if (error) {
        return <div>
            <ErrorState
                icon={<TbMoodSpark />}
                title={'Data fetching Failed'}
                message={error?.message}
                hight='400px'
            />
        </div>
    }

    return (
        <div className="controller-about-customer-container">
            <div className="reg-content">
                <div className="list">
                    <div className="item">
                        <p className='label'>Customer Name</p>
                        <div>
                            <p className='text-value'>{data?.customer_name}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Address, Place</p>
                        <div>
                            <p className='text-value'>{data?.address?.address}, {data?.address?.place}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Post , Pin code</p>
                        <div>
                            <p className='text-value'>{data?.address?.post}, {data?.address?.pin_code}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Landmark</p>
                        <div>
                            <p className='text-value'>{data?.address?.land_mark}</p>
                        </div>
                    </div>
                    {googleMapsLink ? <Link className="item location" to={servicesMapLink}
                        aria-label={`Open customer location on Services Map (${coordinates})`}
                        title="Open in Services Map. Ctrl+click or Command+click opens Google Maps."
                        onClick={event => {
                            if (event.ctrlKey || event.metaKey) {
                                event.preventDefault()
                                window.open(googleMapsLink, '_blank', 'noopener,noreferrer')
                            }
                        }}>
                        <p className='label'>Map Location</p>
                        <div>
                            <p className='text-value'>{coordinates}</p>
                            <IconCurrentLocation className="map-icon" size={24} aria-hidden="true" />
                        </div>
                    </Link> : <div className="item">
                        <p className='label'>Map Location</p>
                        <div>
                            <p className='text-value'>Not available</p>
                        </div>
                    </div>}
                    {renderNumberItem('primary', 'Primary Number', data?.primary_number)}
                    {renderNumberItem('secondary', 'Secondary Number', data?.secondary_number)}
                    {renderNumberItem('whatsapp', 'Whatsapp Number', data?.whatsapp_number)}
                    <div className="item success-item">
                        <p className='label'>Debit / Complimentary Amount</p>
                        <div>
                            <p className='text-value'>₹ {data?.debit_amount}</p>
                        </div>
                    </div>
                    <div className="item danger-item">
                        <p className='label'>Credit Amount</p>
                        <div>
                            <p className='text-value'>₹ {data?.credit_amount}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Status</p>
                        <div>
                            <Badge value={'Active'} severity={'success'} />
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Note</p>
                        <div>
                            <p className='text-value'>{data?.note || 'Nil'}</p>
                        </div>
                    </div>
                </div>
            </div>
            <h3 className='sub-title' style={{ marginTop: "25px" }}>Site Info</h3>
            <div className="reg-content">
                <div className="list">
                    <div className="item">
                        <p className='label'>Site Category</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.site_category || 'Nil'}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Work Site</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.work_site || 'Nil'}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Source</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.source || 'Nil'}</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Tank Capacity</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.tank_capacity_ltr || '0'} Ltr</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>Floor Hight</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.floor_hight || '0'} Feet</p>
                        </div>
                    </div>
                    <div className="item">
                        <p className='label'>T Hight</p>
                        <div>
                            <p className='text-value'>{data?.site_info?.t_hight || '0'} Feet</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default AboutCustomer
