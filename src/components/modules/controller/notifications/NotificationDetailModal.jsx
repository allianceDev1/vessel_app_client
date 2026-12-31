import React, { useState } from 'react';
import '../../../../pages/controller/notifications/notifications.scss';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { TbRefresh } from 'react-icons/tb';
import { api } from '../../../../api';
import { modal, toast } from '../../../../redux/features/non_persisted/miniSystemSlice';
import Button from '../../../UI_Primitives/buttons/Button';
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid';
import {
    NOTIFICATION_EVENT_LABEL,
    NOTIFICATION_STATUS_META,
    formatSkipReason,
} from '../../../../assets/javascript/pre_data/notification';
import { toStandardText } from '../../../../utils/helpers/text-formatting';

const NotificationDetailModal = ({ uuid }) => {
    const dispatch = useDispatch();
    const queryClient = useQueryClient();
    const [retrying, setRetrying] = useState(false);

    const { data, isLoading, error } = useQuery({
        queryKey: ['notification_detail', uuid],
        queryFn: async () => api.ssCv2Axios.get(`/notifications/${uuid}`),
        enabled: Boolean(uuid),
    });

    if (isLoading) return <SkeletonGrid rows={3} columns={2} height="56px" />;
    if (error || !data?.notification) {
        return <p style={{ fontSize: '13px', color: '#b91c1c' }}>{error?.message || 'Unable to load notification detail.'}</p>;
    }

    const n = data.notification;
    const statusMeta = NOTIFICATION_STATUS_META[n.status] || {};

    const handleRetry = async () => {
        setRetrying(true);
        try {
            await api.ssCv2Axios.post(`/notifications/${uuid}/retry`);
            dispatch(toast.push({
                type: 'success',
                head: 'Retry Queued',
                message: 'Notification moved back to pending queue for retry.',
            }));
            queryClient.invalidateQueries({ queryKey: ['notification_detail', uuid] });
            queryClient.invalidateQueries({ queryKey: ['notification_mini_report'] });
            queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey?.[0]).startsWith('notif_table_') });
            dispatch(modal.pull.all());
        } catch (err) {
            dispatch(toast.push({
                type: 'error',
                head: 'Retry Failed',
                message: err?.message || 'Could not queue retry.',
            }));
        } finally {
            setRetrying(false);
        }
    };

    const closeModal = () => dispatch(modal.pull.all());

    return (
        <div className="notif-detail-modal">
            <div className="detail-section">
                <h4>Recipient &amp; Reference</h4>
                <div className="detail-grid">
                    <div className="detail-item">
                        <span className="label">Customer</span>
                        {n?.recipient?.customer_id ? (
                            <Link
                                to={`/controller/customer/${n.recipient.customer_id}/about`}
                                className="value-link"
                                onClick={closeModal}
                            >
                                {n?.recipient?.name || n.recipient.customer_id} ({n.recipient.customer_id})
                            </Link>
                        ) : <span className="value">{n?.recipient?.name || '—'}</span>}
                    </div>
                    <div className="detail-item">
                        <span className="label">WhatsApp Number</span>
                        <span className="value">{n?.recipient?.address || '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Product</span>
                        {n?.resources?.product_id ? (
                            <Link
                                to={`/controller/product/${n.resources.product_id}/about`}
                                className="value-link"
                                onClick={closeModal}
                            >
                                {n.resources.product_id} ({n?.meta?.parent_type ? toStandardText(n.meta.parent_type, true) : '—'})
                            </Link>
                        ) : <span className="value">—</span>}
                    </div>
                    <div className="detail-item">
                        <span className="label">Package Serial</span>
                        {n?.resources?.package_serial_number ? (
                            <Link
                                to={`/controller/service-package/${n.resources.package_serial_number}/about`}
                                className="value-link"
                                onClick={closeModal}
                            >
                                {n.resources.package_serial_number}
                            </Link>
                        ) : <span className="value">—</span>}
                    </div>
                </div>
            </div>

            <div className="detail-section">
                <h4>Delivery &amp; Status Timeline</h4>
                <div className="detail-grid">
                    <div className="detail-item">
                        <span className="label">Status</span>
                        <span
                            className="value"
                            style={{
                                display: 'inline-block',
                                width: 'fit-content',
                                padding: '2px 10px',
                                borderRadius: '999px',
                                backgroundColor: statusMeta.bg,
                                color: statusMeta.text,
                                fontSize: '12px',
                            }}
                        >
                            {statusMeta.label || n.status}
                        </span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Alert Type</span>
                        <span className="value">{NOTIFICATION_EVENT_LABEL[n.event] || n.event}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Scheduled At</span>
                        <span className="value">{n.scheduled_at ? new Date(n.scheduled_at).toLocaleString() : '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Sent At</span>
                        <span className="value">{n.sent_at ? new Date(n.sent_at).toLocaleString() : '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Attempts</span>
                        <span className="value">{n.attempts ?? 0} / {n.max_attempts ?? 3}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Next Retry At</span>
                        <span className="value">{n.next_retry_at ? new Date(n.next_retry_at).toLocaleString() : '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Target Expire Date</span>
                        <span className="value">{n.target_expire_date ? new Date(n.target_expire_date).toLocaleDateString() : '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Skip Reason</span>
                        <span className="value">{formatSkipReason(n.skip_reason)}</span>
                    </div>
                </div>
            </div>

            {n.status === 'FAILED' && n?.last_error?.message && (
                <div className="error-banner">
                    <strong>Error ({n.last_error.code || 'UNKNOWN'}) — {n.last_error.retryable ? 'Retryable' : 'Permanent'}:</strong>
                    <br />
                    {n.last_error.message}
                </div>
            )}

            <div className="detail-section">
                <h4>Template &amp; Provider References</h4>
                <div className="detail-grid">
                    <div className="detail-item">
                        <span className="label">Template Name</span>
                        <span className="value">{n.template_name || '—'} ({n.template_language || '—'})</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">CN API Message UUID</span>
                        <span className="value">{n?.provider_ref?.wa_message_uuid || '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Meta WAMID</span>
                        <span className="value">{n?.provider_ref?.wamid || '—'}</span>
                    </div>
                    <div className="detail-item">
                        <span className="label">Notification Key</span>
                        <span className="value">{n.notification_key}</span>
                    </div>
                </div>
                {n?.template_variables?.length > 0 && (
                    <div style={{ marginTop: '10px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', display: 'block', marginBottom: '4px' }}>
                            Template Variables
                        </span>
                        <div className="detail-vars">
                            {n.template_variables.map((v, i) => (
                                <span key={i} className="var-pill">{`{{${i + 1}}}`}: {v}</span>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {n.status === 'FAILED' && (
                <div className="modal-footer-actions">
                    <Button
                        label={retrying ? 'Queuing...' : 'Retry Now'}
                        icon={<TbRefresh />}
                        size="small"
                        rounded
                        severity="primary"
                        disabled={retrying}
                        onClick={handleRetry}
                    />
                </div>
            )}
        </div>
    );
};

export default NotificationDetailModal;
