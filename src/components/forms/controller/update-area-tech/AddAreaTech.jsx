import React, { useState } from 'react'
import InputText from '../../../UI_Primitives/inputs/InputText'
import Button from '../../../UI_Primitives/buttons/Button'
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid'
import Select from '../../../UI_Primitives/inputs/Select'
import MultiSelect from '../../../UI_Primitives/inputs/MultiSelect'
import { api } from '../../../../api'
import { useDispatch } from 'react-redux'
import { modal, toast } from '../../../../redux/features/non_persisted/miniSystemSlice'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { parentProductTypes } from '../../../../assets/javascript/pre_data/product'
import { toStandardText } from '../../../../utils/helpers/text-formatting'
import { refreshAreaAccess } from '../../../../utils/services/area_service'
import ErrorState from '../../../UI_Primitives/ui-states/ErrorState'


const AddAreaTech = ({ cityId, worker }) => {
    const dispatch = useDispatch();
    const [loading, setLoading] = useState(false)
    const [form, setForm] = useState({})
    const queryClient = useQueryClient();


    const {
        data: options = [],
        isLoading: optionsLoading,
        error: optionsError
    } = useQuery({
        queryKey: worker
            ? ['branch-area-worker', worker.worker_uuid, 'available-cities']
            : ['workers_list', 'name_only'],
        queryFn: () => worker
            ? api.ssCv2Axios.get(`/branch-area/workers/${encodeURIComponent(worker.worker_uuid)}/available-cities`)
            : api.ttPv2Axios('/worker/account/list?nameOnly=Yes'),
        staleTime: worker ? 0 : 10 * 60_000
    })


    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value })
    }

    const handleMultiInputChange = (e) => {
        setForm({ ...form, [e.name]: e.selectedValues?.map((c) => c.value) })
    }

    const handleSubmit = async (e) => {
        e.preventDefault();

        const selectedCity = cityId || form.city_id
        const selectedWorker = worker?.worker_uuid || form.worker_uuid
        if (loading || !selectedCity || !selectedWorker || !form.product_types?.length) {
            return;
        }

        // action
        try {
            setLoading(true)
            await api.ssCv2Axios.post(`/branch-area/${selectedCity}/technician`, {
                worker_uuid: selectedWorker,
                from_date: form?.from_date,
                to_date: form?.to_date,
                product_types: form?.product_types || []
            })

            await refreshAreaAccess(queryClient, selectedWorker, selectedCity)
            dispatch(modal.pull.all())

        } catch (error) {
            dispatch(toast.push({
                type: 'danger',
                head: "Creation failed",
                message: error.message,
            }))
        } finally {
            setLoading(false)
        }
    }

    if (optionsLoading) {
        return <div className="">
            <SkeletonGrid rows={4} columns={1} height={50} />
        </div>
    }

    if (optionsError) {
        return <ErrorState title={worker ? 'Could not load cities' : 'Could not load workers'} message={optionsError.message} />
    }

    if (worker && !options.length) {
        return <p>This worker already has access to every available service city.</p>
    }

    const selectOptions = worker
        ? options.map(({ city_id, city_name }) => ({ label: city_name, value: city_id }))
        : options.map(({ full_name, worker_uuid }) => ({ label: full_name, value: worker_uuid }))
    const fieldName = worker ? 'city_id' : 'worker_uuid'

    return (
        <div className="update-area-tech-comp">
            <form action="" style={{ display: 'flex', flexDirection: "column", gap: '10px' }} onSubmit={handleSubmit}>
                {worker && <InputText label='Worker' value={worker.worker_name} disabled />}
                <Select label={worker ? 'City' : 'Worker'} id={fieldName} name={fieldName}
                    value={form[fieldName]} onChange={handleChange}
                    options={[{ label: '', value: '' }, ...selectOptions]} required />
                <MultiSelect label={'Product types'} name={'product_types'}
                    onChange={handleMultiInputChange} required
                    options={parentProductTypes?.map(r => ({ label: toStandardText(r), value: r }))}
                    selected={parentProductTypes.filter(item => form?.product_types?.includes(item))?.map(r => ({ label: toStandardText(r), value: r }))}
                />
                <InputText label={'From date'} type='date' name={'from_date'} value={form?.from_date} onChange={handleChange}
                    required max={form?.to_date || ''} />
                <InputText label={'To date'} type='date' name={'to_date'} value={form?.to_date} onChange={handleChange} required
                    min={form?.from_date || ''} />
                <Button style={{ marginTop: '10px' }} label={worker ? 'Add city access' : 'Add to City'}
                    type='submit' severity='primary' rounded spinIcon={loading} disabled={loading} />
            </form>
        </div>
    )
}

export default AddAreaTech
