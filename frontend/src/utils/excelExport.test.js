import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { exportTableModelsToExcel } from './excelExport.js';

test('exports a styled XLSX with record metadata, totals, and fitted columns', async (context) => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let exportedBlob;
    let downloadedFileName = '';

    globalThis.window = { location: { pathname: '/customer' }, setTimeout };
    globalThis.document = {
        createElement: () => ({
            click() {},
            set download(fileName) {
                downloadedFileName = fileName;
            },
        }),
    };
    URL.createObjectURL = (blob) => {
        exportedBlob = blob;
        return 'blob:test';
    };
    URL.revokeObjectURL = () => {};
    context.after(() => {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
    });

    await exportTableModelsToExcel([{
        name: 'Customer Export',
        columns: ['Customer', 'Amount', 'ID.Customer', 'Customer Count / Old Customer Count'],
        rows: [
            ['A long customer name that should widen the column', '$ 100.50', 'ID-0000001', '2 / 1'],
            ['B', '$ 20.00', 'ID-0000002', '1 / 0'],
        ],
    }], { pathname: '/customer' });

    assert.ok(exportedBlob);
    assert.match(downloadedFileName, /\.xlsx$/);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await exportedBlob.arrayBuffer()));
    const sheet = workbook.getWorksheet('Customer Export');

    assert.equal(sheet.getCell('A2').value, 'Total Records');
    assert.equal(sheet.getCell('B2').value, 2);
    assert.equal(sheet.getCell('B8').value, 120.5);
    assert.equal(sheet.getCell('D8').value, '3 / 1');
    assert.ok(sheet.getColumn(1).width > 12);
    assert.equal(sheet.getCell('A5').fill.fgColor.argb, 'FF1D4ED8');
    assert.equal(sheet.views[0].ySplit, 5);
});
