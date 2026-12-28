/**
 * Name: Resumable Gmail Thread Labeler
 * Description: A Google Apps Script utility that applies a configured Gmail
 * label to threads matching a search query in resumable batches. It saves
 * progress in ScriptProperties, paginates with a date cursor, throttles and
 * retries transient errors with backoff, and schedules continuation triggers
 * to stay within runtime and quota limits.
 * Copyright (c) 2026 Vaz Singh (github.com/vazsingh/). All rights reserved.
 * Provided "as is", without warranty of any kind.
 */

const CONFIG = {
  query: 'from:info@parentmail.co.uk',
  labelName: "St Andrew's School",
  searchPageSize: 100,
  labelChunkSize: 50,
  maxThreadsPerRun: 400,
  maxRuntimeMs: 4.5 * 60 * 1000,
  retryBaseMs: 1000,
  maxRetries: 4,
  stateKey: 'PARENTMAIL_LABEL_CURSOR_V1',
  triggerHandler: 'labelParentMailEmails',
  autoScheduleContinuation: true,
  continuationDelayMs: 60 * 1000,
};

function labelParentMailEmails() {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();

  const label = getLabelWithRetry(CONFIG.labelName);
  if (!label) {
    throw new Error(`Label not found: "${CONFIG.labelName}"`);
  }

  let state = loadState(props);
  let totalLabeled = state.totalLabeled || 0;
  let processedInRun = 0;
  let completed = false;

  clearExistingContinuationTriggers();

  while (processedInRun < CONFIG.maxThreadsPerRun) {
    if (Date.now() - startTime >= CONFIG.maxRuntimeMs) {
      break;
    }

    const searchQuery = buildPagedQuery(CONFIG.query, state.beforeEpochSec);
    const threads = searchThreadsWithRetry(searchQuery, CONFIG.searchPageSize);

    if (threads.length === 0) {
      completed = true;
      break;
    }

    const unseen = [];
    for (const thread of threads) {
      const id = thread.getId();
      if (!state.seenIds.includes(id)) {
        unseen.push(thread);
      }
    }

    if (unseen.length === 0) {
      const oldestSec = getOldestThreadEpochSec(threads);
      if (oldestSec === null || oldestSec === state.beforeEpochSec) {
        completed = true;
        break;
      }
      state.beforeEpochSec = oldestSec;
      state.seenIds = [];
      saveState(props, state);
      continue;
    }

    const remainingQuota = CONFIG.maxThreadsPerRun - processedInRun;
    const batch = unseen.slice(0, remainingQuota);

    for (let i = 0; i < batch.length; i += CONFIG.labelChunkSize) {
      if (Date.now() - startTime >= CONFIG.maxRuntimeMs) {
        break;
      }

      const chunk = batch.slice(i, i + CONFIG.labelChunkSize);
      addLabelWithRetry(label, chunk);

      for (const thread of chunk) {
        state.seenIds.push(thread.getId());
      }
      if (state.seenIds.length > 500) {
        state.seenIds = state.seenIds.slice(-500);
      }

      totalLabeled += chunk.length;
      processedInRun += chunk.length;
      state.totalLabeled = totalLabeled;
      saveState(props, state);
    }

    const oldestInBatchSec = getOldestThreadEpochSec(batch);
    if (oldestInBatchSec !== null) {
      state.beforeEpochSec = oldestInBatchSec;
      saveState(props, state);
    }

    if (threads.length < CONFIG.searchPageSize && unseen.length <= batch.length) {
      completed = true;
      break;
    }
  }

  if (completed) {
    props.deleteProperty(CONFIG.stateKey);
    Logger.log(`Completed. Total threads labeled: ${totalLabeled}.`);
    return;
  }

  saveState(props, state);
  Logger.log(
    `Paused at ${totalLabeled} total thread(s) labeled (${processedInRun} this run).`
  );

  if (CONFIG.autoScheduleContinuation) {
    ScriptApp.newTrigger(CONFIG.triggerHandler)
      .timeBased()
      .after(CONFIG.continuationDelayMs)
      .create();
    Logger.log('Scheduled continuation trigger.');
  }
}

function resetParentMailLabelState() {
  PropertiesService.getScriptProperties().deleteProperty(CONFIG.stateKey);
  clearExistingContinuationTriggers();
  Logger.log('Reset saved state and continuation triggers.');
}

function buildPagedQuery(baseQuery, beforeEpochSec) {
  if (!beforeEpochSec) {
    return baseQuery;
  }
  return `${baseQuery} before:${beforeEpochSec + 1}`;
}

function getOldestThreadEpochSec(threads) {
  let oldestMs = null;
  for (const thread of threads) {
    const ms = thread.getLastMessageDate().getTime();
    if (oldestMs === null || ms < oldestMs) {
      oldestMs = ms;
    }
  }
  return oldestMs === null ? null : Math.floor(oldestMs / 1000);
}

function loadState(props) {
  const raw = props.getProperty(CONFIG.stateKey);
  if (!raw) {
    return { beforeEpochSec: null, seenIds: [], totalLabeled: 0 };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      beforeEpochSec: parsed.beforeEpochSec || null,
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds : [],
      totalLabeled: Number(parsed.totalLabeled) || 0,
    };
  } catch (e) {
    return { beforeEpochSec: null, seenIds: [], totalLabeled: 0 };
  }
}

function saveState(props, state) {
  props.setProperty(CONFIG.stateKey, JSON.stringify(state));
}

function clearExistingContinuationTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (const trigger of triggers) {
    if (trigger.getHandlerFunction() === CONFIG.triggerHandler) {
      ScriptApp.deleteTrigger(trigger);
    }
  }
}

function getLabelWithRetry(name) {
  return withRetry(() => GmailApp.getUserLabelByName(name));
}

function searchThreadsWithRetry(query, pageSize) {
  return withRetry(() => GmailApp.search(query, 0, pageSize));
}

function addLabelWithRetry(label, threads) {
  return withRetry(() => label.addToThreads(threads));
}

function withRetry(fn) {
  let attempt = 0;
  while (true) {
    try {
      return fn();
    } catch (err) {
      attempt += 1;
      const msg = String(err && err.message ? err.message : err);
      const isTransient =
        /rate limit|quota|too many|service invoked too many times|backend error|internal error|timed out|429|500|502|503|504/i.test(
          msg
        );
      if (!isTransient || attempt > CONFIG.maxRetries) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 400);
      const sleepMs = CONFIG.retryBaseMs * Math.pow(2, attempt - 1) + jitter;
      Utilities.sleep(sleepMs);
    }
  }
}