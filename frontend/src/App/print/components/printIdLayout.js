export const A4_WIDTH_PX = 794;
export const A4_HEIGHT_PX = 1123;
export const DEFAULT_TOP_MARGIN_PX = 100;
export const DEFAULT_SIDE_MARGIN_PX = 200;
export const DEFAULT_MAX_IMAGE_HEIGHT_PX = 400;
export const MIN_IMAGE_WIDTH_PERCENT = 8;
export const MIN_IMAGE_HEIGHT_PERCENT = 5;

const VERTICAL_GAP_PERCENT = 2.2;
const CENTER_SNAP_THRESHOLD_PERCENT = 1.0;

export function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

export function getImageAspectRatio(naturalWidth, naturalHeight) {
    const w = Number(naturalWidth);
    const h = Number(naturalHeight);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        return 1.58;
    }
    return w / h;
}

export function getRenderedHeightPercent(image) {
    const explicitHeight = Number(image?.height);
    if (Number.isFinite(explicitHeight) && explicitHeight > 0) {
        return explicitHeight;
    }
    const widthPx = (Number(image?.width || 0) / 100) * A4_WIDTH_PX;
    const ratio = getImageAspectRatio(image?.naturalWidth, image?.naturalHeight);
    const heightPx = widthPx / ratio;
    return (heightPx / A4_HEIGHT_PX) * 100;
}

export function getCurrentImageAspectRatio(image) {
    const widthPx = (Number(image?.width || 0) / 100) * A4_WIDTH_PX;
    const heightPx = (getRenderedHeightPercent(image) / 100) * A4_HEIGHT_PX;
    if (widthPx > 0 && heightPx > 0) {
        return widthPx / heightPx;
    }
    return getImageAspectRatio(image?.naturalWidth, image?.naturalHeight);
}

export function createPrintImageItem(
    {
        id,
        src,
        name = 'ID_Card.png',
        sizeLabel = 'N/A',
        naturalWidth = 856,
        naturalHeight = 540,
    },
    existingImages = [],
) {
    const ratio = getImageAspectRatio(naturalWidth, naturalHeight);
    const defaultWidthPx = A4_WIDTH_PX - DEFAULT_SIDE_MARGIN_PX * 2;
    let initialWidthPx = defaultWidthPx;
    if (initialWidthPx / ratio > DEFAULT_MAX_IMAGE_HEIGHT_PX) {
        initialWidthPx = DEFAULT_MAX_IMAGE_HEIGHT_PX * ratio;
    }
    const widthPercent = clampNumber(
        (initialWidthPx / A4_WIDTH_PX) * 100,
        MIN_IMAGE_WIDTH_PERCENT,
        96,
    );
    const xPercent = (100 - widthPercent) / 2;
    const heightPercent = getRenderedHeightPercent({
        width: widthPercent,
        naturalWidth,
        naturalHeight,
    });

    let yPercent = (DEFAULT_TOP_MARGIN_PX / A4_HEIGHT_PX) * 100;
    if (Array.isArray(existingImages) && existingImages.length > 0) {
        const lowestBottom = existingImages.reduce((maxBottom, item) => {
            const itemBottom = Number(item.y || 0) + getRenderedHeightPercent(item);
            return Math.max(maxBottom, itemBottom);
        }, 0);
        const candidateY = lowestBottom + VERTICAL_GAP_PERCENT;
        const maxTop = Math.max(2, 98 - heightPercent);
        yPercent = candidateY <= maxTop
            ? candidateY
            : clampNumber(
                (existingImages.length * 3) % Math.max(10, maxTop),
                2,
                maxTop,
            );
    }

    return {
        id,
        src,
        name,
        sizeLabel,
        naturalWidth: Number(naturalWidth) || 856,
        naturalHeight: Number(naturalHeight) || 540,
        x: Number(xPercent.toFixed(3)),
        y: Number(yPercent.toFixed(3)),
        width: Number(widthPercent.toFixed(3)),
        height: Number(heightPercent.toFixed(3)),
        rotation: 0,
        scalePercent: 100,
        showBorder: false,
        brightness: 100,
        contrast: 100,
        shadow: 0,
        cropOutputMode: 'polygon',
        crop: { top: 0, right: 0, bottom: 0, left: 0 },
        cropCorners: null,
        annotations: [],
    };
}

