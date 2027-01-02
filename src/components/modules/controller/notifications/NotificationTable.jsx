import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { TbCheck, TbRefresh } from 'react-icons/tb';
import { api } from '../../../../api';
import Table from '../../../UI_Primitives/table/Table';
import Button from '../../../UI_Primitives/buttons/Button';
import { modal, toast } from '../../../../redux/features/non_persisted/miniSystemSlice';
import { isoToDDMonYYYY } from '../../../../utils/helpers/date-helpers';
import { toStandardText } from '../../../../utils/helpers/text-formatting';
import {
    NOTIFICATION_EVENT_LABEL,
    NOTIFICATION_STATUS_META,
    formatSkipReason,
    isRecoverableNotification,
} from '../../../../assets/javascript/pre_data/notification';
import NotificationDetailModal from './NotificationDetailModal';

const MODE_LOCKED_STATUSES = {
    all: '',
    failed: 'FAILED',
    pending: 'PENDING,PROCESSING',
    skipped: 'SKIPPED',
};

const NotificationTable = ({ mode = 'all' }) => {
    const dispatch = useDispatch();
    const queryClient = useQueryClient();
    const [searchParams, setSearchParams] = useSearchParams();

    const lockedStatuses = MODE_LOCKED_STATUSES[mode] || '';
    const effectiveStatuses = lockedStatuses || searchParams.get('statuses') || '';
    const fromDate = searchParams.get('from_date') || '';
    const endDate = searchParams.get('end_date') || '';
    const dateType = searchParams.get('date_type') || 'SCHEDULED_AT';
    const parentType = searchParams.get('parent_type') || '';
    const events = searchParams.get('events') || '';
    const skipReason = searchParams.get('skip_reason') || '';
    const retryable = searchParams.get('retryable') || '';
    const readyToRetry = mode === 'skipped' ? (searchParams.get('ready_to_retry') || '') : '';

    const tableKey = `notif_table_${mode}`;

    const openDetailModal = (uuid) => {
        dispatch(modal.push({
            title: 'Notification Details',
            body: <NotificationDetailModal uuid={uuid} />,
        }));
    };

    const handleBulkRetry = async (selectedRows, clearSelection) => {
        const uuids = selectedRows.map((r) => r._uuid).filter(Boolean);
        if (!uuids.length) return;
        try {
            const res = await api.ssCv2Axios.post('/notifications/bulk-retry', { uuids });
            const retriedCount = res?.retried_count ?? 0;
            const skippedCount = res?.skipped_count ?? 0;
            const summaryMsg = skippedCount > 0
                ? `${retriedCount} queued for retry, ${skippedCount} skipped (not yet eligible).`
                : `${retriedCount} notification(s) queued for retry.`;
            dispatch(toast.push({
                type: retriedCount > 0 ? 'success' : 'warning',
                head: retriedCount > 0 ? 'Retry Queued' : 'No Eligible Notifications',
                message: summaryMsg,
            }));
            clearSelection();
            queryClient.invalidateQueries({ queryKey: [tableKey] });
            queryClient.invalidateQueries({ queryKey: ['notification_mini_report'] });
        } catch (err) {
            dispatch(toast.push({
                type: 'error',
                head: 'Retry Failed',
                message: err?.message || 'Could not queue notifications for retry.',
            }));
        }
    };

    const handleToggleReadyToRetry = () => {
        const next = new URLSearchParams(searchParams);
        if (readyToRetry === 'true') {
            next.delete('ready_to_retry');
        } else {
            next.set('ready_to_retry', 'true');
        }
        next.set(`${tableKey}_page`, '0');
        setSearchParams(next, { replace: true });
    };

    const handleQuickDateChange = (e) => {
        const val = e.target.value;
        const next = new URLSearchParams(searchParams);
        if (val) {
            next.set('from_date', val);
            next.set('end_date', val);
            if (!next.get('date_type')) next.set('date_type', 'SCHEDULED_AT');
        } else {
            next.delete('from_date');
            next.delete('end_date');
        }
        next.set(`${tableKey}_page`, '0');
        setSearchParams(next, { replace: true });
    };

    const columns = useMemo(() => {
        const base = [
            { header: 'Scheduled Date', accessorKey: 'Scheduled Date' },
            { header: 'Customer', accessorKey: 'Customer' },
            { header: 'CID', accessorKey: 'CID' },
            { header: 'Phone', accessorKey: 'Phone' },
            { header: 'Product', accessorKey: 'Product' },
            { header: 'Pkg Srl', accessorKey: 'Pkg Srl' },
            { header: 'Alert Type', accessorKey: 'Alert Type' },
            { header: 'Attempts', accessorKey: 'Attempts' },
            { header: 'Status', accessorKey: 'Status' },
        ];

        if (mode === 'failed') {
            base.push(
                { header: 'Error Code', accessorKey: 'Error Code' },
                { header: 'Next Retry', accessorKey: 'Next Retry' }
            );
        } else if (mode === 'skipped') {
            base.push({ header: 'Skip Reason', accessorKey: 'Skip Reason' });
        } else if (mode === 'pending') {
            base.push({ header: 'Expected Send', accessorKey: 'Expected Send' });
        } else {
            base.push({ header: 'Sent At', accessorKey: 'Sent At' });
        }

        return base;
        // eslint-disable-next-line
    }, [mode]);

    const columnVisibility = {
        CID: false,
        'Pkg Srl': false,
    };

    const getSortField = (id) => ({
        'Scheduled Date': 'scheduled_at',
        Customer: 'customer_name',
        CID: 'customer_id',
        Phone: 'phone',
        Product: 'parent_type',
        'Pkg Srl': 'package_serial_number',
        'Alert Type': 'event',
        Attempts: 'attempts',
        Status: 'status',
        'Sent At': 'sent_at',
        'Skip Reason': 'skip_reason',
    })[id] || '';

    const fetchNotifications = useMemo(() => async ({ page, pageSize, search, sort }) => {
        const sortBy = sort?.[0] ? getSortField(sort[0].id) : '';
        const sortDir = sort?.[0] ? (sort[0].desc ? 'desc' : 'asc') : 'desc';

        const params = new URLSearchParams({
            page: String(page),
            limit: String(pageSize),
            sort_by: sortBy,
            sort_dir: sortDir,
            date_type: dateType,
        });

        if (search) params.set('search', search);
        if (effectiveStatuses) params.set('statuses', effectiveStatuses);
        if (parentType) params.set('parent_type', parentType);
        if (events) params.set('events', events);
        if (skipReason) params.set('skip_reason', skipReason);
        if (retryable) params.set('retryable', retryable);
        if (readyToRetry) params.set('ready_to_retry', readyToRetry);
        if (fromDate) params.set('from_date', fromDate);
        if (endDate) params.set('end_date', endDate);

        const res = await api.ssCv2Axios.get(`/notifications/filter?${params.toString()}`);

        const transformed = (res?.data || []).map((item) => {
            const statusMeta = NOTIFICATION_STATUS_META[item.status] || {};
            const recoverable = isRecoverableNotification(item);
            return {
                _uuid: item.uuid,
                disableCheckbox: !recoverable,
                'Scheduled Date': item.scheduled_at ? isoToDDMonYYYY(new Date(item.scheduled_at)) : '—',
                Customer: item?.recipient?.name || '—',
                CID: item?.recipient?.customer_id || '—',
                Phone: item?.recipient?.address || '—',
                Product: item?.meta?.parent_type ? toStandardText(item.meta.parent_type, true) : '—',
                'Pkg Srl': item?.resources?.package_serial_number || '—',
                'Alert Type': NOTIFICATION_EVENT_LABEL[item.event] || item.event,
                Attempts: `${item.attempts ?? 0}/${item.max_attempts ?? 3}`,
                Status: statusMeta.label || item.status,
                'Error Code': item?.last_error?.code || '—',
                'Next Retry': item?.next_retry_at ? new Date(item.next_retry_at).toLocaleString() : 'Permanent',
                'Skip Reason': formatSkipReason(item.skip_reason),
                'Expected Send': item?.next_dispatch_at ? new Date(item.next_dispatch_at).toLocaleString() : '—',
                'Sent At': item?.sent_at ? new Date(item.sent_at).toLocaleString() : '—',
                _cellStyle: {
                    Status: {
                        backgroundColor: statusMeta.bg,
                        color: statusMeta.text,
                        fontWeight: 600,
                    },
                },
            };
        });

        return { data: transformed, total: res?.total || 0 };
        // eslint-disable-next-line
    }, [mode, effectiveStatuses, fromDate, endDate, dateType, parentType, events, skipReason, retryable, readyToRetry]);

    const singleDateValue = fromDate && fromDate === endDate ? fromDate : '';
    const canBulkRetry = mode === 'failed' || mode === 'skipped';

    return (
        <div className="registered-service-table-container">
            <Table
                columns={columns}
                fetchFn={fetchNotifications}
                columnVisible={columnVisibility}
                queryKey={[tableKey, effectiveStatuses, fromDate, endDate, dateType, parentType, events, skipReason, retryable, readyToRetry]}
                tableKey={tableKey}
                rowCheckBox={canBulkRetry}
                onRowClick={(row) => openDetailModal(row._uuid)}
                topComponents={(
                    <div className="notif-table-actions">
                        <input
                            type="date"
                            value={singleDateValue}
                            onChange={handleQuickDateChange}
                            title="Filter specific day"
                            style={{
                                height: '32px',
                                borderRadius: '999px',
                                padding: '0 10px',
                                border: '1px solid var(--border-light)',
                                background: 'var(--surface-1)',
                                color: 'var(--text-primary)',
                                fontSize: '12px',
                            }}
                        />
                        {mode === 'skipped' && (
                            <Button
                                label={readyToRetry === 'true' ? 'Ready to Retry: ON' : 'Check Ready'}
                                icon={<TbCheck />}
                                size="small"
                                outlined={readyToRetry !== 'true'}
                                rounded
                                severity={readyToRetry === 'true' ? 'success' : 'secondary'}
                                onClick={handleToggleReadyToRetry}
                            />
                        )}
                    </div>
                )}
                bulkActions={canBulkRetry
                    ? (selectedRows, clearSelection) => (
                        <Button
                            label={mode === 'skipped' ? 'Re-check & Retry' : 'Retry Selected'}
                            icon={<TbRefresh />}
                            size="small"
                            rounded
                            severity="primary"
                            onClick={() => handleBulkRetry(selectedRows, clearSelection)}
                        />
                    )
                    : undefined}
            />
        </div>
    );
};

export default NotificationTable;
