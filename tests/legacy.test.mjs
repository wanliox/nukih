import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  LegacyArchiveError,
  collectLegacyFiles,
  parseIndexRows,
  parseLegacyDocument,
  parseManifest,
  renderIndex,
  renderManifest,
  sha256,
  verifyLegacyArchive,
} from '../src/legacy.js';

const SAMPLE = [
  '第六届中国（厦门）国际跨境电商展览会将凸显对接实效',
  '',
  '更新时间：09-24 2026-09-24 00:29(UTC+8)',
  '',
  '栏目：AI Builders Digest　主题：第六届中国（厦门）国际跨境电商展览会将凸显对接实效',
  '',
  '摘要',
  '中新网厦门5月27日电 (林永传)27日在厦门举行的中跨展新闻通气会通报。',
  '',
  '正文',
  '中新网厦门5月27日电 (林永传)27日在厦门举行的中跨展新闻通气会通报。',
  '',
  '展会期间将举办20余场高品质配套活动。',
  '',
  '(完)',
  '',
  '黑芝麻智能 A1000 芯片商用，大算力、低功耗。',
  '| 来源：https://github.com/example/repo/blob/main/first.md',
  '',
  '柔性电池技术突破，可穿戴设备续航能力实现翻倍提升。',
  '| 来源：https://github.com/example/repo/commit/abc123',
  '',
].join('\r\n');
