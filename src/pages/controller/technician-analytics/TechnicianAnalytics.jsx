import React, { useEffect, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import moment from 'moment';
import * as XLSX from 'xlsx';
import {
    TbAlertCircle,
    TbArrowDownRight,
    TbArrowUpRight,
    TbBriefcase2,
    TbCashBanknote,
    TbClockHour4,
    TbDownload,
    TbRepeat,
    TbRoute,
    TbUsers,
} from 'react-icons/tb';
import { api } from '../../../api';
import { page } from '../../../redux/features/non_persisted/miniSystemSlice';
import Button from '../../../components/UI_Primitives/buttons/Button';
import SkeletonGrid from '../../../components/UI_Primitives/skeleton/SkeletonGrid';
import ErrorState from '../../../components/UI_Primitives/ui-states/ErrorState';
import ReportPeriodBar from '../../../components/charts/technician-analytics/ReportPeriodBar';
import LeaderboardTable from '../../../components/charts/technician-analytics/LeaderboardTable';
import { formatSecondsToHHMM } from '../../../utils/helpers/date-helpers';
import './technician-analytics.scss';

const inr = (n) => `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(n) || 0)}`;

const DeltaTag = ({ value }) => {
    if (value === null || value === undefined) return <span className="kpi-delta neutral">New</span>;
    const num = Number(value) || 0;
    if (num === 0) return <span className="kpi-delta neutral">0% vs prev</span>;
    const isUp = num > 0;
    return (
        <span className={`kpi-delta ${isUp ? 'up' : 'down'}`}>
            {isUp ? <TbArrowUpRight /> : <TbArrowDownRight />}
            {Math.abs(num).toFixed(1)}% vs prev
        </span>
    );
};

const TechnicianAnalytics = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const mode = searchParams.get('mode') || 'month';
    const date = searchParams.get('date') || moment().format('YYYY-MM-DD');
    const month = searchParams.get('month') || moment().format('YYYY-MM');
    const fromDate = searchParams.get('from_date') || moment().startOf('month').format('YYYY-MM-DD');
    const endDate = searchParams.get('end_date') || moment().format('YYYY-MM-DD');
    const parentType = searchParams.get('parent_type') || '';

    const updateParams = (updates) => {
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            Object.entries(updates).forEach(([k, v]) => {
                if (v === '' || v === null || v === undefined) next.delete(k);
                else next.set(k, String(v));
            });
            return next;
        }, { replace: true });
    };

    const queryParams = useMemo(() => {
        const params = { mode };
        if (mode === 'day') params.date = date;
        if (mode === 'month') params.month = month;
        if (mode === 'range') {
            params.from_date = fromDate;
            params.end_date = endDate;
        }
        if (parentType) params.parent_type = parentType;
        return params;
    }, [mode, date, month, fromDate, endDate, parentType]);

    const { data, isLoading, isFetching, error, dataUpdatedAt } = useQuery({
        queryKey: ['tech-analytics', 'leaderboard', queryParams],
        queryFn: () => api.ssCv2Axios.get('/technician-analytics/leaderboard', { params: queryParams }),
        staleTime: 5 * 60_000,
    });

    useEffect(() => {
        dispatch(page.config({
            title: 'Technician Analytics',
            note: 'Performance scorecard, period comparison, and 30-day repeat attribution.',
        }));
    }, [dispatch]);

    const handleExportExcel = () => {
        const rows = data?.rows || [];
        if (!rows.length) return;
        const sheetRows = rows.map((r, idx) => ({
            Rank: idx + 1,
            Technician: r.technician_name,
            SID: r.sid || '',
            Score: r.score ?? 'Low Data',
            Band: r.score_band,
            Works: r.total_work,
            'Works vs Prev %': r.deltas?.total_work_pct ?? 'New',
            'Active Days': r.active_days,
            'Works / Day': r.works_per_active_day,
            Revenue: r.revenue,
            'Revenue vs Prev %': r.deltas?.revenue_pct ?? 'New',
            'Avg Rev / Work': r.avg_revenue_per_work,
            Calls: r.call_total,
            'Work Time': formatSecondsToHHMM(r.working_time) || '0m',
            'Travel Time': formatSecondsToHHMM(r.travel_time) || '0m',
            'Utilization %': r.utilization_pct,
            'Actual Distance (km)': r.travel_distance_km,
            'Estimated Distance (km)': r.estimated_distance_km,
            'KM Variance %': r.km_variance_pct,
            'Repeats Caused (30d)': r.repeats_caused_30d,
            'Repeat Caused %': r.repeat_caused_rate_pct,
            'Repeats Attended': r.repeats_attended,
            'OTP Verified %': r.otp_verification_pct,
            'Renewals Closed': r.renewals_closed,
            'Renewals Declined': r.renewals_declined,
            'Renewal Conv %': r.renewal_conversion_pct,
            'Zero Override %': r.zero_override_rate_pct,
        }));
        const ws = XLSX.utils.json_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Leaderboard');
        const label = data?.period?.current?.from || moment().format('YYYY-MM-DD');
        XLSX.writeFile(wb, `technician-leaderboard-${label}.xlsx`);
    };

    const handleSelectTechnician = (row) => {
        const qs = new URLSearchParams(queryParams).toString();
        navigate(`/controller/technician-analytics/${encodeURIComponent(row.technician_uuid)}?${qs}`);
    };

    const summary = data?.summary || {};
    const periodMeta = data?.period;

    return (
        <div className="technician-analytics-page">
            <ReportPeriodBar
                mode={mode}
                date={date}
                month={month}
                fromDate={fromDate}
                endDate={endDate}
                parentType={parentType}
                periodMeta={periodMeta}
                onChange={updateParams}
                actions={
                    <Button
                        type="button"
                        label="Export Excel"
                        icon={<TbDownload />}
                        size="small"
                        rounded
                        outlined
                        severity="secondary"
                        disabled={!(data?.rows?.length)}
                        onClick={handleExportExcel}
                    />
                }
            />

            {isLoading || isFetching ? (
                <>
                    <SkeletonGrid rows={1} columns={4} height="110px"
                        responsive={{ md: { columns: 2, rows: 2, height: '105px' }, sm: { columns: 1, rows: 4, height: '95px' } }} />
                    <SkeletonGrid style={{ marginTop: '18px' }} rows={6} columns={1} height="48px" gap="4px" />
                </>
            ) : error ? (
                <ErrorState
                    icon={<TbAlertCircle />}
                    title="Analytics unavailable"
                    message={error?.message || 'Unable to load technician leaderboard.'}
                    hight="360px"
                />
            ) : (
                <>
                    <div className="kpi-summary-grid">
                        <div className="kpi-card tone-primary">
                            <div className="kpi-icon"><TbCashBanknote /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Total Revenue</span>
                                <h3>{inr(summary.revenue)}</h3>
                                <DeltaTag value={summary.deltas?.revenue_pct} />
                            </div>
                        </div>
                        <div className="kpi-card tone-info">
                            <div className="kpi-icon"><TbBriefcase2 /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Completed Works</span>
                                <h3>{summary.total_work || 0}</h3>
                                <DeltaTag value={summary.deltas?.total_work_pct} />
                            </div>
                        </div>
                        <div className="kpi-card tone-success">
                            <div className="kpi-icon"><TbUsers /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Active Technicians</span>
                                <h3>{summary.technician_count || 0}</h3>
                                <span className="kpi-sub">Avg {inr(summary.avg_revenue_per_work)} / work</span>
                            </div>
                        </div>
                        <div className="kpi-card tone-danger">
                            <div className="kpi-icon"><TbRepeat /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Repeats Caused (≤30d)</span>
                                <h3>{summary.repeats_caused_30d || 0}</h3>
                                <span className="kpi-sub">{summary.repeat_caused_rate_pct || 0}% of product logs</span>
                            </div>
                        </div>
                        <div className="kpi-card tone-warning">
                            <div className="kpi-icon"><TbRoute /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Travel Distance</span>
                                <h3>{Number(summary.travel_distance_km || 0).toFixed(1)} km</h3>
                                <DeltaTag value={summary.deltas?.travel_distance_km_pct} />
                            </div>
                        </div>
                        <div className="kpi-card tone-success">
                            <div className="kpi-icon"><TbClockHour4 /></div>
                            <div className="kpi-body">
                                <span className="kpi-label">Utilization (Span)</span>
                                <h3>{Number(summary.utilization_pct || 0).toFixed(0)}%</h3>
                                <span className="kpi-sub">
                                    {formatSecondsToHHMM(summary.working_time) || '0m'} work · {formatSecondsToHHMM(summary.travel_time) || '0m'} travel
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="section-heading">
                        <h3>Technician Leaderboard</h3>
                        <p>Click any technician row to open deep-dive comparison & historical trends.</p>
                    </div>

                    <LeaderboardTable
                        rows={data?.rows || []}
                        onSelectTechnician={handleSelectTechnician}
                    />

                    {dataUpdatedAt ? (
                        <p className="last-updated">
                            Last updated {new Date(dataUpdatedAt).toLocaleString()} · Repeat attribution window: {data?.config?.repeat_window_days || 30} days
                        </p>
                    ) : null}
                </>
            )}
        </div>
    );
};

export default TechnicianAnalytics;
