export const DEFAULT_STAGE_DISPLAY = Object.freeze({rendering: 'smooth', grid: false});

export const getStageImageRendering = mode => (mode === 'pixelated' ? 'pixelated' : 'auto');

export const getSurfaceFit = (source, stage) => {
    const scale = Math.min(stage.width / source.width, stage.height / source.height);
    const width = source.width * scale;
    const height = source.height * scale;
    return {x: (stage.width - width) / 2, y: (stage.height - height) / 2, width, height, scale};
};

/** Bounded grid density, including custom stages and large C windows. */
export const getCoordinateGrid = (width, height, topLeft = false) => {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return {vertical: [], horizontal: [], step: 50};
    }
    const step = Math.max(50, Math.ceil(Math.max(width, height) / 1000) * 50);
    const axisX = topLeft ? 0 : width / 2;
    const axisY = topLeft ? 0 : height / 2;
    const vertical = [];
    const horizontal = [];
    for (let value = Math.ceil(-axisX / step) * step; value < width - axisX; value += step) {
        vertical.push({position: axisX + value, value, axis: value === 0});
    }
    for (let offset = Math.ceil(-axisY / step) * step; offset < height - axisY; offset += step) {
        horizontal.push({position: axisY + offset, value: topLeft ? offset : -offset, axis: offset === 0});
    }
    return {vertical, horizontal, step};
};
