import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUICK_TEACHING_AREAS,
  hasMeaningfulDraft,
  formatLocalIsoDate,
  parseLocalIsoDate,
  parseMeetingDraft,
  upsertMemberPreset,
  parseMemberPresets,
  markdownToPlainText,
  isHeicFile,
  sanitizeFilenamePart,
} from '../src/lib/report-helpers.ts';

describe('領域共備GO 輔助工具 (report-helpers)', () => {
  it('常用教學領域清單涵蓋九大常用領域', () => {
    assert.ok(QUICK_TEACHING_AREAS.includes('國語'));
    assert.ok(QUICK_TEACHING_AREAS.includes('數學'));
    assert.ok(QUICK_TEACHING_AREAS.includes('資訊'));
    assert.equal(QUICK_TEACHING_AREAS.length, 9);
  });

  it('草稿解析與空白防呆：僅預設會議類別不算有效草稿，損壞 JSON 不報錯', () => {
    assert.equal(hasMeaningfulDraft({ meetingType: '社群會議紀錄', teachingArea: '', meetingTopic: '' }), false);
    assert.equal(parseMeetingDraft('not-json'), null);
    assert.equal(parseMeetingDraft(JSON.stringify({ meetingType: '社群會議紀錄' })), null);

    const valid = parseMeetingDraft(
      JSON.stringify({
        teachingArea: '國語',
        meetingType: '備課會議',
        meetingTopic: '閱讀提問設計',
        meetingDateIso: '2026-12-27',
        communityMembers: '陳老師、林老師',
        summary: '## 一、重點\n討論 **提問單** 設計',
        savedAt: 1700000000000,
      })
    );
    assert.ok(valid);
    assert.equal(valid.teachingArea, '國語');
    assert.equal(valid.meetingDateIso, '2026-12-27');
  });

  it('本機日期轉換不因 UTC 時區偏移一天', () => {
    const dt = parseLocalIsoDate('2026-12-27');
    assert.ok(dt);
    assert.equal(formatLocalIsoDate(dt), '2026-12-27');
    assert.equal(parseLocalIsoDate('2026-02-31'), undefined);
    assert.equal(parseLocalIsoDate('bad'), undefined);
  });

  it('常用社群成員記憶：同領域覆蓋、依最新排前、最多保留 3 組', () => {
    let list = [];
    list = upsertMemberPreset(list, '國語', '陳老師、林老師', 1);
    list = upsertMemberPreset(list, '數學', '張老師、王老師', 2);
    list = upsertMemberPreset(list, '自然', '李老師、周老師', 3);
    list = upsertMemberPreset(list, '資訊', '黃老師、吳老師', 4);
    assert.equal(list.length, 3);
    assert.deepEqual(
      list.map((p) => p.area),
      ['資訊', '自然', '數學']
    );
    // 同領域更新會移到最前且不重複
    list = upsertMemberPreset(list, '自然', '李老師、周老師、趙老師', 5);
    assert.equal(list.length, 3);
    assert.equal(list[0].area, '自然');
    assert.equal(list[0].members, '李老師、周老師、趙老師');

    assert.equal(parseMemberPresets(JSON.stringify(list)).length, 3);
    assert.deepEqual(parseMemberPresets('corrupted'), []);
  });

  it('Markdown 轉純文字：清除 ##、**、* 與反引號，保留清楚分段與項目符號', () => {
    const md = `## 一、教學目標\n\n本次討論以 **提取訊息** 與 *推論* 為主。\n\n### 執行項目\n- 調整 **學習單** 版面\n1. 先由 \`小組\` 共學`;
    const plain = markdownToPlainText(md, {
      meetingType: '備課會議',
      meetingTopic: '閱讀策略',
      teachingArea: '國語',
      meetingDateText: '2026-12-27',
      communityMembers: '陳老師、林老師',
    });
    assert.ok(plain.includes('備課會議 — 閱讀策略'));
    assert.ok(plain.includes('領域：國語｜日期：2026-12-27｜成員：陳老師、林老師'));
    assert.ok(plain.includes('【一、教學目標】'));
    assert.ok(plain.includes('【執行項目】'));
    assert.ok(plain.includes('• 調整 學習單 版面'));
    assert.ok(plain.includes('1. 先由 小組 共學'));
    assert.equal(plain.includes('**'), false);
    assert.equal(plain.includes('##'), false);
    assert.equal(plain.includes('`'), false);
  });

  it('HEIC 檔案偵測與檔名安全清理', () => {
    assert.equal(isHeicFile({ name: 'IMG_1024.HEIC', type: '' }), true);
    assert.equal(isHeicFile({ name: 'photo.heif', type: 'image/heif' }), true);
    assert.equal(isHeicFile({ name: 'photo.jpg', type: 'image/jpeg' }), false);
    assert.equal(sanitizeFilenamePart('國語/備課:第1次?'), '國語＿備課＿第1次＿');
    assert.equal(sanitizeFilenamePart('   '), '會議紀錄');
  });
});
