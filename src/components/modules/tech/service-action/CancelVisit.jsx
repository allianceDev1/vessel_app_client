import React, { useState } from 'react'
import './cancel-visit.scss'
import Button from '../../../UI_Primitives/buttons/Button'
import InputText from '../../../UI_Primitives/inputs/InputText'
import Textarea from '../../../UI_Primitives/inputs/TextArea'
import Message from '../../../UI_Primitives/message/Message'
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../../api'
import { modal, toast } from '../../../../redux/features/non_persisted/miniSystemSlice'
import { sfActions, sfSetting } from '../../../../redux/features/persisted/applicationSlice'
import { parseServiceJobKey } from '../../../../utils/helpers/generate_Id'
import { getRequiredVisitLocation } from '../../../../utils/services/location_services'

const CancelVisit = ({ registrationId, visitId }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const workKey = useSelector(state => state.application.serviceForm?.work_key)
    const [reason, setReason] = useState('')
    const [code, setCode] = useState('')
    const [busy, setBusy] = useState(false)
    const [submissionError, setSubmissionError] = useState('')
    const endpoint = '/registered-service/' + registrationId + '/' + visitId + '/cancel-visit'
    const queryKey = ['tech_visit_cancellation', registrationId, visitId]

    const { data, isPending, isError, refetch } = useQuery({
        queryKey,
        queryFn: () => api.ssTv2Axios.get(endpoint),
        refetchInterval: 15000,
        meta: { persist: false },
        retry: false,
    })

    const waitingForCode = data?.status === 'REQUESTED'
    const finalizing = data?.status === 'FINALIZING'

    const handleSubmit = async (event) => {
        event.preventDefault()
        setBusy(true)
        setSubmissionError('')

        try {
            if (waitingForCode || finalizing) {
                await api.ssTv2Axios.post(endpoint + '/confirm', { code })
                if (workKey && parseServiceJobKey(workKey)?.visit_uuid === visitId) {
                    dispatch(sfActions.clearAll())
                    dispatch(sfSetting.clearAll())
                }

                dispatch(modal.pull.all())
                dispatch(toast.push({ type: 'success', head: 'Visit cancelled' }))
                navigate('/tech/schedules')
                void queryClient.invalidateQueries({ queryKey: ['tech_schedule_profile'] })
                void queryClient.invalidateQueries({ queryKey: ['tech_schedules'] })
                return
            }

            const location = await getRequiredVisitLocation()
            const request = await api.ssTv2Axios.post(endpoint, { reason: reason.trim(), location })
            queryClient.setQueryData(queryKey, request)
            setCode('')
        } catch (error) {
            setSubmissionError(error.message)
            void refetch()
        } finally {
            setBusy(false)
        }
    }

    if (isPending) {
        return (
            <div role="status" aria-label="Loading cancellation status">
                <SkeletonGrid rows={2} height={45} gap={10} />
            </div>
        )
    }

    if (isError && !data) {
        return <div className="tech-cancel-visit-form">
            <div role="alert">
                <Message type="danger" message="Couldn’t load the cancellation request." />
            </div>
            <Button label="Try again" type="button" severity="secondary" rounded onClick={() => refetch()} />
        </div>
    }

    return (
        <form className="tech-cancel-visit-form" onSubmit={handleSubmit}>
            {finalizing ? (
                <p className="form-note">The code was accepted. Finish cancelling this visit.</p>
            ) : waitingForCode ? (
                <>
                    <p className="form-note">Enter the code the controller gives you by phone. Work continues until the cancellation is confirmed.</p>
                    <div className="code-field">
                        <InputText
                            name="visit-cancellation-code"
                            label="Cancellation code"
                            inputMode="numeric"
                            maxLength={6}
                            autoComplete="one-time-code"
                            value={code}
                            onChange={event => setCode(event.target.value.replace(/\D/g, ''))}
                            required
                            disabled={busy}
                        />
                    </div>
                </>
            ) : (
                <>
                    <p className="form-note">Enter a reason to request cancellation. Your current location will be sent to the controller.</p>
                    <Textarea
                        name="visit-cancellation-reason"
                        label="Cancellation reason"
                        value={reason}
                        onChange={event => setReason(event.target.value)}
                        maxLength={500}
                        required
                        disabled={busy}
                    />
                </>
            )}
            {submissionError && (
                <div role="alert">
                    <Message type="danger" message={submissionError} />
                </div>
            )}
            <Button
                type="submit"
                label={finalizing ? 'Finish cancellation' : waitingForCode ? 'Confirm cancellation' : 'Request cancellation'}
                severity="danger"
                rounded
                spinIcon={busy}
                disabled={busy || (waitingForCode && code.length !== 6) || (!waitingForCode && !finalizing && reason.trim().length < 4)}
            />
        </form>
    )
}

export default CancelVisit
