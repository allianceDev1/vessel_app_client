export const NOTIFICATION_STATUSES = ['PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'];

export const NOTIFICATION_STATUS_META = {
    SENT: { label: 'Sent', bg: '#dcfce7', text: '#15803d', color: '#15c659' },
    FAILED: { label: 'Failed', bg: '#fee2e2', text: '#b91c1c', color: '#ef4444' },
    PENDING: { label: 'Pending', bg: '#e0f2fe', text: '#0369a1', color: '#0087cf' },
    PROCESSING: { label: 'Processing', bg: '#fef3c7', text: '#b45309', color: '#f59e0b' },
    SKIPPED: { label: 'Skipped', bg: '#f1f5f9', text: '#475569', color: '#64748b' },
    CANCELLED: { label: 'Cancelled', bg: '#f3e8ff', text: '#7e22ce', color: '#a855f7' },
};

export const NOTIFICATION_ALERT_EVENTS = [
    { value: 'wa_package_expiry_30d', label: '30 Days Before' },
    { value: 'wa_package_expiry_3d', label: '3 Days Before' },
    { value: 'wa_package_expired', label: 'Expired' },
];

export const NOTIFICATION_EVENT_LABEL = Object.fromEntries(
    NOTIFICATION_ALERT_EVENTS.map((e) => [e.value, e.label])
);

export const NOTIFICATION_SKIP_REASONS = [
    { value: 'MISSING_WHATSAPP_NUMBER', label: 'Missing WhatsApp Number' },
    { value: 'INVALID_WHATSAPP_NUMBER', label: 'Invalid WhatsApp Number' },
    { value: 'RENEWAL_PENDING', label: 'Renewal Pending' },
    { value: 'PRODUCT_HAS_ACTIVE_PACKAGE', label: 'Has Active Package' },
    { value: 'EXPIRE_DATE_CHANGED', label: 'Expire Date Changed' },
    { value: 'EXPIRY_CONDITION_NOT_MET', label: 'Expiry Condition Not Met' },
    { value: 'PACKAGE_FROZEN', label: 'Package Frozen' },
    { value: 'PACKAGE_NOT_ACTIVE', label: 'Package Not Active' },
    { value: 'PACKAGE_NOT_EXPIRED', label: 'Package Not Expired' },
    { value: 'PACKAGE_DELETED', label: 'Package Deleted' },
    { value: 'PRODUCT_INACTIVE', label: 'Product Inactive' },
    { value: 'CUSTOMER_DELETED', label: 'Customer Deleted' },
    { value: 'CONFIG_DISABLED', label: 'Config Disabled' },
    { value: 'TEMPLATE_NOT_CONFIGURED', label: 'Template Not Configured' },
    { value: 'ALERT_WINDOW_EXPIRED', label: 'Alert Window Expired' },
    { value: 'DRY_RUN', label: 'Dry Run' },
];

export const NOTIFICATION_DATE_TYPES = [
    { value: 'SCHEDULED_AT', label: 'Scheduled Date' },
    { value: 'SENT_AT', label: 'Sent Date' },
    { value: 'TARGET_EXPIRE_DATE', label: 'Expire Date' },
    { value: 'CREATED_AT', label: 'Created Date' },
];

export const RECOVERABLE_SKIP_REASONS = [
    'MISSING_WHATSAPP_NUMBER',
    'INVALID_WHATSAPP_NUMBER',
    'TEMPLATE_NOT_CONFIGURED',
    'CONFIG_DISABLED',
    'DRY_RUN',
    'ALERT_WINDOW_EXPIRED',
];

export const WHATSAPP_SKIP_REASONS = [
    'MISSING_WHATSAPP_NUMBER',
    'INVALID_WHATSAPP_NUMBER',
];

export const RECIPIENT_META_ERROR_CODES = ['131009', '131026', '131047', '131051', '131052', '131053'];

export const isRecoverableNotification = (item) => {
    if (!item) return false;
    if (typeof item.recoverable === 'boolean') return item.recoverable;
    if (item.status === 'FAILED') return true;
    if (item.status === 'SKIPPED') return RECOVERABLE_SKIP_REASONS.includes(item.skip_reason);
    return false;
};

export const isWhatsappFixRequired = (item) => {
    if (!item) return false;
    if (item.status === 'SKIPPED' && WHATSAPP_SKIP_REASONS.includes(item.skip_reason)) return true;
    if (item.status === 'FAILED' && RECIPIENT_META_ERROR_CODES.includes(String(item?.last_error?.code || ''))) return true;
    return false;
};

export const formatSkipReason = (reason) => {
    if (!reason) return '—';
    const found = NOTIFICATION_SKIP_REASONS.find((r) => r.value === reason);
    return found ? found.label : reason.replace(/_/g, ' ');
};
