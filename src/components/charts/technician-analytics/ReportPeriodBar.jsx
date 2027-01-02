import React from 'react';
import moment from 'moment';
import { TbCalendarEvent, TbArrowsLeftRight, TbBox } from 'react-icons/tb';
import InputText from '../../UI_Primitives/inputs/InputText';
import Select from '../../UI_Primitives/inputs/Select';
import './technician-analytics-charts.scss';

const MODE_OPTIONS = [
    { key: 'day', label: 'Day' },
    { key: 'range', label: 'Date Range' },
    { key: 'month', label: 'Month' },
];

const PRODUCT_OPTIONS = [
    { label: 'All Products', value: 'ALL' },
    { label: 'Vessel Filter', value: 'VESSEL_FILTER' },
    { label: 'Water Purifier', value: 'WATER_PURIFIER' },
];

const formatPeriodLabel = (range) => {
    if (!range?.from || !range?.to) return '—';
    const from = moment(range.from);
    const to = moment(range.to);
    if (from.isSame(to, 'day')) return from.format('DD MMM YYYY');
    if (from.isSame(to, 'year')) return `${from.format('DD MMM')} – ${to.format('DD MMM YYYY')}`;
    return `${from.format('DD MMM YYYY')} – ${to.format('DD MMM YYYY')}`;
};

const ReportPeriodBar = ({
    mode,
    date,
    month,
    fromDate,
    endDate,
    parentType,
    periodMeta,
    onChange,
    actions,
}) => {
    const switchMode = (nextMode) => {
        const updates = { mode: nextMode };
        if (nextMode === 'day' && !date) updates.date = moment().format('YYYY-MM-DD');
        if (nextMode === 'month' && !month) updates.month = moment().format('YYYY-MM');
        if (nextMode === 'range') {
            if (!fromDate) updates.from_date = moment().startOf('month').format('YYYY-MM-DD');
            if (!endDate) updates.end_date = moment().format('YYYY-MM-DD');
        }
        onChange(updates);
    };

    const handleProductChange = (e) => {
        const val = e.target.value;
        onChange({ parent_type: val === 'ALL' ? '' : val });
    };

    return (
        <div className="tech-analytics-period-bar">
            <div className="period-top-row">
                <div className="mode-segmented" role="tablist" aria-label="Report period mode">
                    {MODE_OPTIONS.map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            role="tab"
                            aria-selected={mode === opt.key}
                            className={`mode-segment ${mode === opt.key ? 'active' : ''}`}
                            onClick={() => switchMode(opt.key)}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                {actions ? <div className="period-actions">{actions}</div> : null}
            </div>

            <div className="period-fields-row">
                {mode === 'day' && (
                    <div className="field-item">
                        <InputText
                            id="tech-report-date"
                            name="date"
                            label="Report Date"
                            type="date"
                            size="small"
                            value={date || moment().format('YYYY-MM-DD')}
                            onChange={(e) => onChange({ date: e.target.value })}
                        />
                    </div>
                )}

                {mode === 'month' && (
                    <div className="field-item">
                        <InputText
                            id="tech-report-month"
                            name="month"
                            label="Report Month"
                            type="month"
                            size="small"
                            value={month || moment().format('YYYY-MM')}
                            onChange={(e) => onChange({ month: e.target.value })}
                        />
                    </div>
                )}

                {mode === 'range' && (
                    <>
                        <div className="field-item">
                            <InputText
                                id="tech-report-from-date"
                                name="from_date"
                                label="From Date"
                                type="date"
                                size="small"
                                value={fromDate || ''}
                                onChange={(e) => onChange({ from_date: e.target.value })}
                            />
                        </div>
                        <div className="field-item">
                            <InputText
                                id="tech-report-end-date"
                                name="end_date"
                                label="To Date"
                                type="date"
                                size="small"
                                value={endDate || ''}
                                onChange={(e) => onChange({ end_date: e.target.value })}
                            />
                        </div>
                    </>
                )}

                <div className="field-item">
                    <Select
                        id="tech-report-product-type"
                        name="parent_type"
                        label="Product Type"
                        size="small"
                        value={parentType || 'ALL'}
                        options={PRODUCT_OPTIONS}
                        onChange={handleProductChange}
                    />
                </div>
            </div>

            {periodMeta && (
                <div className="period-chips">
                    <div className="p-chip active">
                        <TbCalendarEvent />
                        <span>
                            <strong>Current:</strong> {formatPeriodLabel(periodMeta.current)}
                            {periodMeta.current?.days ? <small>{periodMeta.current.days}d</small> : null}
                        </span>
                    </div>
                    <div className="p-chip">
                        <TbArrowsLeftRight />
                        <span>
                            <strong>vs Previous:</strong> {formatPeriodLabel(periodMeta.previous)}
                        </span>
                    </div>
                    {periodMeta.baseline_3m && (
                        <div className="p-chip">
                            <TbBox />
                            <span>
                                <strong>3M Baseline:</strong> {formatPeriodLabel(periodMeta.baseline_3m)}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ReportPeriodBar;
