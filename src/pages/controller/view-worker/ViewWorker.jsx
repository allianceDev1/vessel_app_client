import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { TbChartBar, TbMapX, TbPencil, TbPlus, TbTrash } from 'react-icons/tb';
import { api } from '../../../api';
import AddAreaTech from '../../../components/forms/controller/update-area-tech/AddAreaTech';
import UpdateAreaTech from '../../../components/forms/controller/update-area-tech/UpdateAreaTech';
import Button from '../../../components/UI_Primitives/buttons/Button';
import SkeletonGrid from '../../../components/UI_Primitives/skeleton/SkeletonGrid';
import Table from '../../../components/UI_Primitives/table/Table';
import ErrorState from '../../../components/UI_Primitives/ui-states/ErrorState';
import { doDialog, modal, page, toast } from '../../../redux/features/non_persisted/miniSystemSlice';
import { toStandardText } from '../../../utils/helpers/text-formatting';
import { formatAreaAccessDate, refreshAreaAccess } from '../../../utils/services/area_service';
import './view-worker.scss';

const cityColumns = [
    { header: 'City', accessorKey: 'city_name', enableHiding: false },
    { header: 'State', accessorKey: 'state_name' },
    {
        header: 'Product types',
        id: 'products',
        accessorFn: city => (city.product_types || []).filter(Boolean).map(type => toStandardText(type)).join(', '),
        cell: ({ getValue }) => getValue() || '—',
        enableSorting: false
    },
    {
        header: 'From date',
        accessorKey: 'from_date',
        cell: ({ getValue }) => formatAreaAccessDate(getValue(), 'DD MMM YYYY') || '—'
    },
    {
        header: 'To date',
        accessorKey: 'to_date',
        cell: ({ getValue }) => formatAreaAccessDate(getValue(), 'DD MMM YYYY') || '—'
    }
];

const ViewWorker = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { worker_uuid } = useParams();
    const [deletingCity, setDeletingCity] = useState(null);
    const canManage = useSelector(state => state.user.user?.allowed_origins?.some(
        origin => ['service_c_writer', 'service_c_admin'].includes(origin)
    ));

    const { data: worker, isLoading, error } = useQuery({
        queryKey: ['branch-area-worker', worker_uuid],
        queryFn: () => api.ssCv2Axios.get(`/branch-area/workers/${encodeURIComponent(worker_uuid)}`),
        staleTime: 30_000
    });

    useEffect(() => {
        dispatch(page.config({ title: 'View Worker', note: 'View and manage the worker’s city access.' }));
    }, [dispatch]);

    const editCity = (city) => {
        dispatch(modal.push({
            title: 'Update city access',
            body: <UpdateAreaTech data={{ ...city, worker_uuid, worker_name: worker.worker_name }} />
        }));
    };

    const deleteCity = (city) => {
        dispatch(doDialog.confirm({
            message: `Remove ${worker.worker_name}’s access to ${city.city_name}?`,
            accept: {
                onClick: async () => {
                    setDeletingCity(city.city_id);
                    try {
                        await api.ssCv2Axios.delete('/branch-area/cities/technicians', {
                            data: { workers: [{ worker_uuid, city_id: city.city_id }] }
                        });
                        await refreshAreaAccess(queryClient, worker_uuid, city.city_id);
                    } catch (error) {
                        dispatch(toast.push({ type: 'danger', head: 'Deletion failed', message: error.message }));
                    } finally {
                        setDeletingCity(null);
                    }
                }
            }
        }));
    };

    const columns = canManage ? [
        ...cityColumns,
        {
            header: 'Actions',
            id: 'actions',
            enableSorting: false,
            cell: ({ row: { original: city } }) => (
                <div className='worker-city-actions'>
                    <Button type='button' title='Edit city access' aria-label={`Edit access to ${city.city_name}`}
                        icon={<TbPencil />} size='small' outlined rounded severity='secondary'
                        disabled={Boolean(deletingCity)} onClick={() => editCity(city)} />
                    <Button type='button' title='Delete city access' aria-label={`Delete access to ${city.city_name}`}
                        icon={<TbTrash />} size='small' outlined rounded severity='danger'
                        spinIcon={deletingCity === city.city_id} disabled={Boolean(deletingCity)}
                        onClick={() => deleteCity(city)} />
                </div>
            )
        }
    ] : cityColumns;

    return (
        <div className='view-worker-page'>
            {isLoading ? <SkeletonGrid rows={3} columns={1} height={55} /> : error ? (
                <ErrorState title='Could not load worker' message={error.message} icon={<TbMapX />} hight='220px' />
            ) : (
                <>
                    <div className='worker-header'>
                        <h2>{worker.worker_name}</h2>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <Button type='button' label='Performance Report' icon={<TbChartBar />} size='small'
                                outlined rounded severity='secondary'
                                onClick={() => navigate(`/controller/technician-analytics/${encodeURIComponent(worker_uuid)}`)} />
                            {canManage && (
                                <Button type='button' label='Add city access' icon={<TbPlus />} size='small'
                                    rounded severity='primary' onClick={() => dispatch(modal.push({
                                        title: 'Add city access',
                                        body: <AddAreaTech worker={worker} />
                                    }))} />
                            )}
                        </div>
                    </div>
                    {worker.cities.length ? (
                        <Table columns={columns} data={worker.cities} tableKey='worker_cities' />
                    ) : (
                        <p className='worker-empty'>This worker has no city access.</p>
                    )}
                </>
            )}
        </div>
    );
};

export default ViewWorker;
