# Google Apps Scripts

Reusable Google Apps Script utilities for Google Workspace automation, including resumable Gmail-to-Sheets exporters and batch metadata helpers.

## Scripts

### gmail/export-unread-emails ###

* **Resumable Unread Exporter (`exportUnreadToSheet`)** — Exports unread Gmail threads (`Date`, `From`, `Subject`, `Labels`, `Thread ID`, `Link`) into the active Google Sheet in 50-thread batches. Saves progress in `PropertiesService` so it stops cleanly before Apps Script's 6-minute execution limit and resumes on re-run. Includes `resetUnreadExport()` to clear the saved cursor.