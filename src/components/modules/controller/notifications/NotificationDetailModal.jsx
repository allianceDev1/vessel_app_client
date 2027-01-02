import React, { useState } from 'react';
import '../../../../pages/controller/notifications/notifications.scss';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { TbRefresh, TbSend } from 'react-icons/tb';
import { api } from '../../../../api';
import { modal, toast } from '../../../../redux/features/non_persisted/miniSystemSlice';
import Button from '../../../UI_Primitives/buttons/Button';
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid';
import {
    NOTIFICATION_EVENT_LABEL,
    NOTIFICATION_STATUS_META,
    formatSkipReason,
    isRecoverableNotification,
    isWhatsappFixRequired,
} from '../../../../assets/javascript/pre_data/notification';
import { toStandardText } from '../../../../utils/helpers/text-formatting';

const NotificationDetailModal = ({ uuid }) => {
    const dispatch = useDispatch();
    const queryClient = useQueryClient();
    const [retryingMode, setRetryingMode] = useState(null);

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
    const recoverable = typeof data.recoverable === 'boolean' ? data.recoverable : isRecoverableNotification(n);
    const isPending = n.status === 'PENDING';
    const nextDispatchAt = isPending ? (data.next_dispatch_at || null) : null;
    const needsWhatsappFix = isWhatsappFixRequired(n);
    const waCheck = data.current_whatsapp_check || null;
    const lastRequeue = n?.meta?.last_requeue?.requeued_at ? n.meta.last_requeue : null;

    const handleRetry = async (sendNow = false) => {
        setRetryingMode(sendNow ? 'send' : 'queue');
        try {
            const res = await api.ssCv2Axios.post(
                `/notifications/${uuid}/retry`,
                sendNow ? { send_now: true } : {}
            );

            let toastType = 'success';
            let head = sendNow ? 'Dispatched' : 'Retry Queued';
            let message = 'Notification rechecked and moved back to pending queue.';

            if (sendNow && res?.dispatch) {
                const d = res.dispatch;
                if (!d.dispatched && d.reason === 'OUTSIDE_OFFICE_WINDOW') {
                    toastType = 'warning';
                    head = 'Queued for Office Hours';
                    message = 'Outside office window. Notification is queued and will send at next dispatch sweep.';
                } else if (d.outcome === 'sent') {
                    message = 'Notification sent successfully.';
                } else if (d.outcome === 'skipped' && d.reason === 'DRY_RUN') {
                    toastType = 'warning';
                    head = 'Dry Run Mode Active';
                    message = 'Marked as DRY_RUN because live sending is disabled in config.';
                } else if (d.outcome === 'skipped') {
                    toastType = 'warning';
                    head = 'Skipped on Dispatch';
                    message = `Skipped during send: ${formatSkipReason(d.reason)}.`;
                } else if (d.outcome === 'retried' || d.outcome === 'failedPermanent') {
                    toastType = 'error';
                    head = 'Send Failed';
                    message = d.error_message || `Dispatch failed (${d.error_code || 'UNKNOWN'}).`;
                }
            }

            dispatch(toast.push({ type: toastType, head, message }));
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
            setRetryingMode(null);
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
                        {waCheck && needsWhatsappFix && (
                            <span
                                className={`wa-check-pill ${waCheck.valid ? 'is-ready' : 'is-missing'}`}
                            >
                                {waCheck.valid
                                    ? `Latest in ControlNex: ${waCheck.phone} (Ready)`
                                    : `ControlNex status: ${formatSkipReason(waCheck.reason)}`}
                            </span>
                        )}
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

            {needsWhatsappFix && (
                <div className="wa-hint-banner">
                    Update the customer&apos;s WhatsApp number in <strong>ControlNex</strong> (personal details are managed there).
                    Once saved, eligible alerts are auto-requeued — or click <strong>Re-check &amp; Retry</strong> below.
                </div>
            )}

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
                        <span className="label">{isPending ? 'Expected Send At' : 'Next Retry At'}</span>
                        <span className="value">
                            {isPending
                                ? (nextDispatchAt ? new Date(nextDispatchAt).toLocaleString() : 'Next cron sweep')
                                : (n.next_retry_at ? new Date(n.next_retry_at).toLocaleString() : '—')}
                        </span>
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
                {lastRequeue && (
                    <div className="requeue-meta-box">
                        Last requeued on <strong>{new Date(lastRequeue.requeued_at).toLocaleString()}</strong>
                        {' '}via <strong>{lastRequeue.trigger === 'CN_WHATSAPP_UPDATED' ? 'ControlNex WhatsApp Update' : 'Manual Retry'}</strong>
                        {' '}(previous: {lastRequeue.previous_status}
                        {lastRequeue.previous_skip_reason ? ` / ${formatSkipReason(lastRequeue.previous_skip_reason)}` : ''}
                        {lastRequeue.previous_error_code ? ` / Error ${lastRequeue.previous_error_code}` : ''}
                        {lastRequeue.extended_expires_at ? ' · window extended' : ''})
                    </div>
                )}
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

            {(recoverable || isPending) && (
                <div className="modal-footer-actions">
                    {recoverable && (
                        <Button
                            label={retryingMode === 'queue' ? 'Rechecking...' : 'Re-check & Retry'}
                            icon={<TbRefresh />}
                            size="small"
                            outlined
                            rounded
                            severity="primary"
                            disabled={Boolean(retryingMode)}
                            onClick={() => handleRetry(false)}
                        />
                    )}
                    <Button
                        label={retryingMode === 'send' ? 'Sending...' : 'Send Now'}
                        icon={<TbSend />}
                        size="small"
                        rounded
                        severity="primary"
                        disabled={Boolean(retryingMode)}
                        onClick={() => handleRetry(true)}
                    />
                </div>
            )}
        </div>
    );
};

export default NotificationDetailModal;
