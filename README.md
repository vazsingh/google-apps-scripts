# Google Apps Scripts

Reusable Google Apps Script utilities for Google Workspace automation, including resumable Gmail-to-Sheets exporters and batch metadata helpers.

## Script

* **Resumable Unread Exporter (`exportUnreadToSheet`)** — Exports unread Gmail threads (`Date`, `From`, `Subject`, `Labels`, `Thread ID`, `Link`) into the active Google Sheet in 50-thread batches. Saves progress in `PropertiesService` so it stops cleanly before Apps Script's 6-minute execution limit and resumes on re-run. Includes `resetUnreadExport()` to clear the saved cursor.

## Importing & Running

* Create a blank Google Sheet and open **Extensions > Apps Script**.
* Copy the contents of `gmail/export-unread-emails/Code.gs` from this repository and paste it into `Code.gs` in the editor, replacing any starter code.
* Optional: if importing `appsscript.json`, open **Project Settings** (gear icon) and check **Show "appsscript.json" manifest file in editor**, then match its contents.
* Save the project (`Ctrl+S` or `Cmd+S`) so Apps Script indexes the functions.
* Select `exportUnreadToSheet` from the function dropdown and click **Run**
* On the first run, approve the OAuth prompt. If Google displays the unverified-app warning for your own project, select **Advanced** / **Go to project (unsafe)** and **Allow**.
* If the execution log reports a pause, run `exportUnreadToSheet` again until it logs **Done**.

## Resetting & Fresh Exports

* Clear the sheet contents and run `resetUnreadExport()` before starting a clean export.
* Edit `query` (for example, `'is:unread in:inbox'`) or `batchSize` in `Code.gs` to narrow the export scope.