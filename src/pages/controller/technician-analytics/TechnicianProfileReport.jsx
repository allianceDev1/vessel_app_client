import React, { useEffect, useMemo, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import moment from 'moment';
import { toPng } from 'html-to-image';
import {
    TbAlertCircle,
    TbAlertTriangle,
    TbArrowLeft,
    TbCamera,
    TbTrophy,
    TbTrendingDown,
} from 'react-icons/tb';
import { api } from '../../../api';
import { page, toast } from '../../../redux/features/non_persisted/miniSystemSlice';
import Button from '../../../components/UI_Primitives/buttons/Button';
import SkeletonGrid from '../../../components/UI_Primitives/skeleton/SkeletonGrid';
import ErrorState from '../../../components/UI_Primitives/ui-states/ErrorState';
import ReportPeriodBar from '../../../components/charts/technician-analytics/ReportPeriodBar';
import TechTrendComparisonChart from '../../../components/charts/technician-analytics/TechTrendComparisonChart';
import { formatSecondsToHHMM } from '../../../utils/helpers/date-helpers';
import { toStandardText } from '../../../utils/helpers/text-formatting';
import './technician-analytics.scss';

const inr = (n) => `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(n) || 0)}`;

const PILLAR_LABELS = {
    productivity: 'Productivity',
    quality: 'Quality (≤30d)',
    efficiency: 'Efficiency',
    compliance: 'Compliance',
    conversion: 'Conversion',
};

const BAND_LABEL = {
    TOP: 'Top Performer',
    STEADY: 'Steady',
    NEEDS_ATTENTION: 'Needs Attention',
    INSUFFICIENT_DATA: 'Insufficient Data',
};

const TechnicianProfileReport = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const captureRef = useRef(null);
    const { technician_uuid } = useParams();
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

    const { data, isLoading, isFetching, error } = useQuery({
        queryKey: ['tech-analytics', 'overview', technician_uuid, queryParams],
        queryFn: () => api.ssCv2Axios.get(`/technician-analytics/${encodeURIComponent(technician_uuid)}/overview`, { params: queryParams }),
        staleTime: 5 * 60_000,
    });

    useEffect(() => {
        dispatch(page.config({
            title: data?.technician?.technician_name || 'Technician Scorecard',
            note: 'Historical comparison vs previous period, 3-month baseline, and team average.',
        }));
    }, [dispatch, data?.technician?.technician_name]);

    const handleDownloadCard = async () => {
        if (!captureRef.current) return;
        try {
            const dataUrl = await toPng(captureRef.current, { cacheBust: true, pixelRatio: 2 });
            const link = document.createElement('a');
            link.download = `scorecard-${data?.technician?.sid || technician_uuid}.png`;
            link.href = dataUrl;
            link.click();
        } catch (err) {
            dispatch(toast.push({ type: 'danger', head: 'Export failed', message: err.message }));
        }
    };

    const goBack = () => {
        navigate(`/controller/technician-analytics?${new URLSearchParams(queryParams).toString()}`);
    };

    const current = data?.current || {};
    const previous = data?.previous || {};
    const baseline = data?.baseline_3m_scaled || {};
    const teamAvg = data?.team_avg || {};

    const comparisonRows = [
        { label: 'Completed Works', cur: current.total_work, prev: previous.total_work, base: baseline.total_work, team: teamAvg.total_work, fmt: (v) => Number(v || 0).toFixed(1).replace(/\.0$/, '') },
        { label: 'Revenue', cur: current.revenue, prev: previous.revenue, base: baseline.revenue, team: teamAvg.revenue, fmt: inr },
        { label: 'Calls Applied', cur: current.call_total, prev: previous.call_total, base: baseline.call_total, team: teamAvg.call_total, fmt: (v) => Number(v || 0).toFixed(1) },
        { label: 'Working Time', cur: current.working_time, prev: previous.working_time, base: baseline.working_time, team: teamAvg.working_time, fmt: (v) => formatSecondsToHHMM(v) || '0m' },
        { label: 'Travel Time', cur: current.travel_time, prev: previous.travel_time, base: baseline.travel_time, team: teamAvg.travel_time, fmt: (v) => formatSecondsToHHMM(v) || '0m' },
        { label: 'Distance (km)', cur: current.travel_distance_km, prev: previous.travel_distance_km, base: baseline.travel_distance_km, team: teamAvg.travel_distance_km, fmt: (v) => `${Number(v || 0).toFixed(1)} km` },
        { label: 'Repeat Caused % (≤30d)', cur: current.repeat_caused_rate_pct, prev: previous.repeat_caused_rate_pct, base: baseline.repeat_caused_rate_pct, team: teamAvg.repeat_caused_rate_pct, fmt: (v) => `${Number(v || 0).toFixed(1)}%` },
    ];

    return (
        <div className="technician-analytics-page">
            <ReportPeriodBar
                mode={mode}
                date={date}
                month={month}
                fromDate={fromDate}
                endDate={endDate}
                parentType={parentType}
                periodMeta={data?.period}
                onChange={updateParams}
                actions={
                    <>
                        <Button
                            type="button"
                            label="Leaderboard"
                            icon={<TbArrowLeft />}
                            size="small"
                            rounded
                            outlined
                            severity="secondary"
                            onClick={goBack}
                        />
                        <Button
                            type="button"
                            label="Save PNG"
                            icon={<TbCamera />}
                            size="small"
                            rounded
                            outlined
                            severity="primary"
                            disabled={!data}
                            onClick={handleDownloadCard}
                        />
                    </>
                }
            />

            {isLoading || isFetching ? (
                <>
                    <SkeletonGrid rows={1} columns={1} height="150px" />
                    <SkeletonGrid style={{ marginTop: '16px' }} rows={1} columns={2} height="260px" />
                </>
            ) : error ? (
                <ErrorState
                    icon={<TbAlertCircle />}
                    title="Could not load technician report"
                    message={error?.message || 'Unable to fetch performance overview.'}
                    hight="360px"
                />
            ) : (
                <div ref={captureRef} className="profile-capture-area">
                    <div className="score-hero">
                        <div className="hero-left">
                            <span className="hero-sid">{data.technician?.sid || 'Technician'}</span>
                            <h2>{data.technician?.technician_name}</h2>
                            <p>
                                {BAND_LABEL[data.score_band] || data.score_band} · {current.active_days || 0} active day(s) · Utilization {current.utilization_pct || 0}%
                            </p>
                        </div>
                        <div className="hero-score-box">
                            <span className="hero-score-value">
                                {data.score !== null ? data.score.toFixed(1) : '—'}
                            </span>
                            <span className="hero-score-label">/ 100 Score</span>
                        </div>
                    </div>

                    <div className="pillars-grid">
                        {Object.entries(data.pillars || {}).map(([key, value]) => (
                            <div className="pillar-card" key={key}>
                                <div className="pillar-head">
                                    <span>{PILLAR_LABELS[key] || key}</span>
                                    <strong>{Number(value || 0).toFixed(0)}</strong>
                                </div>
                                <div className="pillar-bar">
                                    <span style={{ width: `${Math.min(100, Math.max(0, Number(value) || 0))}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>

                    {(data.anomalies || []).length > 0 && (
                        <div className="anomaly-list">
                            {data.anomalies.map((a) => (
                                <div className={`anomaly-chip sev-${a.severity}`} key={a.type}>
                                    <TbAlertTriangle />
                                    <span>{a.message}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="comparison-card">
                        <h4>Benchmark Comparison</h4>
                        <div className="comparison-table-wrap">
                            <table className="comparison-table">
                                <thead>
                                    <tr>
                                        <th>Metric</th>
                                        <th>Current</th>
                                        <th>Previous Period</th>
                                        <th>3M Baseline (scaled)</th>
                                        <th>Team Avg</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {comparisonRows.map((r) => (
                                        <tr key={r.label}>
                                            <td>{r.label}</td>
                                            <td><strong>{r.fmt(r.cur)}</strong></td>
                                            <td>{r.fmt(r.prev)}</td>
                                            <td>{r.fmt(r.base)}</td>
                                            <td>{r.fmt(r.team)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <TechTrendComparisonChart
                        series={data.series || []}
                        granularity={data.period?.granularity || 'day'}
                    />

                    <div className="profile-bottom-grid">
                        <div className="info-panel">
                            <h4>Period Highlights</h4>
                            <div className="highlight-row good">
                                <TbTrophy />
                                <div>
                                    <small>Best {data.period?.granularity}</small>
                                    <strong>
                                        {data.highlights?.best_bucket
                                            ? `${data.highlights.best_bucket.bucket} · ${inr(data.highlights.best_bucket.revenue)} (${data.highlights.best_bucket.works} works)`
                                            : '—'}
                                    </strong>
                                </div>
                            </div>
                            <div className="highlight-row low">
                                <TbTrendingDown />
                                <div>
                                    <small>Lowest {data.period?.granularity}</small>
                                    <strong>
                                        {data.highlights?.worst_bucket
                                            ? `${data.highlights.worst_bucket.bucket} · ${inr(data.highlights.worst_bucket.revenue)} (${data.highlights.worst_bucket.works} works)`
                                            : '—'}
                                    </strong>
                                </div>
                            </div>
                        </div>

                        <div className="info-panel">
                            <h4>Work Mode & Product Breakdown</h4>
                            <div className="breakdown-pills">
                                {(data.breakdowns?.modes || []).map((m) => (
                                    <div className="b-pill" key={m.mode}>
                                        <span>{toStandardText(m.mode)}</span>
                                        <strong>{m.count}</strong>
                                    </div>
                                ))}
                            </div>
                            <div className="breakdown-pills secondary">
                                {(data.breakdowns?.product_types || []).map((pt) => (
                                    <div className="b-pill" key={pt.product_type}>
                                        <span>{toStandardText(pt.product_type)}</span>
                                        <strong>{pt.count}</strong>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TechnicianProfileReport;
