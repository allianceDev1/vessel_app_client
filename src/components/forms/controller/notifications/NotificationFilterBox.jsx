import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Select from '../../../UI_Primitives/inputs/Select';
import InputText from '../../../UI_Primitives/inputs/InputText';
import MultiSelectInput from '../../../UI_Primitives/inputs/MultiSelect';
import Button from '../../../UI_Primitives/buttons/Button';
import { modal } from '../../../../redux/features/non_persisted/miniSystemSlice';
import { parentProductTypes } from '../../../../assets/javascript/pre_data/product';
import {
    NOTIFICATION_ALERT_EVENTS,
    NOTIFICATION_DATE_TYPES,
    NOTIFICATION_SKIP_REASONS,
    NOTIFICATION_STATUSES,
} from '../../../../assets/javascript/pre_data/notification';
import { toStandardText } from '../../../../utils/helpers/text-formatting';

const NotificationFilterBox = ({ activeTab = 'overview' }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const [form, setForm] = useState({
        parent_type: searchParams.get('parent_type') || '',
        events: searchParams.get('events')?.split(',').filter(Boolean) || [],
        statuses: searchParams.get('statuses')?.split(',').filter(Boolean) || [],
        skip_reason: searchParams.get('skip_reason') || '',
        retryable: searchParams.get('retryable') || '',
        date_type: searchParams.get('date_type') || 'SCHEDULED_AT',
        from_date: searchParams.get('from_date') || '',
        end_date: searchParams.get('end_date') || '',
    });

    const isStatusLocked = ['failed', 'pending', 'skipped'].includes(activeTab);

    const statusOptions = NOTIFICATION_STATUSES.map((s) => ({ label: toStandardText(s), value: s }));

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleMultiChange = (e) => {
        setForm((prev) => ({
            ...prev,
            [e.name]: e.selectedValues?.map((item) => item.value) || [],
        }));
    };

    const handleClear = () => {
        setForm({
            parent_type: '',
            events: [],
            statuses: [],
            skip_reason: '',
            retryable: '',
            date_type: 'SCHEDULED_AT',
            from_date: '',
            end_date: '',
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const next = new URLSearchParams(searchParams);

        const setOrDelete = (key, value) => {
            if (value) next.set(key, value);
            else next.delete(key);
        };

        setOrDelete('parent_type', form.parent_type);
        setOrDelete('events', form.events.join(','));
        if (!isStatusLocked) {
            setOrDelete('statuses', form.statuses.join(','));
        }
        setOrDelete('skip_reason', form.skip_reason);
        setOrDelete('retryable', form.retryable);
        setOrDelete('date_type', form.from_date || form.end_date ? form.date_type : '');
        setOrDelete('from_date', form.from_date);
        setOrDelete('end_date', form.end_date);

        const targetPath = activeTab === 'overview'
            ? '/controller/notifications'
            : `/controller/notifications/${activeTab}`;

        navigate(next.toString() ? `${targetPath}?${next.toString()}` : targetPath);
        dispatch(modal.pull.all());
    };

    return (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Select
                label="Product Type"
                name="parent_type"
                value={form.parent_type}
                options={[
                    { label: 'All Products', value: '' },
                    ...parentProductTypes.map((p) => ({ label: toStandardText(p, true), value: p })),
                ]}
                onChange={handleChange}
            />

            <MultiSelectInput
                label="Alert Type"
                name="events"
                options={NOTIFICATION_ALERT_EVENTS}
                selected={NOTIFICATION_ALERT_EVENTS.filter((item) => form.events.includes(item.value))}
                onChange={handleMultiChange}
            />

            {!isStatusLocked && (
                <MultiSelectInput
                    label="Status"
                    name="statuses"
                    options={statusOptions}
                    selected={statusOptions.filter((item) => form.statuses.includes(item.value))}
                    onChange={handleMultiChange}
                />
            )}

            {(activeTab === 'list' || activeTab === 'skipped') && (
                <Select
                    label="Skip Reason"
                    name="skip_reason"
                    value={form.skip_reason}
                    options={[{ label: 'All Reasons', value: '' }, ...NOTIFICATION_SKIP_REASONS]}
                    onChange={handleChange}
                />
            )}

            {(activeTab === 'list' || activeTab === 'failed') && (
                <Select
                    label="Retry Type"
                    name="retryable"
                    value={form.retryable}
                    options={[
                        { label: 'All Failures', value: '' },
                        { label: 'Retryable Only', value: 'true' },
                        { label: 'Permanent Only', value: 'false' },
                    ]}
                    onChange={handleChange}
                />
            )}

            <Select
                label="Date Type"
                name="date_type"
                value={form.date_type}
                options={NOTIFICATION_DATE_TYPES}
                onChange={handleChange}
            />

            <InputText
                label="From Date"
                type="date"
                name="from_date"
                value={form.from_date}
                max={form.end_date || undefined}
                onChange={handleChange}
            />

            <InputText
                label="End Date"
                type="date"
                name="end_date"
                value={form.end_date}
                min={form.from_date || undefined}
                onChange={handleChange}
            />

            <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <Button
                    type="button"
                    label="Reset"
                    severity="secondary"
                    outlined
                    rounded
                    style={{ flex: 1 }}
                    onClick={handleClear}
                />
                <Button
                    type="submit"
                    label="Apply Filter"
                    severity="primary"
                    rounded
                    style={{ flex: 2 }}
                />
            </div>
        </form>
    );
};

export default NotificationFilterBox;
