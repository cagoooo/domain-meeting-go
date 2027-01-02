import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GEMINI_SKILL_SHARE_URL,
  GEMINI_SKILL_GUIDE_URL,
  safeSkillUrl,
} from '../src/lib/gemini-skill.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const EXPECTED_SHARE_URL =
  'https://gemini.google.com/customize/skills/d/1beXe1gDOwFzQVwGt4nx9jDYjpQWHrpWJ?usp=sharing';

function read(relPath) {
  return readFileSync(resolve(ROOT, relPath), 'utf8');
}

describe('領域共備GO 主站 Gemini 技能一鍵分享連結回歸鎖定', () => {
  it('單一來源常數精確指向目標分享連結，且白名單防範外部網址注入', () => {
    assert.equal(GEMINI_SKILL_SHARE_URL, EXPECTED_SHARE_URL);
    assert.equal(GEMINI_SKILL_GUIDE_URL, 'https://cagoooo.github.io/domain-meeting-go-skill/');
    assert.equal(safeSkillUrl(EXPECTED_SHARE_URL), EXPECTED_SHARE_URL);
    assert.equal(safeSkillUrl('https://evil.example.com/phish'), EXPECTED_SHARE_URL);
    assert.equal(safeSkillUrl('javascript:alert(1)'), EXPECTED_SHARE_URL);
    assert.equal(safeSkillUrl(undefined), EXPECTED_SHARE_URL);
  });

  it('前端與文件全面同步為一鍵分享超連結', () => {
    assert.ok(read('src/app/page.tsx').includes('GEMINI_SKILL_SHARE_URL'), 'page.tsx 應引用 GEMINI_SKILL_SHARE_URL');
    assert.ok(read('src/app/layout.tsx').includes('GEMINI_SKILL_SHARE_URL'), 'layout.tsx 應引用 GEMINI_SKILL_SHARE_URL');
    assert.ok(read('public/llms.txt').includes(EXPECTED_SHARE_URL), 'public/llms.txt 缺少目標分享超連結');
    assert.ok(read('README.md').includes(EXPECTED_SHARE_URL), 'README.md 缺少目標分享超連結');
  });

  it('全站前端與文件徹底移除舊式下載 ZIP／手動上傳文案與新明錯字', () => {
    const forbidden = [
      '下載技能檔',
      '前往下載技能',
      '建立（Create）',
      '上傳（Upload）',
      '建立 ▾',
      'download="SKILL.md"',
      'domain-meeting-report.zip',
      '可直接下載後匯入',
      'window.open(',
      '新明',
    ];
    for (const file of ['src/app/page.tsx', 'src/app/layout.tsx', 'src/lib/gemini-skill.ts', 'public/llms.txt', 'README.md']) {
      const text = read(file);
      for (const word of forbidden) {
        assert.equal(text.includes(word), false, `${file} 不應再出現禁用字串：${word}`);
      }
    }
  });

  it('保留既有匿名統計鍵名 skillClick 以維持歷史統計連續性', () => {
    assert.ok(read('src/lib/usage-stats.ts').includes("'skillClick'"));
    assert.ok(read('src/app/page.tsx').includes("trackStat('skillClick')"));
  });
});
