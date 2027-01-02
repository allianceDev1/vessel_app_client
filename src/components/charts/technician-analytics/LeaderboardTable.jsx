import React, { useMemo } from 'react';
import { TbAlertTriangle, TbArrowDownRight, TbArrowUpRight, TbChevronRight } from 'react-icons/tb';
import Table from '../../UI_Primitives/table/Table';
import { formatSecondsToHHMM } from '../../../utils/helpers/date-helpers';
import './technician-analytics-charts.scss';

const inr = (n) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(n) || 0)}`;

const BAND_META = {
    TOP: { label: 'Top', cls: 'band-top' },
    STEADY: { label: 'Steady', cls: 'band-steady' },
    NEEDS_ATTENTION: { label: 'Needs Attention', cls: 'band-risk' },
    INSUFFICIENT_DATA: { label: 'Low Data', cls: 'band-muted' },
};

const DeltaPill = ({ value, invert = false, suffix = '%' }) => {
    if (value === null || value === undefined) {
        return <span className="delta-pill neutral">New</span>;
    }
    const num = Number(value) || 0;
    if (num === 0) return <span className="delta-pill neutral">0{suffix}</span>;
    const positive = invert ? num < 0 : num > 0;
    return (
        <span className={`delta-pill ${positive ? 'positive' : 'negative'}`}>
            {num > 0 ? <TbArrowUpRight /> : <TbArrowDownRight />}
            {Math.abs(num).toFixed(1)}{suffix}
        </span>
    );
};

const LeaderboardTable = ({ rows = [], onSelectTechnician, topComponents }) => {
    const columns = useMemo(() => [
        {
            header: 'Rank',
            id: 'rank',
            enableSorting: false,
            cell: ({ row }) => <span className="rank-badge">#{row.index + 1}</span>,
        },
        {
            header: 'Technician',
            accessorKey: 'technician_name',
            enableHiding: false,
            cell: ({ row: { original } }) => (
                <div className="tech-name-cell">
                    <strong>{original.technician_name}</strong>
                    {original.sid ? <small>{original.sid}</small> : null}
                </div>
            ),
        },
        {
            header: 'Score',
            accessorKey: 'score',
            cell: ({ row: { original } }) => {
                const meta = BAND_META[original.score_band] || BAND_META.INSUFFICIENT_DATA;
                return (
                    <div className="score-cell">
                        <span className={`score-pill ${meta.cls}`}>
                            {original.score !== null ? original.score.toFixed(1) : '—'}
                        </span>
                        <small>{meta.label}</small>
                    </div>
                );
            },
        },
        {
            header: 'Works',
            accessorKey: 'total_work',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <strong>{original.total_work}</strong>
                    <DeltaPill value={original.deltas?.total_work_pct} />
                </div>
            ),
        },
        {
            header: 'Works/Day',
            accessorKey: 'works_per_active_day',
            cell: ({ getValue }) => Number(getValue() || 0).toFixed(1),
        },
        {
            header: 'Revenue',
            accessorKey: 'revenue',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <strong>{inr(original.revenue)}</strong>
                    <DeltaPill value={original.deltas?.revenue_pct} />
                </div>
            ),
        },
        {
            header: 'Avg/Work',
            accessorKey: 'avg_revenue_per_work',
            cell: ({ getValue }) => inr(getValue()),
        },
        {
            header: 'Calls',
            accessorKey: 'call_total',
            cell: ({ getValue }) => Number(getValue() || 0).toFixed(1),
        },
        {
            header: 'Work / Travel',
            accessorKey: 'working_time',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <span>{formatSecondsToHHMM(original.working_time) || '0m'}</span>
                    <small className="muted">{formatSecondsToHHMM(original.travel_time) || '0m'} travel</small>
                </div>
            ),
        },
        {
            header: 'Efficiency',
            accessorKey: 'work_time_ratio_pct',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <strong>{Number(original.work_time_ratio_pct || 0).toFixed(0)}% work</strong>
                    <small className="muted">{Number(original.utilization_pct || 0).toFixed(0)}% span</small>
                </div>
            ),
        },
        {
            header: 'Distance',
            accessorKey: 'travel_distance_km',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <span>{Number(original.travel_distance_km || 0).toFixed(1)} km</span>
                    {original.flags?.high_km_variance ? (
                        <span className="flag-chip warning">
                            <TbAlertTriangle /> +{Math.round(original.km_variance_pct)}% vs est
                        </span>
                    ) : null}
                </div>
            ),
        },
        {
            header: 'Repeats (30d)',
            accessorKey: 'repeats_caused_30d',
            cell: ({ row: { original } }) => (
                <div className="metric-stack">
                    <strong className={original.repeats_caused_30d > 0 ? 'text-danger' : ''}>
                        {original.repeats_caused_30d} caused ({original.repeat_caused_rate_pct}%)
                    </strong>
                    <small className="muted">{original.repeats_attended} attended</small>
                </div>
            ),
        },
        {
            header: 'OTP %',
            accessorKey: 'otp_verification_pct',
            cell: ({ getValue }) => `${Number(getValue() || 0).toFixed(0)}%`,
        },
        {
            header: 'Renewal %',
            accessorKey: 'renewal_conversion_pct',
            cell: ({ row: { original } }) => {
                const denom = (original.renewals_closed || 0) + (original.renewals_declined || 0);
                return denom > 0 ? `${Number(original.renewal_conversion_pct || 0).toFixed(0)}% (${original.renewals_closed}/${denom})` : '—';
            },
        },
        {
            header: '',
            id: 'open',
            enableSorting: false,
            enableHiding: false,
            cell: () => <TbChevronRight className="row-arrow" />,
        },
    ], []);

    return (
        <div className="tech-leaderboard-table">
            <Table
                columns={columns}
                data={rows}
                tableKey="tech_leaderboard"
                searchEnabled
                topComponents={topComponents}
                onRowClick={(row) => onSelectTechnician?.(row)}
            />
        </div>
    );
};

export default LeaderboardTable;
