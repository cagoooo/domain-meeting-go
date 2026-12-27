import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldNotifyClientEvent,
  photoErrorNotifyStatus,
} from '../lib/notify-policy.js';

describe('領域共備GO 通知降噪規則 (notify-policy)', () => {
  it('一般流程關卡（started / success）不發即時通知，統一進每日摘要', () => {
    assert.equal(
      shouldNotifyClientEvent({ status: 'started', stage: 'photo-description', message: 'Generating 2 photo descriptions' }),
      false
    );
    assert.equal(
      shouldNotifyClientEvent({ status: 'success', stage: 'summary-generation', message: 'ok' }),
      false
    );
  });

  it('額度上限、未登入、格式不符、離線斷網等非系統錯誤，即使舊版前端標成 failed 也不發即時通知', () => {
    const noisyMessages = [
      '今天會議摘要次數已用完（每天 3 次），台北時間午夜後重新計算。',
      '使用次數已達每小時上限，請稍後再試。',
      'functions/resource-exhausted',
      '請先用 Google 帳號登入後再使用 AI 功能。',
      'Unauthenticated',
      '照片格式不正確或檔案過大',
      'functions/invalid-argument',
      'Failed to fetch',
      'NetworkError when attempting to fetch resource.',
      'functions/unavailable',
    ];
    for (const message of noisyMessages) {
      assert.equal(
        shouldNotifyClientEvent({ status: 'failed', stage: 'summary-generation', message }),
        false,
        `應該過濾噪音訊息: ${message}`
      );
    }
  });

  it('真正的前端執行期錯誤與系統異常一定要即時通知', () => {
    assert.equal(
      shouldNotifyClientEvent({
        status: 'failed',
        stage: 'window-error',
        message: "TypeError: Cannot read properties of undefined (reading 'summary')",
      }),
      true
    );
    assert.equal(
      shouldNotifyClientEvent({
        status: 'failed',
        stage: 'unhandled-rejection',
        message: 'ChunkLoadError: Loading chunk 42 failed',
      }),
      true
    );
    assert.equal(
      shouldNotifyClientEvent({
        status: 'failed',
        stage: 'summary-generation',
        message: 'deadline-exceeded: function timed out after 120s',
      }),
      true
    );
    assert.equal(
      shouldNotifyClientEvent({
        status: 'warning',
        stage: 'export',
        message: 'Word 轉檔發生未預期格式異常',
      }),
      true
    );
  });

  it('照片描述失敗分類：Safety Block 降為 warning（僅推 Chat 不佔 LINE），其餘服務異常為 failed', () => {
    assert.equal(photoErrorNotifyStatus('safety-blocked'), 'warning');
    assert.equal(photoErrorNotifyStatus('billing-depleted'), 'failed');
    assert.equal(photoErrorNotifyStatus('rate-limited'), 'failed');
    assert.equal(photoErrorNotifyStatus('other'), 'failed');
  });
});
