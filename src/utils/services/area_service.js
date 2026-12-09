import moment from 'moment-timezone';

export const formatAreaAccessDate = (value, format) => (
    value ? moment.tz(value, 'Asia/Kolkata').format(format) : ''
);

export const refreshAreaAccess = (queryClient, workerUuid, cityId) => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['branch-area-worker', workerUuid] }),
    queryClient.invalidateQueries({ queryKey: ['branch_area_details', cityId] }),
    queryClient.invalidateQueries({ queryKey: ['area-data'] }),
    queryClient.invalidateQueries({ queryKey: ['area-mini-report'] })
]);

export const listInactiveAreaWorker = (allWorkers, activeWorkers) => {
    const activeSet = new Set(activeWorkers?.map(w => w.worker_uuid));

    return allWorkers.filter(w => !activeSet.has(w.worker_uuid)).map(w => ({ label: w.full_name, value: w.worker_uuid }));
}
