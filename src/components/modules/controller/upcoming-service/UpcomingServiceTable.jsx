import React, { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { isoToDDMonYYYY } from '../../../../utils/helpers/date-helpers'
import { api } from '../../../../api'
import Table from '../../../UI_Primitives/table/Table'
import { useDispatch, useSelector } from 'react-redux'
import Button from '../../../UI_Primitives/buttons/Button'
import ServiceRegistration from '../../../forms/controller/registration/ServiceRegistration'
import AddCallLog from '../../../forms/common/add-call-log/AddCallLog'
import { TbArrowForwardUpDouble, TbMessagePlus, TbPencilPlus } from 'react-icons/tb'
import { modal } from '../../../../redux/features/non_persisted/miniSystemSlice'
import PostponeService from '../../../forms/common/postpone-service/PostponeService'
import { toStandardText } from '../../../../utils/helpers/text-formatting'

const UpcomingServiceTable = () => {
    const dispatch = useDispatch();
    const [searchParams] = useSearchParams();
    const listType = searchParams.get('view_type') || 'product';
    const queryClient = useQueryClient();
    const [columnVisibility, setColumnVisibility] = useState({})
    const { user } = useSelector((state) => state.user)


    const getSortField = (id) => ({
        'Customer name': 'customer_name',
        'CID': 'customer_id',
        'Place': 'place',
        'Post office': 'post',
        'Service Date': 'next_service_date',
        'Expire Date': 'expire_date'
    })[id] || id

    const filterKeys = ['worker_name', 'product_type', 'service_type', 'package_id', 'city_id', 'service_index',
        'from_date', 'end_date', 'west', 'south', 'east', 'north', 'registration_type'];
    const filterQuery = new URLSearchParams(filterKeys.filter(key => searchParams.has(key))
        .map(key => [key, searchParams.get(key)])).toString();
    const showList = searchParams.get('fl') === 'Yes';

    const openRegistrationPopUp = ({ customer_id, customer_name, service_type, product_type }) => {
        dispatch(modal.push({
            show: true, title: "Register Service",
            body: <ServiceRegistration productType={product_type} customerName={customer_name} customerId={customer_id} serviceType={service_type || ''}
                onRegistrationChanged={() => queryClient.invalidateQueries({ queryKey: ['upcoming_service_table_list'] })} />
        }))
    }

    const openEnterCallLogPopUp = ({ customer_id }) => {
        dispatch(modal.push({
            show: true, title: "Enter Call Log",
            body: <AddCallLog customerId={customer_id} isController={true} />
        }))
    }

    const openPostponePopUp = ({ customer_id, product }) => {
        dispatch(modal.push({
            show: true, title: "Postpone Service",
            body: <PostponeService customerId={customer_id} isController={true} products={[
                { ...product }
            ]} />
        }))
    }

    const fetchServiceData = useMemo(() => async ({ page, pageSize, search, sort }) => {

        if (!showList) return { data: [], total: 0 }

        const sortBy = sort?.[0] ? getSortField(sort[0].id) : ''
        const sortDir = sort?.[0] ? (sort[0].desc ? 'desc' : 'asc') : ''

        const params = new URLSearchParams({
            page,
            limit: pageSize,
            sort_by: sortBy,
            sort_dir: sortDir,
            ...(search ? { search } : {}),
            ...Object.fromEntries(new URLSearchParams(filterQuery))
        })

        const res = await api.ssCv2Axios.get(`/service/upcoming/list/${listType}?${params}`)

        const transformed = res.data.map((item, index) => {
            const globalIndex = page * pageSize + index + 1

            switch (listType) {
                case 'customer':
                    return {
                        Index: globalIndex,
                        'CID': item.customer_id,
                        "Customer name": item.customer_name,
                        'Place': item.place,
                        'Post office': item.post,
                        'City': item.city_name,
                        'Service Date': item.next_service_date ? isoToDDMonYYYY(new Date(item.next_service_date)) : '',
                        'Expire Date': item.expire_date ? isoToDDMonYYYY(new Date(item.expire_date)) : '',
                        registration_exists: item.registration_exists,
                        _rowStyle: { cursor: 'pointer' },
                        _rowNavigateUrl: `/controller/customer/${item?.customer_id}/about`
                    }

                case 'product':
                    return {
                        Index: globalIndex,
                        'CID': item.customer_id,
                        "Customer name": item.customer_name,
                        'Place': item.place,
                        'Post office': item.post,
                        'City': item.city_name,
                        'Product Type': toStandardText(item.product_type),
                        'Product': `${item.product_id} - ${item.product_name}`,
                        'Package': item.package_name || '',
                        'Service': `${item.service_type} - S${item.service_index || 1}`,
                        'Service Date': item.next_service_date ? isoToDDMonYYYY(new Date(item.next_service_date)) : '',
                        'Expire Date': item.expire_date ? isoToDDMonYYYY(new Date(item.expire_date)) : '',
                        package_id: item.package_id,
                        product_type: item.product_type,
                        parent_type: item.parent_type,
                        product_id: item.product_id,
                        registration_exists: item.registration_exists,
                        product_name: item.product_name,
                        service_type: item.service_type,
                        _rowStyle: { cursor: 'pointer' },
                        _rowNavigateUrl: `/controller/product/${item.product_id}/about`,
                        _cellStyle: {
                            Package: {
                                color: item.package_color_code,
                                "text-align": "center"
                            },
                        }
                    }

                default:
                    return item
            }
        })

        return { data: transformed, total: res.total }
        // eslint-disable-next-line
    }, [listType, filterQuery, showList])

    const tableColumns = useMemo(() => {

        switch (listType) {
            case 'customer':

                setColumnVisibility({
                    'Place': false,
                })

                const cols = [
                    { header: 'Index', accessorKey: 'Index', enableHiding: false, enableSorting: false },
                    { header: 'CID', accessorKey: 'CID', enableHiding: false },
                    { header: 'Customer name', accessorKey: 'Customer name' },
                    { header: 'Place', accessorKey: 'Place' },
                    { header: 'Post office', accessorKey: 'Post office' },
                    { header: 'City', accessorKey: 'City', enableSorting: false },
                    { header: 'Service Date', accessorKey: 'Service Date' },
                    { header: 'Expire Date', accessorKey: 'Expire Date' },
                ]

                if (user?.allowed_origins?.some(a => ['service_c_writer', 'service_c_admin'].includes(a))) {
                    cols.push({
                        header: 'Actions',
                        accessorKey: 'Actions',
                        enableSorting: false,
                        enableColumnFilter: false,
                        meta: { disableRowClick: true },
                        cell: ({ row }) => (
                            <div className="action-buttons" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '3px' }}>

                                <Button rounded outlined title={row.original.registration_exists ? 'Customer already has an active registration' : 'Register Service'}
                                    disabled={row.original.registration_exists}
                                    icon={<TbPencilPlus />} size='small' severity={'primary'}
                                    onClick={() => openRegistrationPopUp({ customer_id: row.original.CID, customer_name: row.original['Customer name'] })}
                                />
                                <Button rounded title='Enter Call Log' severity={'secondary'}
                                    icon={<TbMessagePlus />} size='small' outlined
                                    onClick={() => openEnterCallLogPopUp({ customer_id: row.original.CID })}
                                />

                            </div>
                        ),
                    })
                }

                return cols

            case 'product': {
                setColumnVisibility({
                    'Place': false,
                    'Post office': false,
                    'City': false,
                    'Product Type': false,
                    'Product': true,
                    'Service': true,
                    'Service Date': true,
                    'Expire Date': true
                })

                const cols = [
                    { header: 'Index', accessorKey: 'Index', enableHiding: false, enableSorting: false },
                    { header: 'CID', accessorKey: 'CID', enableHiding: false },
                    { header: 'Customer name', accessorKey: 'Customer name' },
                    { header: 'Place', accessorKey: 'Place' },
                    { header: 'Post office', accessorKey: 'Post office', },
                    { header: 'City', accessorKey: 'City', enableSorting: false },
                    { header: 'Product Type', accessorKey: 'Product Type', enableSorting: false },
                    { header: 'Product', accessorKey: 'Product', enableSorting: false },
                    { header: 'Package', accessorKey: 'Package', enableSorting: false },
                    { header: 'Service', accessorKey: 'Service', enableSorting: false },
                    { header: 'Service Date', accessorKey: 'Service Date' },
                    { header: 'Expire Date', accessorKey: 'Expire Date' },
                ]

                if (user?.allowed_origins?.some(a => ['service_c_writer', 'service_c_admin'].includes(a))) {
                    cols.push({
                        header: 'Actions',
                        accessorKey: 'Actions',
                        enableSorting: false,
                        enableColumnFilter: false,
                        meta: { disableRowClick: true },
                        cell: ({ row }) => (
                            <div className="action-buttons" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '3px' }}>
                                <Button rounded outlined title={row.original.registration_exists ? 'Customer already has an active registration' : 'Register Service'}
                                    disabled={row.original.registration_exists}
                                    icon={<TbPencilPlus />} size='small' severity={'primary'}
                                    onClick={() => openRegistrationPopUp({
                                        customer_id: row.original.CID, customer_name: row.original['Customer name'],
                                        service_type: row.original.service_type,
                                        product_type: row.original.parent_type ?? row.original.product_type,
                                    })}
                                />
                                <Button rounded title='Enter Call Log' severity={'secondary'}
                                    icon={<TbMessagePlus />} size='small' outlined
                                    onClick={() => openEnterCallLogPopUp({ customer_id: row.original.CID })}
                                />
                                <Button rounded severity={row.original.service_type !== 'SERVICE' ? 'secondary' : 'danger'}
                                    outlined title='Postpone' icon={<TbArrowForwardUpDouble />} size='small'
                                    onClick={() => openPostponePopUp({
                                        customer_id: row.original.CID,
                                        product: {
                                            product_id: row.original.product_id,
                                            product_name: row.original.product_name
                                        }
                                    })} disabled={row.original.service_type !== 'SERVICE'}
                                />

                            </div>
                        ),
                    })
                }
                return cols
            }

            default:
                return []
        }
    }, [listType, user?.allowed_origins])  // eslint-disable-line react-hooks/exhaustive-deps




    return (
        <div className="upcoming-service-table-container">
            <Table
                key={listType}
                columns={tableColumns}
                fetchFn={fetchServiceData}
                columnVisible={columnVisibility}
                queryKey={['upcoming_service_table_list', listType, filterQuery]}
                tableKey="upcoming_service"
            />
        </div>
    )
}

export default UpcomingServiceTable
