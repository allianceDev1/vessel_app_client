import React, { useState } from 'react';
import {
    Area,
    Bar,
    CartesianGrid,
    ComposedChart,
    ResponsiveContainer,
    XAxis,
    YAxis,
} from 'recharts';
import Button from '../../UI_Primitives/buttons/Button';
import ChartTooltip from '../primitives/ChartTooltip';
import { chartLabelColors } from '../../../assets/javascript/pre_data/chart';
import { formatSecondsToHHMM } from '../../../utils/helpers/date-helpers';
import './technician-analytics-charts.scss';

const METRICS = [
    { key: 'revenue', label: 'Revenue', type: 'area', format: (v) => `₹${Number(v || 0).toLocaleString('en-IN')}` },
    { key: 'works', label: 'Works', type: 'bar', format: (v) => `${Number(v || 0)}` },
    { key: 'calls', label: 'Calls', type: 'bar', format: (v) => `${Number(v || 0).toFixed(1)}` },
    { key: 'working_time', label: 'Work Time', type: 'area', format: (v) => formatSecondsToHHMM(v) || '0m' },
    { key: 'travel_time', label: 'Travel Time', type: 'area', format: (v) => formatSecondsToHHMM(v) || '0m' },
    { key: 'distance_km', label: 'Distance (km)', type: 'bar', format: (v) => `${Number(v || 0).toFixed(1)} km` },
    { key: 'repeats', label: 'Repeats', type: 'bar', format: (v) => `${Number(v || 0)}` },
];

const TechTrendComparisonChart = ({ series = [], granularity = 'day' }) => {
    const [activeKey, setActiveKey] = useState('revenue');
    const activeMetric = METRICS.find((m) => m.key === activeKey) || METRICS[0];

    return (
        <div className="tech-trend-card">
            <div className="trend-header">
                <div>
                    <h4>Activity Trend</h4>
                    <p>Grouped by {granularity}</p>
                </div>
                <div className="trend-tabs">
                    {METRICS.map((m) => (
                        <Button
                            key={m.key}
                            type="button"
                            label={m.label}
                            size="small"
                            rounded
                            outlined={activeKey !== m.key}
                            severity={activeKey === m.key ? 'primary' : 'secondary'}
                            onClick={() => setActiveKey(m.key)}
                        />
                    ))}
                </div>
            </div>

            {series.length === 0 ? (
                <div className="trend-empty">No completed activity in this period.</div>
            ) : (
                <div className="trend-canvas">
                    <ResponsiveContainer width="100%" height={260}>
                        <ComposedChart data={series} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="4 4" strokeOpacity={0.25} />
                            <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} width={58} />
                            <ChartTooltip valueFormatter={(val) => [activeMetric.format(val), activeMetric.label]} />
                            {activeMetric.type === 'bar' ? (
                                <Bar
                                    dataKey={activeMetric.key}
                                    name={activeMetric.label}
                                    fill={chartLabelColors[0]}
                                    radius={[6, 6, 0, 0]}
                                />
                            ) : (
                                <Area
                                    type="monotone"
                                    dataKey={activeMetric.key}
                                    name={activeMetric.label}
                                    stroke={chartLabelColors[0]}
                                    strokeWidth={2}
                                    fill={chartLabelColors[0]}
                                    fillOpacity={0.18}
                                />
                            )}
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
};

export default TechTrendComparisonChart;