export function computeMovedImagePosition(
    image,
    deltaXPercent,
    deltaYPercent,
    { snapCenter = true } = {},
) {
    const widthPercent = Number(image.width) || 20;
    const heightPercent = getRenderedHeightPercent(image);
    const maxX = Math.max(0, 100 - widthPercent);
    const maxY = Math.max(0, 100 - heightPercent);

    let nextX = clampNumber((Number(image.x) || 0) + deltaXPercent, 0, maxX);
    let nextY = clampNumber((Number(image.y) || 0) + deltaYPercent, 0, maxY);
    let snappedCenterX = false;
    let snappedCenterY = false;

    if (snapCenter) {
        const centeredX = (100 - widthPercent) / 2;
        if (Math.abs(nextX - centeredX) <= CENTER_SNAP_THRESHOLD_PERCENT) {
            nextX = centeredX;
            snappedCenterX = true;
        }
        const centeredY = (100 - heightPercent) / 2;
        if (Math.abs(nextY - centeredY) <= CENTER_SNAP_THRESHOLD_PERCENT) {
            nextY = centeredY;
            snappedCenterY = true;
        }
    }

    return {
        x: Number(nextX.toFixed(3)),
        y: Number(nextY.toFixed(3)),
        snappedCenterX,
        snappedCenterY,
    };
}

export function computeResizedImageFrame(
    initialImage,
    handle,
    deltaXPercent,
    deltaYPercent,
) {
    const initX = Number(initialImage.x) || 0;
    const initY = Number(initialImage.y) || 0;
    const initW = Number(initialImage.width) || 30;
    const initH = getRenderedHeightPercent(initialImage);
    const rightEdge = initX + initW;
    const bottomEdge = initY + initH;

    // Middle horizontal handles (e / w): resize ONLY width on that side
    if (handle === 'e') {
        const nextW = clampNumber(initW + deltaXPercent, MIN_IMAGE_WIDTH_PERCENT, 100 - initX);
        return {
            x: Number(initX.toFixed(3)),
            y: Number(initY.toFixed(3)),
            width: Number(nextW.toFixed(3)),
            height: Number(initH.toFixed(3)),
        };
    }
    if (handle === 'w') {
        const nextW = clampNumber(initW - deltaXPercent, MIN_IMAGE_WIDTH_PERCENT, rightEdge);
        const nextX = rightEdge - nextW;
        return {
            x: Number(nextX.toFixed(3)),
            y: Number(initY.toFixed(3)),
            width: Number(nextW.toFixed(3)),
            height: Number(initH.toFixed(3)),
        };
    }

    // Middle vertical handles (n / s): resize ONLY height on that side
    if (handle === 's') {
        const nextH = clampNumber(initH + deltaYPercent, MIN_IMAGE_HEIGHT_PERCENT, 100 - initY);
        return {
            x: Number(initX.toFixed(3)),
            y: Number(initY.toFixed(3)),
            width: Number(initW.toFixed(3)),
            height: Number(nextH.toFixed(3)),
        };
    }
    if (handle === 'n') {
        const nextH = clampNumber(initH - deltaYPercent, MIN_IMAGE_HEIGHT_PERCENT, bottomEdge);
        const nextY = bottomEdge - nextH;
        return {
            x: Number(initX.toFixed(3)),
            y: Number(nextY.toFixed(3)),
            width: Number(initW.toFixed(3)),
            height: Number(nextH.toFixed(3)),
        };
    }

    // Corner handles (nw / ne / sw / se): proportional resize keeping opposite corner anchored
    const ratio = getCurrentImageAspectRatio(initialImage);
    const dxWidth = handle.includes('e') ? deltaXPercent : -deltaXPercent;
    const dyAsWidth = (handle.startsWith('s') ? deltaYPercent : -deltaYPercent)
        * (A4_HEIGHT_PX / A4_WIDTH_PX)
        * ratio;
    const widthDelta = Math.abs(dyAsWidth) > Math.abs(dxWidth) ? dyAsWidth : dxWidth;

    const maxAvailW = handle.includes('w') ? rightEdge : 100 - initX;
    const maxAvailH = handle.startsWith('n') ? bottomEdge : 100 - initY;
    const maxWFromHeight = (((maxAvailH / 100) * A4_HEIGHT_PX) * ratio / A4_WIDTH_PX) * 100;
    const minWFromHeight = (((MIN_IMAGE_HEIGHT_PERCENT / 100) * A4_HEIGHT_PX) * ratio / A4_WIDTH_PX) * 100;

    const effectiveMinW = Math.min(maxAvailW, Math.max(MIN_IMAGE_WIDTH_PERCENT, minWFromHeight));
    const effectiveMaxW = Math.max(effectiveMinW, Math.min(maxAvailW, maxWFromHeight));

    const nextW = clampNumber(initW + widthDelta, effectiveMinW, effectiveMaxW);
    const nextH = (((nextW / 100) * A4_WIDTH_PX) / ratio / A4_HEIGHT_PX) * 100;
    const nextX = handle.includes('w') ? rightEdge - nextW : initX;
    const nextY = handle.startsWith('n') ? bottomEdge - nextH : initY;

    return {
        x: Number(nextX.toFixed(3)),
        y: Number(nextY.toFixed(3)),
        width: Number(nextW.toFixed(3)),
        height: Number(nextH.toFixed(3)),
    };
}

