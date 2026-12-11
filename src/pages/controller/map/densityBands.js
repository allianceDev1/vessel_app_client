const gridThresholds = [1, 3, 5, 10];
const cityThresholds = [1, 100, 250, 500];

const formatCount = count => count.toLocaleString('en-US');

const densityLabels = thresholds => ['0', ...thresholds.map((minimum, index) => {
    const nextMinimum = thresholds[index + 1];
    return nextMinimum === undefined ? `${formatCount(minimum)}+` : `${formatCount(minimum)}–${formatCount(nextMinimum - 1)}`;
})];

const getDensityBand = (count, thresholds) => thresholds.filter(minimum => count >= minimum).length;

export const gridDensityLabels = densityLabels(gridThresholds);
export const cityDensityLabels = densityLabels(cityThresholds);
export const getGridDensityBand = count => getDensityBand(count, gridThresholds);
export const getCityDensityBand = count => getDensityBand(count, cityThresholds);
