// 本地存储层：`myt-*` 的读写、版本迁移与损坏数据保全。
//
// 约定：
// 1. 值仍然以裸 JSON 存在原键上（老模块直接读 localStorage 也不会失配）；
// 2. 版本写在 `myt-meta:<key>`，不污染业务数据；
// 3. 解析失败把原文挪到 `myt-broken:<key>:<时间戳>` 再返回兜底值，绝不静默清空；
// 4. 写失败（配额、隐私模式）记进 `storageHealth()`，设置页/插件可读取诊断。

import { registerLayer } from './00-layers.js';

const META_PREFIX = 'myt-meta:';
const BROKEN_PREFIX = 'myt-broken:';
const STORES = new Map();
const health = { reads: 0, writes: 0, failures: [], backups: [] };

function storage() {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch (e) { return null; }
}

function noteFailure(op, key, err) {
  health.failures.push({ op, key, at: Date.now(), reason: String((err && err.message) || err || 'unknown') });
  if (health.failures.length > 50) health.failures.shift();
}

function rawGet(key) {
  const ls = storage();
  if (!ls) return null;
  try { health.reads += 1; return ls.getItem(key); } catch (e) { noteFailure('read', key, e); return null; }
}

function rawSet(key, text) {
  const ls = storage();
  if (!ls) { noteFailure('write', key, new Error('localStorage 不可用')); return false; }
  try { ls.setItem(key, text); health.writes += 1; return true; }
  catch (e) { noteFailure('write', key, e); return false; }
}

function rawRemove(key) {
  const ls = storage();
  if (!ls) return false;
  try { ls.removeItem(key); return true; } catch (e) { noteFailure('remove', key, e); return false; }
}

function quarantine(key, raw, err) {
  // 原文先留证据再移除，避免每次启动都因为同一条坏数据降级。
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupKey = BROKEN_PREFIX + key + ':' + stamp;
  const saved = rawSet(backupKey, String(raw));
  if (saved) health.backups.push({ key, backupKey, at: Date.now(), size: String(raw).length });
  rawRemove(key);
  noteFailure('parse', key, err);
  return backupKey;
}

function readJSON(key, fallback) {
  const raw = rawGet(key);
  if (raw == null) return fallback;
  try {
    const value = JSON.parse(raw);
    return value == null ? fallback : value;
  } catch (err) {
    quarantine(key, raw, err);
    return fallback;
  }
}

function writeJSON(key, value) {
  try { return rawSet(key, JSON.stringify(value)); }
  catch (err) { noteFailure('write', key, err); return false; }
}

function removeKey(key) { return rawRemove(key); }

function listKeys(prefix = '') {
  const out = [];
  const ls = storage();
  if (!ls) return out;
  const p = String(prefix);
  try {
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i);
      if (key && key.startsWith(p)) out.push(key);
    }
  } catch (e) { noteFailure('list', prefix, e); }
  return out;
}

function migrateKey(from, to, normalize) {
  const raw = readJSON(from, null);
  if (raw == null) {
    removeKey(to);
    return removeKey(from);
  }
  writeJSON(to, typeof normalize === 'function' ? normalize(raw) : raw);
  return removeKey(from);
}

function versionMeta(key) {
  const meta = readJSON(META_PREFIX + key, null);
  return meta && Number.isFinite(Number(meta.v)) ? Number(meta.v) : 0;
}

function writeVersion(key, version) {
  let meta = null;
  try { meta = JSON.parse(rawGet(META_PREFIX + key) || 'null'); } catch (e) { meta = null; }
  if (!meta || typeof meta !== 'object') meta = {};
  meta.v = Number(version) || 0;
  meta.at = new Date().toISOString();
  rawSet(META_PREFIX + key, JSON.stringify(meta));
}

function defineStore(key, spec = {}) {
  const version = Math.max(0, Number(spec.version) || 0);
  const entry = {
    key: String(key),
    version,
    fallback: spec.fallback === undefined ? null : spec.fallback,
    normalize: typeof spec.normalize === 'function' ? spec.normalize : null,
  };
  STORES.set(entry.key, entry);
  return entry;
}

function loadStore(key) {
  const entry = STORES.get(String(key));
  if (!entry) return readJSON(key, null);
  // 从未写过这个键：返回兜底但不落盘，避免给老用户凭空生成空键。
  const raw = rawGet(entry.key);
  if (raw == null) return entry.fallback;
  let value;
  try {
    value = JSON.parse(raw);
    if (value == null) value = entry.fallback;
  } catch (err) {
    quarantine(entry.key, raw, err);
    return entry.fallback;
  }
  const from = versionMeta(entry.key);
  if (from >= entry.version) return value;
  if (!entry.normalize) { writeVersion(entry.key, entry.version); return value; }
  try {
    const next = entry.normalize(value, from);
    if (next === null || next === undefined) return value;  // 迁移判定无效数据：保留原样
    writeJSON(entry.key, next);
    writeVersion(entry.key, entry.version);
    return next;
  } catch (err) {
    // 迁移失败不覆盖、不降级：保留原数据，下次启动可重试。
    noteFailure('migrate', entry.key, err);
    return value;
  }
}

function saveStore(key, value) {
  const ok = writeJSON(key, value);
  const entry = STORES.get(String(key));
  if (ok && entry && versionMeta(key) < entry.version) writeVersion(key, entry.version);
  return ok;
}

function resetStore(key) {
  STORES.delete(String(key));
  removeKey(META_PREFIX + key);
  return removeKey(key);
}