export function centerImageHorizontally(image) {
    const widthPercent = Number(image.width) || 30;
    return {
        ...image,
        x: Number(((100 - widthPercent) / 2).toFixed(3)),
    };
}

export function getImageMarginMetrics(image) {
    if (!image) {
        return {
            topPx: DEFAULT_TOP_MARGIN_PX,
            sidePx: DEFAULT_SIDE_MARGIN_PX,
            leftPx: DEFAULT_SIDE_MARGIN_PX,
            widthPx: A4_WIDTH_PX - DEFAULT_SIDE_MARGIN_PX * 2,
        };
    }
    const widthPx = Math.round(((Number(image.width) || 0) / 100) * A4_WIDTH_PX);
    const leftPx = Math.round(((Number(image.x) || 0) / 100) * A4_WIDTH_PX);
    const topPx = Math.round(((Number(image.y) || 0) / 100) * A4_HEIGHT_PX);
    const sidePx = Math.max(0, Math.round((A4_WIDTH_PX - widthPx) / 2));
    return { topPx, sidePx, leftPx, widthPx };
}

export function applyTopMarginPx(image, topPx) {
    const heightPercent = getRenderedHeightPercent(image);
    const maxY = Math.max(0, 100 - heightPercent);
    const nextY = clampNumber((Number(topPx) / A4_HEIGHT_PX) * 100, 0, maxY);
    return {
        ...image,
        y: Number(nextY.toFixed(3)),
    };
}

export function applySideMarginPx(image, sidePx) {
    const safeSidePx = clampNumber(Number(sidePx) || 0, 20, 350);
    const widthPx = Math.max(64, A4_WIDTH_PX - safeSidePx * 2);
    const widthPercent = clampNumber((widthPx / A4_WIDTH_PX) * 100, MIN_IMAGE_WIDTH_PERCENT, 96);
    const xPercent = (100 - widthPercent) / 2;
    const ratio = getCurrentImageAspectRatio(image);
    const heightPercent = clampNumber(
        (((widthPercent / 100) * A4_WIDTH_PX) / ratio / A4_HEIGHT_PX) * 100,
        MIN_IMAGE_HEIGHT_PERCENT,
        100 - (Number(image.y) || 0),
    );
    return {
        ...image,
        x: Number(xPercent.toFixed(3)),
        width: Number(widthPercent.toFixed(3)),
        height: Number(heightPercent.toFixed(3)),
    };
}

export function resetImageAspectRatio(image) {
    const naturalRatio = getImageAspectRatio(image.naturalWidth, image.naturalHeight);
    const widthPx = (Number(image.width) / 100) * A4_WIDTH_PX;
    const heightPercent = clampNumber(
        ((widthPx / naturalRatio) / A4_HEIGHT_PX) * 100,
        MIN_IMAGE_HEIGHT_PERCENT,
        100,
    );
    const maxY = Math.max(0, 100 - heightPercent);
    return {
        ...image,
        y: Number(clampNumber(Number(image.y) || 0, 0, maxY).toFixed(3)),
        height: Number(heightPercent.toFixed(3)),
    };
}

export function getCropCorners(crop) {
    return {
        topLeft: { x: crop.left, y: crop.top },
        topRight: { x: 100 - crop.right, y: crop.top },
        bottomRight: { x: 100 - crop.right, y: 100 - crop.bottom },
        bottomLeft: { x: crop.left, y: 100 - crop.bottom },
    };
}

export function getPerspectiveTransform(corners, width, height) {
    if (!width || !height) return 'none';

    const source = [
        corners.topLeft,
        corners.topRight,
        corners.bottomRight,
        corners.bottomLeft,
    ].map(({ x, y }) => [x / 100, y / 100]);
    const destination = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const equations = [];

    source.forEach(([x, y], index) => {
        const [u, v] = destination[index];
        equations.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        equations.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    });

    for (let column = 0; column < 8; column += 1) {
        let pivot = column;
        for (let row = column + 1; row < 8; row += 1) {
            if (Math.abs(equations[row][column]) > Math.abs(equations[pivot][column])) pivot = row;
        }
        if (Math.abs(equations[pivot][column]) < 1e-10) return 'none';
        [equations[column], equations[pivot]] = [equations[pivot], equations[column]];

        const divisor = equations[column][column];
        for (let cell = column; cell <= 8; cell += 1) equations[column][cell] /= divisor;
        for (let row = 0; row < 8; row += 1) {
            if (row === column) continue;
            const factor = equations[row][column];
            for (let cell = column; cell <= 8; cell += 1) {
                equations[row][cell] -= factor * equations[column][cell];
            }
        }
    }

    const [a, b, c, d, e, f, g, h] = equations.map((row) => row[8]);
    return `matrix3d(${[
        a, (d * height) / width, 0, g / width,
        (b * width) / height, e, 0, h / height,
        0, 0, 1, 0,
        c * width, f * height, 0, 1,
    ].join(',')})`;
}
