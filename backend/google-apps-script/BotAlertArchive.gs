var ALERT_ARCHIVE_HEADERS = [
  '_id',
  'key',
  'alertType',
  'codeSettingId',
  'botSettingId',
  'recordId',
  'runDate',
  'text',
  'scheduledAt',
  'status',
  'attempts',
  'lastError',
  'sentAt',
  'createdAt',
  'updatedAt'
];

function doPost(event) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var payload = JSON.parse(event.postData.contents);
    var properties = PropertiesService.getScriptProperties();
    var expectedSecret = properties.getProperty('BOT_ALERT_ARCHIVE_SECRET');
    var spreadsheetId = properties.getProperty('BOT_ALERT_SPREADSHEET_ID');
    if (!expectedSecret || payload.secret !== expectedSecret) {
      return respond({ ok: false, error: 'Unauthorized' });
    }
    if (!spreadsheetId) {
      return respond({ ok: false, error: 'BOT_ALERT_SPREADSHEET_ID is not configured' });
    }
    if (!Array.isArray(payload.headers) || !Array.isArray(payload.rows)
      || JSON.stringify(payload.headers) !== JSON.stringify(ALERT_ARCHIVE_HEADERS)
      || payload.rows.length > 500) {
      return respond({ ok: false, error: 'Invalid Bot Alert archive batch' });
    }
    if (payload.rows.some(function (row) {
      return !Array.isArray(row) || row.length !== payload.headers.length || !String(row[1] || '');
    })) {
      return respond({ ok: false, error: 'Bot Alert row shape or idempotency key is invalid' });
    }

    lock.waitLock(30000);
    locked = true;
    var spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    var sheetName = String(payload.sheetTab || 'Bot Alerts').trim();
    if (!sheetName || sheetName.length > 100) {
      return respond({ ok: false, error: 'Invalid Bot Alert sheet tab name' });
    }
    var sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
    var headerRange = sheet.getRange(1, 1, 1, ALERT_ARCHIVE_HEADERS.length);
    var currentHeaders = headerRange.getValues()[0];
    if (currentHeaders.every(function (value) { return !value; })) {
      headerRange.setValues([ALERT_ARCHIVE_HEADERS]);
    } else if (JSON.stringify(currentHeaders) !== JSON.stringify(ALERT_ARCHIVE_HEADERS)) {
      return respond({ ok: false, error: 'The Bot Alert sheet tab has a different header row' });
    }

    var lastRow = sheet.getLastRow();
    var existingKeys = lastRow > 1
      ? sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues().map(function (row) { return row[0]; })
      : [];
    var seenKeys = new Set(existingKeys);
    var newRows = [];
    payload.rows.forEach(function (row) {
      var key = String(row[1]);
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      newRows.push(row.map(function (cell) {
        if (typeof cell !== 'string' || !/^[=+\-@]/.test(cell)) return cell;
        return "'" + cell;
      }));
    });

    if (newRows.length) {
      var firstRow = sheet.getLastRow() + 1;
      var requiredLastRow = firstRow + newRows.length - 1;
      if (requiredLastRow > sheet.getMaxRows()) {
        sheet.insertRowsAfter(sheet.getMaxRows(), requiredLastRow - sheet.getMaxRows());
      }
      sheet.getRange(firstRow, 1, newRows.length, ALERT_ARCHIVE_HEADERS.length).setValues(newRows);
    }
    return respond({ ok: true, acceptedCount: payload.rows.length, appendedCount: newRows.length });
  } catch (error) {
    return respond({ ok: false, error: String(error && error.message || 'Archive request failed') });
  } finally {
    if (locked) lock.releaseLock();
  }
}

function respond(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function authorizeBotAlertArchive() {
  var spreadsheetId = PropertiesService.getScriptProperties()
    .getProperty('BOT_ALERT_SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('BOT_ALERT_SPREADSHEET_ID is not configured');
  return SpreadsheetApp.openById(spreadsheetId).getName();
}
