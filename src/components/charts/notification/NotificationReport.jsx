import React, { useMemo } from 'react';
import './notification-report.scss';
import {
    Bar,
    BarChart,
    Cell,
    ComposedChart,
    Line,
    Pie,
    PieChart,
    ResponsiveContainer,
    XAxis,
    YAxis,
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import moment from 'moment';
import { TbAlertCircle } from 'react-icons/tb';
import { api } from '../../../api';
import ChartTooltip from '../primitives/ChartTooltip';
import ChartLegend from '../primitives/ChartLegend';
import SkeletonGrid from '../../UI_Primitives/skeleton/SkeletonGrid';
import ErrorState from '../../UI_Primitives/ui-states/ErrorState';
import { chartLabelColors } from '../../../assets/javascript/pre_data/chart';
import {
    NOTIFICATION_EVENT_LABEL,
    NOTIFICATION_STATUS_META,
    formatSkipReason,
} from '../../../assets/javascript/pre_data/notification';

const NotificationReport = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const fromDate = searchParams.get('from_date') || '';
    const endDate = searchParams.get('end_date') || '';
    const dateType = searchParams.get('date_type') || 'SCHEDULED_AT';
    const parentType = searchParams.get('parent_type') || '';
    const events = searchParams.get('events') || '';

    const {
        data,
        isLoading,
        error,
        dataUpdatedAt,
    } = useQuery({
        queryKey: ['notification_mini_report', fromDate, endDate, dateType, parentType, events],
        queryFn: async () => {
            const params = new URLSearchParams();
            if (fromDate) params.set('from_date', fromDate);
            if (endDate) params.set('end_date', endDate);
            if (dateType) params.set('date_type', dateType);
            if (parentType) params.set('parent_type', parentType);
            if (events) params.set('events', events);
            return api.ssCv2Axios.get(`/notifications/mini-report?${params.toString()}`);
        },
        staleTime: 60_000,
    });

    const {
        summary,
        statusData,
        alertTypeData,
        dailyTrendData,
        reasonData,
    } = useMemo(() => {
        const s = data?.summary || {};
        const statusArr = (data?.status_breakdown || []).map((item) => ({
            name: NOTIFICATION_STATUS_META[item.status]?.label || item.status,
            value: item.count || 0,
            color: NOTIFICATION_STATUS_META[item.status]?.color || chartLabelColors[0],
        }));

        const alertArr = (data?.alert_type_breakdown || []).map((item, idx) => ({
            name: NOTIFICATION_EVENT_LABEL[item.event] || item.event,
            value: item.count || 0,
            color: chartLabelColors[idx % chartLabelColors.length],
        }));

        const trendArr = (data?.daily_trend || []).map((item) => ({
            name: moment(item.date, 'YYYY-MM-DD').format('DD MMM'),
            Sent: item.sent || 0,
            Failed: item.failed || 0,
            Skipped: item.skipped || 0,
            Pending: item.pending || 0,
        }));

        const skipReasons = (data?.skip_reason_breakdown || []).map((item) => ({
            name: formatSkipReason(item.reason),
            count: item.count || 0,
            fill: '#64748b',
        }));

        const errReasons = (data?.top_error_codes || []).map((item) => ({
            name: `Err ${item.code}`,
            count: item.count || 0,
            fill: '#ef4444',
        }));

        const combinedReasons = [...errReasons, ...skipReasons]
            .sort((a, b) => b.count - a.count)
            .slice(0, 7);

        return {
            summary: s,
            statusData: statusArr,
            alertTypeData: alertArr,
            dailyTrendData: trendArr,
            reasonData: combinedReasons,
        };
    }, [data]);

    if (isLoading) {
        return (
            <>
                <SkeletonGrid
                    style={{ marginTop: '12px' }}
                    rows={1}
                    columns={3}
                    height="210px"
                    responsive={{
                        md: { columns: 1, rows: 1, height: '140px' },
                        sm: { columns: 1, rows: 1, height: '140px' },
                    }}
                />
                <SkeletonGrid
                    style={{ marginTop: '20px', marginBottom: '40px' }}
                    rows={1}
                    columns={2}
                    height="250px"
                    responsive={{ md: { columns: 1, rows: 2, height: '240px' } }}
                />
            </>
        );
    }

    if (error) {
        return (
            <ErrorState
                icon={<TbAlertCircle />}
                title="Report not available"
                message={error?.message || "Can't find notification report data"}
                hight="380px"
            />
        );
    }

    const lastUpdated = data?.last_updated_at || dataUpdatedAt;
    const rangeLabel = data?.range?.from_date && data?.range?.end_date
        ? `${moment(data.range.from_date).format('DD MMM')} – ${moment(data.range.end_date).format('DD MMM')}`
        : 'Last 14 Days';

    const goToTab = (path) => {
        const qs = searchParams.toString();
        navigate(qs ? `${path}?${qs}` : path);
    };

    return (
        <div className="notification-report-container">
            <div className="reports">
                {/* Summary KPIs */}
                <div className="report-box report-one">
                    <div className="title-section">
                        <h4>Summary</h4>
                        <span className="sub-tag">{rangeLabel}</span>
                    </div>
                    <div className="content">
                        <div className="item-div clickable" onClick={() => goToTab('/controller/notifications/list')}>
                            <h2>{summary.total || 0}</h2>
                            <p>Total</p>
                        </div>
                        <div className="item-div">
                            <h2 className="success">{summary.sent || 0}</h2>
                            <p>Sent</p>
                        </div>
                        <div className="item-div clickable" onClick={() => goToTab('/controller/notifications/failed')}>
                            <h2 className="danger">{summary.failed || 0}</h2>
                            <p>Failed</p>
                        </div>
                        <div className="item-div clickable" onClick={() => goToTab('/controller/notifications/pending')}>
                            <h2>{(summary.pending || 0) + (summary.processing || 0)}</h2>
                            <p>Pending</p>
                        </div>
                        <div className="item-div clickable" onClick={() => goToTab('/controller/notifications/skipped')}>
                            <h2 className="muted">{summary.skipped || 0}</h2>
                            <p>Skipped</p>
                        </div>
                        <div className="item-div">
                            <h2 className="success">{summary.success_rate ?? 0}%</h2>
                            <p>Success Rate</p>
                        </div>
                    </div>
                </div>

                {/* Status Semi-Donut */}
                <div className="report-box report-two">
                    <div className="title-section">
                        <h4>Status Breakdown</h4>
                    </div>
                    <div className="content">
                        {statusData.length === 0 ? (
                            <div className="empty-chart-msg">No notifications in selected range</div>
                        ) : (
                            <ResponsiveContainer width="100%" height={180}>
                                <PieChart>
                                    <Pie
                                        cornerRadius={8}
                                        data={statusData}
                                        stroke="none"
                                        cx="50%"
                                        cy="85%"
                                        startAngle={180}
                                        endAngle={0}
                                        labelLine={false}
                                        outerRadius={96}
                                        innerRadius={74}
                                        dataKey="value"
                                        animationBegin={0}
                                        animationDuration={700}
                                        paddingAngle={1}
                                    >
                                        {statusData.map((entry, index) => (
                                            <Cell key={`status-cell-${index}`} fill={entry.color} stroke="none" />
                                        ))}
                                    </Pie>
                                    <ChartTooltip />
                                    <ChartLegend />
                                </PieChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Alert Type Donut */}
                <div className="report-box report-three">
                    <div className="title-section">
                        <h4>Alert Types</h4>
                    </div>
                    <div className="content">
                        {alertTypeData.length === 0 ? (
                            <div className="empty-chart-msg">No alert data available</div>
                        ) : (
                            <ResponsiveContainer width="100%" height={180}>
                                <PieChart>
                                    <Pie
                                        data={alertTypeData}
                                        stroke="none"
                                        cx="50%"
                                        cy="47%"
                                        labelLine={false}
                                        outerRadius={70}
                                        innerRadius={48}
                                        dataKey="value"
                                        animationBegin={0}
                                        animationDuration={700}
                                    >
                                        {alertTypeData.map((entry, index) => (
                                            <Cell key={`alert-cell-${index}`} fill={entry.color} stroke="none" />
                                        ))}
                                    </Pie>
                                    <ChartTooltip />
                                    <ChartLegend />
                                </PieChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Daily Trend */}
                <div className="report-box report-four">
                    <div className="title-section">
                        <h4>Daily Alert Trend</h4>
                        <span className="sub-tag">{rangeLabel}</span>
                    </div>
                    <div className="content">
                        {dailyTrendData.length === 0 ? (
                            <div className="empty-chart-msg">No trend data for selected dates</div>
                        ) : (
                            <ResponsiveContainer width="100%" height={235}>
                                <ComposedChart data={dailyTrendData} margin={{ left: -24, right: 8 }}>
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                    <ChartTooltip />
                                    <ChartLegend />
                                    <Bar dataKey="Sent" stackId="a" fill="#15c659" radius={[0, 0, 0, 0]} />
                                    <Bar dataKey="Skipped" stackId="a" fill="#94a3b8" />
                                    <Bar dataKey="Failed" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                    <Line type="monotone" dataKey="Pending" stroke="#0087cf" strokeWidth={2} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Top Skip & Error Reasons */}
                <div className="report-box report-five">
                    <div className="title-section">
                        <h4>Skip & Failure Reasons</h4>
                    </div>
                    <div className="content">
                        {reasonData.length === 0 ? (
                            <div className="empty-chart-msg">No skips or failures in selected range</div>
                        ) : (
                            <ResponsiveContainer width="100%" height={235}>
                                <BarChart
                                    data={reasonData}
                                    layout="vertical"
                                    margin={{ left: 20, right: 16, top: 4, bottom: 4 }}
                                >
                                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                                    <YAxis
                                        type="category"
                                        dataKey="name"
                                        width={130}
                                        tick={{ fontSize: 11 }}
                                    />
                                    <ChartTooltip />
                                    <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                                        {reasonData.map((entry, idx) => (
                                            <Cell key={`reason-cell-${idx}`} fill={entry.fill} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>
            </div>

            {lastUpdated && (
                <p className="last-update">
                    Last update at {new Date(lastUpdated).toLocaleString()}
                </p>
            )}
        </div>
    );
};

export default NotificationReport;
