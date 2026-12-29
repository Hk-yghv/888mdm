import test from 'node:test';
import assert from 'node:assert/strict';
import {
    A4_WIDTH_PX,
    A4_HEIGHT_PX,
    applySideMarginPx,
    applyTopMarginPx,
    centerImageHorizontally,
    computeMovedImagePosition,
    computeResizedImageFrame,
    createPrintImageItem,
    getImageMarginMetrics,
    getRenderedHeightPercent,
} from './printIdLayout.js';

test('creates first image centered with default 100px top and 200px side margins and cascades subsequent images below', () => {
    const first = createPrintImageItem({
        id: 'img-1',
        src: 'data:image/png;base64,a',
        naturalWidth: 800,
        naturalHeight: 500,
    }, []);

    const firstMetrics = getImageMarginMetrics(first);
    assert.equal(firstMetrics.topPx, 100);
    assert.equal(firstMetrics.sidePx, 200);
    assert.equal(firstMetrics.leftPx, 200);
    assert.equal(firstMetrics.widthPx, A4_WIDTH_PX - 400);

    const second = createPrintImageItem({
        id: 'img-2',
        src: 'data:image/png;base64,b',
        naturalWidth: 800,
        naturalHeight: 500,
    }, [first]);

    const firstBottom = first.y + getRenderedHeightPercent(first);
    assert.ok(second.y > firstBottom);
    assert.equal(second.x, first.x);
});

test('moves image within A4 bounds and snaps smoothly to horizontal center', () => {
    const image = createPrintImageItem({
        id: 'img-1',
        src: 'data:image/png;base64,a',
        naturalWidth: 800,
        naturalHeight: 500,
    }, []);

    const centeredX = (100 - image.width) / 2;
    const snapped = computeMovedImagePosition(
        { ...image, x: centeredX + 0.5 },
        0,
        5,
        { snapCenter: true },
    );
    assert.equal(snapped.x, Number(centeredX.toFixed(3)));
    assert.equal(snapped.snappedCenterX, true);

    const clamped = computeMovedImagePosition(image, -99, -99, { snapCenter: false });
    assert.equal(clamped.x, 0);
    assert.equal(clamped.y, 0);
});

test('resizes middle edges along a single axis while corners scale proportionally', () => {
    const image = createPrintImageItem({
        id: 'img-1',
        src: 'data:image/png;base64,a',
        naturalWidth: 800,
        naturalHeight: 500,
    }, []);

    // Corner resize (se) scales both width and height proportionally
    const grownSE = computeResizedImageFrame(image, 'se', 10, 0);
    assert.equal(grownSE.x, image.x);
    assert.equal(grownSE.y, image.y);
    assert.ok(grownSE.width > image.width);
    assert.ok(grownSE.height > image.height);

    // Middle-left handle (w) adjusts ONLY x and width, leaving height unchanged
    const shrunkW = computeResizedImageFrame(image, 'w', 5, 10);
    assert.ok(shrunkW.x > image.x);
    assert.ok(shrunkW.width < image.width);
    assert.equal(shrunkW.height, image.height);
    assert.equal(shrunkW.y, image.y);
    assert.ok(Math.abs((shrunkW.x + shrunkW.width) - (image.x + image.width)) < 0.02);

    // Middle-bottom handle (s) adjusts ONLY height, leaving x and width unchanged
    const tallerS = computeResizedImageFrame(image, 's', 12, 8);
    assert.equal(tallerS.x, image.x);
    assert.equal(tallerS.width, image.width);
    assert.equal(tallerS.y, image.y);
    assert.ok(tallerS.height > image.height);
});

test('applies top and side margin helpers and centers horizontally', () => {
    const image = createPrintImageItem({
        id: 'img-1',
        src: 'data:image/png;base64,a',
        naturalWidth: 800,
        naturalHeight: 500,
    }, []);

    const moved = applyTopMarginPx({ ...image, x: 5 }, 180);
    assert.equal(Math.round((moved.y / 100) * A4_HEIGHT_PX), 180);

    const centered = centerImageHorizontally(moved);
    assert.equal(centered.x, Number(((100 - moved.width) / 2).toFixed(3)));

    const resizedByMargin = applySideMarginPx(centered, 150);
    assert.equal(getImageMarginMetrics(resizedByMargin).sidePx, 150);
});
