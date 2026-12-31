import React from 'react';
import '../../../../pages/controller/notifications/notifications.scss';
import { useQuery } from '@tanstack/react-query';
import {
    TbBellCheck,
    TbBellOff,
    TbBrandWhatsapp,
    TbClock,
    TbFlask,
    TbPackage,
    TbRefresh,
    TbRocket,
    TbSend,
    TbShieldCheck,
    TbAlertCircle,
} from 'react-icons/tb';
import { api } from '../../../../api';
import Badge from '../../../UI_Primitives/badge/Badge';
import SkeletonGrid from '../../../UI_Primitives/skeleton/SkeletonGrid';
import ErrorState from '../../../UI_Primitives/ui-states/ErrorState';
import { toStandardText } from '../../../../utils/helpers/text-formatting';
import { NOTIFICATION_EVENT_LABEL } from '../../../../assets/javascript/pre_data/notification';

const ALERT_SHORT_LABELS = {
    expiry_30d: '30d Before',
    expiry_3d: '3d Before',
    expired: 'Expired',
};

const pad2 = (n) => String(n ?? 0).padStart(2, '0');

const formatTime12 = (hour = 0, minute = 0) => {
    const h = Number(hour);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${pad2(h12)}:${pad2(minute)} ${suffix}`;
};

const cronToTime12 = (expr) => {
    if (!expr) return '—';
    const parts = String(expr).trim().split(/\s+/);
    if (parts.length < 2) return expr;
    const [m, h] = parts;
    if (!/^\d+$/.test(m) || !/^\d+$/.test(h)) return expr;
    return formatTime12(Number(h), Number(m));
};

const NotificationConfigModal = () => {
    const { data, isLoading, error } = useQuery({
        queryKey: ['notification_alert_config'],
        queryFn: async () => api.ssCv2Axios.get('/notifications/config'),
        staleTime: 30_000,
    });

    if (isLoading) {
        return (
            <div className="notif-config-modal">
                <SkeletonGrid rows={1} columns={2} height="74px" gap="10px" />
                <SkeletonGrid rows={1} columns={3} height="78px" gap="10px" />
                <SkeletonGrid rows={2} columns={1} height="68px" gap="10px" />
                <SkeletonGrid rows={3} columns={1} height="54px" gap="8px" />
            </div>
        );
    }

    if (error || !data) {
        return (
            <ErrorState
                icon={<TbAlertCircle />}
                title="Unable to load configuration"
                message={error?.message || 'Alert configuration could not be retrieved.'}
                hight="220px"
            />
        );
    }

    const win = data.schedule?.office_window || {};
    const enqueue = data.schedule?.enqueue_cron || {};
    const enqueueTimes = Object.values(enqueue).map(cronToTime12);
    const enqueueLabel = enqueueTimes.length > 0
        ? `${enqueueTimes[0]} – ${enqueueTimes[enqueueTimes.length - 1]}`
        : '—';

    const backoffLabel = (data.retry?.backoff_minutes || []).length
        ? (data.retry.backoff_minutes).map((m) => (m >= 60 ? `${m / 60}h` : `${m}m`)).join(' → ')
        : 'None';

    return (
        <div className="notif-config-modal">
            {/* Top Status Cards */}
            <div className="cfg-hero-grid">
                <div className={`cfg-hero-card ${data.global_enabled ? 'is-active' : 'is-off'}`}>
                    <div className="cfg-hero-icon">
                        {data.global_enabled ? <TbBellCheck size={20} /> : <TbBellOff size={20} />}
                    </div>
                    <div className="cfg-hero-body">
                        <span className="cfg-hero-label">Global Switch</span>
                        <div className="cfg-hero-value">
                            <Badge
                                value={data.global_enabled ? 'ENABLED' : 'DISABLED'}
                                severity={data.global_enabled ? 'success' : 'danger'}
                                size="md"
                            />
                        </div>
                    </div>
                </div>

                <div className={`cfg-hero-card ${data.dry_run ? 'is-warn' : 'is-active'}`}>
                    <div className="cfg-hero-icon">
                        {data.dry_run ? <TbFlask size={20} /> : <TbRocket size={20} />}
                    </div>
                    <div className="cfg-hero-body">
                        <span className="cfg-hero-label">Dispatch Mode</span>
                        <div className="cfg-hero-value">
                            <Badge
                                value={data.dry_run ? 'DRY RUN' : 'LIVE SEND'}
                                severity={data.dry_run ? 'warning' : 'success'}
                                size="md"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Schedule & Retry Summary */}
            <div className="cfg-section">
                <div className="cfg-section-head">
                    <TbClock size={15} />
                    <span>Schedule &amp; Retry Policy</span>
                    <span className="cfg-tz-tag">{data.timezone || 'Asia/Kolkata'}</span>
                </div>
                <div className="cfg-info-grid">
                    <div className="cfg-info-tile">
                        <span className="tile-label">
                            <TbPackage size={13} /> Enqueue
                        </span>
                        <strong className="tile-value">{enqueueLabel}</strong>
                        <small className="tile-sub">30d · 3d · Expired</small>
                    </div>
                    <div className="cfg-info-tile">
                        <span className="tile-label">
                            <TbSend size={13} /> Send Window
                        </span>
                        <strong className="tile-value">
                            {formatTime12(win.start_hour ?? 10, win.start_minute ?? 30)}
                        </strong>
                        <small className="tile-sub">
                            Until {formatTime12(win.end_hour ?? 18, win.end_minute ?? 30)}
                        </small>
                    </div>
                    <div className="cfg-info-tile">
                        <span className="tile-label">
                            <TbRefresh size={13} /> Retry Policy
                        </span>
                        <strong className="tile-value">{data.retry?.max_attempts ?? 3} attempts</strong>
                        <small className="tile-sub">Backoff: {backoffLabel}</small>
                    </div>
                </div>
            </div>

            {/* Product Alert Matrix */}
            <div className="cfg-section">
                <div className="cfg-section-head">
                    <TbShieldCheck size={15} />
                    <span>Products &amp; Alert Triggers</span>
                </div>
                <div className="cfg-product-list">
                    {Object.entries(data.products || {}).map(([parentType, rule]) => (
                        <div key={parentType} className={`cfg-product-card ${rule.enabled ? 'is-on' : 'is-off'}`}>
                            <div className="cfg-product-top">
                                <span className="cfg-product-name">{toStandardText(parentType, true)}</span>
                                <Badge
                                    value={rule.enabled ? 'ON' : 'OFF'}
                                    severity={rule.enabled ? 'success' : 'secondary'}
                                    size="md"
                                />
                            </div>
                            <div className="cfg-alert-chips">
                                {Object.entries(rule.alerts || {}).map(([alertKey, alertCfg]) => {
                                    const active = Boolean(rule.enabled && alertCfg?.enabled);
                                    return (
                                        <span
                                            key={alertKey}
                                            className={`cfg-alert-chip ${active ? 'active' : 'inactive'}`}
                                        >
                                            <span className="dot" />
                                            {ALERT_SHORT_LABELS[alertKey] || NOTIFICATION_EVENT_LABEL[alertKey] || toStandardText(alertKey, true)}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* WhatsApp Templates */}
            <div className="cfg-section">
                <div className="cfg-section-head">
                    <TbBrandWhatsapp size={15} />
                    <span>WhatsApp Templates</span>
                    <span className="cfg-tz-tag">ENV Managed</span>
                </div>
                <div className="cfg-template-list">
                    {Object.entries(data.templates || {}).map(([type, tpl]) => (
                        <div key={type} className="cfg-template-row">
                            <div className="tpl-main">
                                <div className="tpl-title-row">
                                    <span className="tpl-type">{ALERT_SHORT_LABELS[type] || toStandardText(type, true)}</span>
                                    <Badge
                                        value={tpl.configured ? 'Ready' : 'Missing'}
                                        severity={tpl.configured ? 'success' : 'danger'}
                                        size="sm"
                                    />
                                </div>
                                <code className="tpl-code">{tpl.template_name || 'Not configured'}</code>
                            </div>
                            <div className="tpl-meta">
                                <Badge value={tpl.language || '—'} severity="info" size="sm" />
                                <Badge value={tpl.category || 'utility'} severity="secondary" size="sm" />
                                <span className={`sender-dot ${tpl.has_sender_id ? 'ok' : 'missing'}`} title={tpl.has_sender_id ? 'Sender ID set' : 'Sender ID missing'}>
                                    {tpl.has_sender_id ? 'Sender OK' : 'No Sender'}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <p className="cfg-footnote">
                Read-only snapshot from <code>package_expiry_alert.config.js</code> &amp; environment variables.
            </p>
        </div>
    );
};

export default NotificationConfigModal;
