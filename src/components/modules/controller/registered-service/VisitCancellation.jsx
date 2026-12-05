import React, { useEffect } from 'react'
import { TbMapPin } from 'react-icons/tb'
import { useQuery } from '@tanstack/react-query'
import Badge from '../../../UI_Primitives/badge/Badge'
import Message from '../../../UI_Primitives/message/Message'
import { api } from '../../../../api'
import { ON_VISIT_REGISTRATION_STATUS } from '../../../../assets/javascript/pre_data/service'
import { convertIsoToAmPm, isoToDDMonYYYY } from '../../../../utils/helpers/date-helpers'
import { getMapPosition } from '../../../../utils/map.utils'
import './registration-info.scss'

const homeLabels = {
    AT_CUSTOMER_HOME: 'At customer’s home',
    OUTSIDE: 'Outside',
    UNCERTAIN: 'Location uncertain',
}

const visitStatuses = {
    REQUESTED: { label: 'Awaiting confirmation', severity: 'warning' },
    FINALIZING: { label: 'Cancellation in progress', severity: 'info' },
    UNAVAILABLE: { label: 'Code unavailable', severity: 'secondary' },
    CANCELLED: { label: 'Cancelled', severity: 'danger' },
}

const VisitCancellation = ({ registrationId, registrationStatus, visitId, completedCancellation, refreshRegistration }) => {
    const isOnVisit = registrationStatus === ON_VISIT_REGISTRATION_STATUS
    const { data: liveCancellation, isError } = useQuery({
        queryKey: ['controller_visit_cancellation', registrationId, visitId],
        queryFn: ({ signal }) =>
            api.ssCv2Axios.get('/service-registration/registration/' + registrationId + '/visit-cancellation', { signal }),
        enabled: isOnVisit,
        staleTime: 0,
        refetchInterval: query => {
            const currentStatus = query.state.data?.registration_status
            return isOnVisit && (currentStatus == null || currentStatus === ON_VISIT_REGISTRATION_STATUS) ? 10000 : false
        },
        gcTime: 0,
        meta: { persist: false },
    })

    const currentStatus = liveCancellation?.registration_status
    const visitEnded = isOnVisit && currentStatus != null && currentStatus !== ON_VISIT_REGISTRATION_STATUS
    useEffect(() => {
        if (visitEnded) void refreshRegistration()
    }, [visitEnded, refreshRegistration])

    const data = isOnVisit && !visitEnded ? liveCancellation : completedCancellation
    if (isError && isOnVisit && !visitEnded) {
        return (
            <div role="alert">
                <Message type="danger" message="Couldn’t load visit cancellation details." />
            </div>
        )
    }
    if (!data?.status) return null

    const position = getMapPosition(data)
    const { lat: latitude, lng: longitude } = position || {}
    const hasLocation = Boolean(position)
    const coordinates = hasLocation ? latitude.toFixed(6) + ', ' + longitude.toFixed(6) : ''
    const expires = data.expires_at ? new Date(data.expires_at) : null
    const showCode = data.code && expires?.getTime() > Date.now()
    const time = data.cancelled_at || data.requested_at
    const status = visitStatuses[data.status]

    return (
        <section className="registration-info-container visit-cancellation-info">
            <h3 className="sub-title">Visit cancellation</h3>
            <div className="reg-content">
                <div className="list">
                    <div className="item">
                        <p className="label">Status</p>
                        <div><Badge value={status?.label} severity={status?.severity} /></div>
                        {time && <p className="detail-note">{isoToDDMonYYYY(time)}, {convertIsoToAmPm(time)}</p>}
                        {data.status === 'UNAVAILABLE' && (
                            <p className="detail-note">Ask the technician to send a new request.</p>
                        )}
                    </div>
                    <div className="item">
                        <p className="label">Cancellation location</p>
                        <div><p className="text-value">{homeLabels[data.home_status] || homeLabels.UNCERTAIN}</p></div>
                        {hasLocation && (
                            <a className="location-link"
                                href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(latitude + ',' + longitude)}
                                target="_blank" rel="noreferrer" aria-label={`Open cancellation location on map (${coordinates})`}>
                                <TbMapPin aria-hidden="true" />
                                {coordinates}
                            </a>
                        )}
                    </div>
                    {showCode && (
                        <div className="item">
                            <p className="label">Cancellation code</p>
                            <div><p className="text-value cancellation-code">{data.code}</p></div>
                            <p className="detail-note">Relay by phone before {convertIsoToAmPm(expires)}.</p>
                        </div>
                    )}
                    <div className={showCode ? 'item reason-full-row' : 'item'}>
                        <p className="label">Reason</p>
                        <div><p className="text-value">{data.reason}</p></div>
                    </div>
                </div>
            </div>
        </section>
    )
}

export default VisitCancellation
