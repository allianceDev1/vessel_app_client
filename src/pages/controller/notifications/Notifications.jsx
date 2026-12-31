import React, { useEffect, useState } from 'react';
import '../customer-product/customer-product-view.scss';
import './notifications.scss';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import {
    TbAlertTriangle,
    TbBan,
    TbChartPie,
    TbClock,
    TbFilter,
    TbFlask,
    TbList,
    TbSettings,
    TbX,
} from 'react-icons/tb';
import { api } from '../../../api';
import { doDialog, modal, page, toast } from '../../../redux/features/non_persisted/miniSystemSlice';
import Button from '../../../components/UI_Primitives/buttons/Button';
import NotificationFilterBox from '../../../components/forms/controller/notifications/NotificationFilterBox';
import NotificationConfigModal from '../../../components/modules/controller/notifications/NotificationConfigModal';
import { toStandardText } from '../../../utils/helpers/text-formatting';
import { NOTIFICATION_EVENT_LABEL } from '../../../assets/javascript/pre_data/notification';

const TABS = [
    { key: 'overview', label: 'Overview', icon: <TbChartPie />, path: '/controller/notifications' },
    { key: 'list', label: 'Daily / All', icon: <TbList />, path: '/controller/notifications/list' },
    { key: 'failed', label: 'Failed', icon: <TbAlertTriangle />, path: '/controller/notifications/failed' },
    { key: 'pending', label: 'Pending', icon: <TbClock />, path: '/controller/notifications/pending' },
    { key: 'skipped', label: 'Skipped', icon: <TbBan />, path: '/controller/notifications/skipped' },
];

