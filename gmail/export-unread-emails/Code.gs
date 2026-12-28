function exportUnreadToSheet() {
  const props = PropertiesService.getScriptProperties();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  const headers = ['Date', 'From', 'Subject', 'Labels', 'Thread ID', 'Link'];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }

  const query = 'is:unread';
  const batchSize = 50;
  const maxMs = 4.5 * 60 * 1000;
  const startTime = Date.now();
  const propKey = 'UNREAD_EXPORT_START';

  let start = Number(props.getProperty(propKey) || '0');

  while (Date.now() - startTime < maxMs) {
    const threads = GmailApp.search(query, start, batchSize);
    if (!threads || threads.length === 0) {
      props.deleteProperty(propKey);
      Logger.log('Done. Total rows: ' + (sheet.getLastRow() - 1));
      return;
    }

    const rows = threads.map(thread => {
      const messages = thread.getMessages();
      const lastMsg = messages[messages.length - 1];
      const labels = thread.getLabels().map(l => l.getName()).join(', ');
      const id = thread.getId();

      return [
        lastMsg ? lastMsg.getDate() : thread.getLastMessageDate(),
        lastMsg ? lastMsg.getFrom() : '',
        thread.getFirstMessageSubject(),
        labels,
        id,
        'https://mail.google.com/mail/u/0/#inbox/' + id
      ];
    });

    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
    SpreadsheetApp.flush();

    start += threads.length;
    props.setProperty(propKey, String(start));

    if (threads.length < batchSize) {
      props.deleteProperty(propKey);
      Logger.log('Done. Total rows: ' + (sheet.getLastRow() - 1));
      return;
    }
  }

  Logger.log('Paused at offset ' + start + '. Run exportUnreadToSheet() again to continue.');
}

function resetUnreadExport() {
  PropertiesService.getScriptProperties().deleteProperty('UNREAD_EXPORT_START');
  Logger.log('Reset UNREAD_EXPORT_START to 0.');
}