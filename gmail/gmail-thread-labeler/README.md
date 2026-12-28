# Gmail Thread Labeler

A Google Apps Script utility that applies a configured Gmail label to threads matching a search query in resumable batches. It saves progress in `ScriptProperties`, paginates with a date cursor, throttles and retries transient errors with backoff, and schedules continuation triggers to stay within runtime and quota limits.

## What It Does

* Searches Gmail using a configurable query (`from:info@whatevermailingservice.co.uk` by default).
* Applies an existing user label (`the label name here` by default) in capped chunks.
* Checkpoints `beforeEpochSec`, recent `seenIds`, and `totalLabeled` in `ScriptProperties` so timeouts do not lose progress.
* Retries transient rate-limit and server errors with exponential backoff and jitter.
* Schedules a one-off continuation trigger if more threads remain, and clears saved state on completion.

## How to Run It

* Open [script.google.com](https://script.google.com) and create a new project.
* Paste the script into `Code.gs` and update `CONFIG` (`query`, `labelName`, limits, and trigger settings) if needed.
* Save the project and run `labelParentMailEmails` once from the editor toolbar.
* Approve the Google account permissions prompt for Gmail and script triggers.
* Monitor progress in **Executions**; if `autoScheduleContinuation` is enabled, remaining batches continue automatically until finished.
* To start over from scratch, run `resetParentMailLabelState`.