function storeVersion(key) { return versionMeta(key); }

function storageHealth() {
  return {
    reads: health.reads,
    writes: health.writes,
    failures: health.failures.slice(),
    backups: health.backups.slice(),
  };
}

// 启动迁移：只做形状收敛，不改语义。新增键或改结构时在这里登记版本。
function migrateKnownKeys() {
  defineStore('myt-subs', {
    version: 2,
    fallback: [],
    /* 这里只收敛「非对象条目」——「这条订阅还认不认得节目」要靠目录，交给 06 在目录
       就绪后判断（老记录可能只有 `feedUrl`、没有 `key`，在这一层删就等于丢用户订阅）。
       形状（对象/数组）由 06 的 `asArr` 兜住，不在这里清空。 */
    normalize: value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : null),
  });
  defineStore('myt-progress', {
    version: 3,
    fallback: {},
    /* v3：数组不是进度表（历史页会按 0/1/2 当节目键，渲染出标题为 `undefined` 的死行），
       直接收敛成空表；每条记录的 t/d 收敛成有限数字，`{"t":"abc"}` 这种不会再把
       「听到 00:00」「0 小时」算进统计。 */
    normalize: value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
      const out = {};
      const num = v => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      };
      Object.keys(value).forEach(key => {
        const item = value[key];
        if (!item || typeof item !== 'object' || Array.isArray(item)) return;
        out[key] = Object.assign({}, item, { t: num(item.t), d: item.d == null ? item.d : num(item.d) });
      });
      return out;
    },
  });
  defineStore('myt-bookmarks', {
    version: 2,
    fallback: [],
    normalize: value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : null),
  });
  defineStore('myt-notes', {
    version: 2,
    fallback: {},
    normalize: value => (value && typeof value === 'object' ? value : null),
  });
  /* 「读过文字稿」的记录：{ 'slug:ep': 时间戳 }。只有形状收敛，
     每条的值是数字（时间戳），不是对象，所以单独登记一张表。 */
  defineStore('myt-read', {
    version: 1,
    fallback: {},
    normalize: value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const out = {};
      Object.keys(value).forEach(key => {
        const at = Number(value[key]);
        if (key && Number.isFinite(at) && at > 0) out[key] = at;
      });
      return out;
    },
  });
  /* 阅读页排版偏好：{ fs, lh, serif, zoom }。老的直接 setItem 写法和新写法共用同一个键，
     版本 1 只做形状收敛，字段缺省由 21-mobile-shell 的默认值兜底。 */
  defineStore('myt-rd-type', {
    version: 1,
    fallback: null,
    normalize: value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const out = {};
      if (Number.isFinite(Number(value.fs))) out.fs = Math.min(24, Math.max(14, Number(value.fs)));
      if (Number.isFinite(Number(value.lh))) out.lh = Math.min(2.1, Math.max(1.3, Number(value.lh)));
      if (typeof value.serif === 'boolean') out.serif = value.serif;
      if (typeof value.zoom === 'boolean') out.zoom = value.zoom;
      return out;
    },
  });
  /* 播客库视图形态：'wall' | 'grid' | 'list'（cover-tint 主题的三形态）。
     底栏任何一次点击都不改它，所以必须落盘；坏值回落 'wall'。 */
  defineStore('myt-lib-view', {
    version: 1,
    fallback: 'wall',
    normalize: value => (['wall', 'grid', 'list'].includes(value) ? value : null),
  });
  /* 自定义主题：{ css, html, enabled, updatedAt, presets[], activeId }。
     以前 13-theme 直接 setItem/JSON.parse，坏数据只会抛异常被 catch 吞掉；收进这里之后
     解析失败进 myt-broken 留证据，presets 里 id 为空或形状不对的卡被剔掉。
     注意只做「形状收敛」：skeleton 的语义归一在 13 层（normalizePresetSkeleton），
     基础服务不反向依赖功能域，所以这里原样透传。 */
  defineStore('myt-theme-custom', {
    version: 1,
    fallback: null,
    normalize: value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const presets = Array.isArray(value.presets) ? value.presets
        .filter(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim())
        .map(item => {
          const out = { ...item, id: String(item.id) };
          ['css', 'html', 'cssMobile', 'name', 'scope', 'rev'].forEach(field => {
            if (typeof out[field] !== 'string') out[field] = field === 'name' ? '自定义主题' : '';
          });
          return out;
        }) : [];
      const activeId = typeof value.activeId === 'string' ? value.activeId : '';
      return {
        css: typeof value.css === 'string' ? value.css : '',
        html: typeof value.html === 'string' ? value.html : '',
        enabled: !!value.enabled,
        updatedAt: Number(value.updatedAt) || 0,
        presets,
        activeId,
      };
    },
  });
  const result = { migrated: [], failed: [] };
  STORES.forEach(entry => {
    const before = versionMeta(entry.key);
    try {
      loadStore(entry.key);
      if (versionMeta(entry.key) > before) result.migrated.push(entry.key);
    } catch (err) { result.failed.push(entry.key); }
  });
  return result;
}

export {
  defineStore, loadStore, migrateKnownKeys, saveStore, storageHealth, storeVersion, resetStore,
  listKeys, migrateKey, readJSON, removeKey, writeJSON,
};
registerLayer('15-store', {
  defineStore, loadStore, migrateKnownKeys, saveStore, storageHealth, storeVersion, resetStore,
  listKeys, migrateKey, readJSON, removeKey, writeJSON,
});
