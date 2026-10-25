import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => typeof window.startDraw)).toBe('function');
});

async function startTestDraw(page, type) {
    await page.evaluate(drawType => {
        const prototype = window.L.Draw.Polyline.prototype;
        if (!prototype._liveMeasurementTestWrapped) {
            const originalEnable = prototype.enable;
            prototype.enable = function (...args) {
                window.liveDrawHandler = this;
                return originalEnable.apply(this, args);
            };
            prototype._liveMeasurementTestWrapped = true;
        }
        window.startDraw(drawType);
    }, type);
}

test('선 기록 중 구간거리와 총거리를 미터로 표시한다', async ({ page }) => {
    await startTestDraw(page, 'polyline');
    const map = page.locator('#map');
    await map.click({ position: { x: 260, y: 250 } });
    await map.hover({ position: { x: 310, y: 250 } });
    await expect(page.locator('.leaflet-draw-tooltip')).toContainText('다음 점을 추가하세요.');
    await map.click({ position: { x: 360, y: 250 } });
    await map.hover({ position: { x: 420, y: 310 } });

    await expect(page.locator('.draw-segment-distance')).toHaveCount(1);
    await expect(page.locator('.draw-segment-distance')).toContainText(/^[\d,.]+m$/);
    expect(await page.locator('.draw-segment-distance').evaluate(element => {
        const style = getComputedStyle(element);
        return { padding: style.padding, color: style.color, background: style.backgroundColor };
    })).toEqual({ padding: '1px 2px', color: 'rgb(255, 32, 32)', background: 'rgb(255, 255, 255)' });
    await expect(page.locator('.leaflet-draw-tooltip .live-draw-measurement')).toContainText(/^총거리 [\d,.]+ m$/);
    await expect(page.locator('.leaflet-draw-tooltip')).toContainText('마지막 점을 다시 누르거나 기록완료를 눌러 저장하세요.');
});

test('면 기록 중 커서와 양 끝점을 점선으로 닫고 임시 면적을 표시한다', async ({ page }) => {
    await startTestDraw(page, 'polygon');
    const map = page.locator('#map');
    await map.click({ position: { x: 260, y: 250 } });
    await map.click({ position: { x: 380, y: 250 } });
    await map.hover({ position: { x: 380, y: 350 } });

    await expect(page.locator('.leaflet-draw-tooltip .live-draw-measurement')).toContainText(/^면적 [\d,.]+ ㎡$/);
    await expect(page.locator('.leaflet-draw-tooltip')).toContainText('다음 점을 추가하세요.');
    await map.click({ position: { x: 380, y: 350 } });
    await map.hover({ position: { x: 300, y: 380 } });
    await expect(page.locator('.leaflet-draw-tooltip')).toContainText('첫 점을 누르거나 기록완료를 눌러 저장하세요.');
    const preview = await page.evaluate(() => ({
        closingPoints: window.liveDrawHandler._livePolygonClosingLine.getLatLngs().length,
        dashArray: window.liveDrawHandler._livePolygonClosingLine.options.dashArray,
        fillOpacity: window.liveDrawHandler._livePolygonFill.options.fillOpacity
    }));
    expect(preview).toEqual({ closingPoints: 3, dashArray: '3 7', fillOpacity: 0.12 });
});

test('그리기 중 Esc는 입력 도형을 유지한 채 기록 취소 확인창을 연다', async ({ page }) => {
    await startTestDraw(page, 'polyline');
    await page.locator('#map').click({ position: { x: 260, y: 250 } });
    await page.keyboard.press('Escape');

    await expect(page.locator('#app-dialog-overlay')).toBeVisible();
    await expect(page.locator('#app-dialog-title')).toHaveText('기록 취소');
    expect(await page.evaluate(() => window.liveDrawHandler._markers.length)).toBe(1);
    await page.locator('#app-dialog-overlay .secondary').click();
    await expect(page.locator('#app-dialog-overlay')).not.toBeVisible();
    expect(await page.evaluate(() => window.liveDrawHandler._markers.length)).toBe(1);
});