const Notifications = () => {
    const dispatch = useDispatch();
    const queryClient = useQueryClient();
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useSelector((state) => state.user);
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState('overview');
    const [previewing, setPreviewing] = useState(false);

    const isAdmin = Boolean(user?.allowed_origins?.includes('service_c_admin'));

    useEffect(() => {
        dispatch(page.config({
            title: 'Notification Reports',
            note: 'Package expiry WhatsApp alerts, delivery summary, and failed logs.',
        }));
        // eslint-disable-next-line
    }, []);

    useEffect(() => {
        const segments = location.pathname.split('/').filter(Boolean);
        const last = segments.at(-1);
        if (['list', 'failed', 'pending', 'skipped'].includes(last)) {
            setActiveTab(last);
        } else {
            setActiveTab('overview');
        }
    }, [location.pathname]);

    const handleTabClick = (tab) => {
        const qs = searchParams.toString();
        navigate(qs ? `${tab.path}?${qs}` : tab.path);
    };

    const handleOpenFilter = () => {
        dispatch(modal.push({
            title: 'Filter Notifications',
            body: <NotificationFilterBox activeTab={activeTab} />,
        }));
    };

    const handleOpenConfig = () => {
        dispatch(modal.push({
            title: 'Alert Configuration',
            body: <NotificationConfigModal />,
            style: { width: '620px' },
        }));
    };

    const runDryRunPreview = async () => {
        setPreviewing(true);
        try {
            const res = await api.ssCv2Axios.post('/notifications/preview');
            const totalEnqueued = (res?.enqueue || []).reduce((acc, r) => acc + (r?.enqueued || 0), 0);
            const totalSkipped = res?.dispatch?.skipped ?? 0;
            dispatch(toast.push({
                type: 'success',
                head: 'Dry Run Completed',
                message: `Enqueued ${totalEnqueued}, marked ${totalSkipped} as DRY_RUN/SKIPPED. No WhatsApp messages sent.`,
            }));
            queryClient.invalidateQueries({ queryKey: ['notification_mini_report'] });
            queryClient.invalidateQueries({
                predicate: (q) => String(q.queryKey?.[0] || '').startsWith('notif_table_'),
            });
        } catch (err) {
            dispatch(toast.push({
                type: 'danger',
                head: 'Dry Run Failed',
                message: err?.message || 'Unable to run dry-run preview.',
            }));
        } finally {
            setPreviewing(false);
        }
    };

    const handleDryRunClick = () => {
        dispatch(doDialog.confirm({
            mIcon: <TbFlask />,
            message: 'Run a dry-run preview now? No WhatsApp messages will be sent, but DRY_RUN records will be saved to the database (delete them before enabling live sends for the same day).',
            accept: {
                label: 'Run Dry Run',
                theme: 'warning',
                onClick: runDryRunPreview,
            },
            reject: {
                label: 'Cancel',
            },
        }));
    };

    const clearFilterKey = (key) => {
        const next = new URLSearchParams(searchParams);
        next.delete(key);
        if (key === 'from_date' || key === 'end_date') {
            next.delete('from_date');
            next.delete('end_date');
        }
        setSearchParams(next, { replace: true });
    };

    const filterChips = [];
    if (searchParams.get('parent_type')) {
        filterChips.push({ key: 'parent_type', label: `Product: ${toStandardText(searchParams.get('parent_type'), true)}` });
    }
    if (searchParams.get('events')) {
        const labels = searchParams.get('events').split(',').filter(Boolean).map((e) => NOTIFICATION_EVENT_LABEL[e] || e).join(', ');
        filterChips.push({ key: 'events', label: `Alert: ${labels}` });
    }
    if (searchParams.get('statuses') && activeTab === 'list') {
        filterChips.push({ key: 'statuses', label: `Status: ${searchParams.get('statuses')}` });
    }
    if (searchParams.get('skip_reason')) {
        filterChips.push({ key: 'skip_reason', label: `Skip: ${toStandardText(searchParams.get('skip_reason'))}` });
    }
    if (searchParams.get('retryable')) {
        filterChips.push({ key: 'retryable', label: `Retryable: ${searchParams.get('retryable') === 'true' ? 'Yes' : 'No'}` });
    }
    if (searchParams.get('from_date') || searchParams.get('end_date')) {
        filterChips.push({
            key: 'from_date',
            label: `Date: ${searchParams.get('from_date') || '…'} → ${searchParams.get('end_date') || '…'}`,
        });
    }

    return (
        <div className="customer-product-view-controller-container controller-notifications-page">
            <div className="notif-toolbar">
                <div className="menu-box" style={{ flex: 1 }}>
                    <div className="slide-menus">
                        {TABS.map((tab) => (
                            <div
                                key={tab.key}
                                className={`menu-item ${activeTab === tab.key ? 'active' : ''}`}
                                onClick={() => handleTabClick(tab)}
                            >
                                {tab.icon}
                                <p>{tab.label}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="notif-toolbar-right">
                    {isAdmin && (
                        <Button
                            label={previewing ? 'Running...' : 'Dry Run'}
                            icon={<TbFlask />}
                            size="small"
                            outlined
                            rounded
                            severity="warning"
                            disabled={previewing}
                            onClick={handleDryRunClick}
                        />
                    )}
                    <Button
                        label="Config"
                        icon={<TbSettings />}
                        size="small"
                        outlined
                        rounded
                        severity="secondary"
                        onClick={handleOpenConfig}
                    />
                    <Button
                        label="Filter"
                        icon={<TbFilter />}
                        size="small"
                        outlined
                        rounded
                        severity="secondary"
                        onClick={handleOpenFilter}
                    />
                </div>
            </div>

            {filterChips.length > 0 && (
                <div className="active-filter-strip">
                    {filterChips.map((chip) => (
                        <span key={chip.key} className="filter-chip">
                            {chip.label}
                            <TbX
                                style={{ cursor: 'pointer' }}
                                onClick={() => clearFilterKey(chip.key)}
                            />
                        </span>
                    ))}
                </div>
            )}

            <div className="customer-content">
                <Outlet />
            </div>
        </div>
    );
};

export default Notifications;
