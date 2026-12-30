const fmt = require('./format')
const cats = require('./categories')

const STORAGE_KEY = 'ledger_records_v1'
const BACKUP_APP = 'wx-ledger'
const BACKUP_VERSION = 5
const MAX_AMOUNT = 99999999.99 // 与记一笔页输入限制一致（8 位整数 + 2 位小数）

// YYYY-MM-DD 且是真实存在的日期
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const p = s.split('-').map(Number)
  const d = new Date(p[0], p[1] - 1, p[2])
  return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2]
}

function isKnownCategory(type, key) {
  return cats.getCategories(type).some(c => c.key === key)
}

function getRecords() {
  try {
    const list = wx.getStorageSync(STORAGE_KEY)
    return Array.isArray(list) ? list : []
  } catch (e) {
    console.warn('读取账单失败', e)
    return []
  }
}

function saveRecords(list) {
  try {
    wx.setStorageSync(STORAGE_KEY, list)
  } catch (e) {
    console.warn('保存账单失败', e)
  }
}

function genId() {
  return Date.now() + '-' + Math.random().toString(36).slice(2, 7)
}

function normalizeAmount(a) {
  return fmt.fromCents(fmt.toCents(a))
}

// record: { type, amount, category, date, note }
function addRecord(record) {
  const list = getRecords()
  const item = {
    id: genId(),
    type: record.type === 'income' ? 'income' : 'expense',
    amount: normalizeAmount(record.amount),
    category: record.category,
    date: record.date,
    note: record.note || '',
    createdAt: Date.now()
  }
  list.push(item)
  saveRecords(list)
  return item
}

function updateRecord(id, patch) {
  const list = getRecords()
  const next = list.map(r => {
    if (r.id !== id) return r
    const merged = Object.assign({}, r, patch)
    merged.amount = normalizeAmount(merged.amount)
    merged.note = merged.note || ''
    return merged
  })
  saveRecords(next)
}

function removeRecord(id) {
  saveRecords(getRecords().filter(r => r.id !== id))
}

function getRecord(id) {
  return getRecords().find(r => r.id === id) || null
}

function clearRecords() {
  saveRecords([])
}

// ---- 备份导出 / 导入 ----

function buildBackup() {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    count: getRecords().length,
    categories: cats.getCustomCategories(),
    deletedCategories: cats.getDeletedBuiltinKeys(),
    categoryOverrides: cats.getCategoryOverrides(),
    categoryOrder: cats.getCategoryOrder(),
    records: getRecords()
  }
}

// 备份导入自定义分类
function importCategories(rawList) {
  return cats.importCustomCategories(rawList)
}

// 备份导入被删除的内置分类标记
function importDeletedCategories(rawList) {
  return cats.importDeletedBuiltinKeys(rawList)
}

// 备份导入内置分类的名称/图标/颜色修改
function importCategoryOverrides(rawObj) {
  return cats.importCategoryOverrides(rawObj)
}

// 备份导入分类排序
function importCategoryOrder(rawObj) {
  return cats.importCategoryOrder(rawObj)
}

// 某分类被多少笔账单使用
function countCategoryUsage(type, key) {
  return getRecords().filter(r => r.type === type && r.category === key).length
}

// 把某分类下的账单迁移到另一个分类（删除自定义分类时兜底到「其他」）
function migrateCategory(type, oldKey, newKey) {
  const list = getRecords()
  let changed = 0
  list.forEach(r => {
    if (r.type === type && r.category === oldKey) {
      r.category = newKey
      changed++
    }
  })
  if (changed > 0) saveRecords(list)
  return changed
}

// 校验并清洗一条记录，非法返回 null
function sanitizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.type !== 'expense' && raw.type !== 'income') return null
  const amount = Number(raw.amount)
  if (!isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null
  if (!isValidDate(raw.date)) return null
  const type = raw.type
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : genId(),
    type,
    amount: normalizeAmount(amount),
    category: typeof raw.category === 'string' && isKnownCategory(type, raw.category)
      ? raw.category
      : (type === 'income' ? 'other_income' : 'other_expense'),
    date: raw.date,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 60) : '',
    createdAt: Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0
      ? Number(raw.createdAt)
      : Date.now()
  }
}

// mode: 'merge' 合并（按 id 去重） | 'replace' 覆盖
function importRecords(rawList, mode) {
  if (!Array.isArray(rawList)) throw new Error('备份内容不是记录列表')
  const base = mode === 'replace' ? [] : getRecords()
  const seen = {}
  const result = base.slice()
  base.forEach(r => { seen[r.id] = true })

  let imported = 0
  let skipped = 0
  rawList.forEach((raw, i) => {
    const rec = sanitizeRecord(raw)
    if (!rec) {
      skipped++
      return
    }
    if (seen[rec.id]) {
      skipped++ // 已存在（同 id），重复导入时跳过
      return
    }
    // 极端情况下兜底去重
    let id = rec.id
    while (seen[id]) id = rec.id + '-' + i
    rec.id = id
    seen[id] = true
    result.push(rec)
    imported++
  })

  saveRecords(result)
  return { imported, skipped, total: result.length }
}

// ---- 纯计算 ----

function recordsOfMonth(list, ym) {
  return list.filter(r => fmt.monthOf(r.date) === ym)
}

function summarize(list) {
  let expenseCents = 0
  let incomeCents = 0
  list.forEach(r => {
    const c = fmt.toCents(r.amount)
    if (r.type === 'income') incomeCents += c
    else expenseCents += c
  })
  return {
    expenseCents,
    incomeCents,
    balanceCents: incomeCents - expenseCents,
    expense: fmt.fromCents(expenseCents),
    income: fmt.fromCents(incomeCents),
    balance: fmt.fromCents(incomeCents - expenseCents)
  }
}

function groupByDay(list) {
  const map = {}
  list.forEach(r => {
    if (!map[r.date]) map[r.date] = []
    map[r.date].push(r)
  })
  return Object.keys(map)
    .sort((a, b) => (a < b ? 1 : -1))
    .map(date => {
      const items = map[date].slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      const sum = summarize(items)
      return {
        date,
        dayLabel: fmt.dayLabel(date),
        weekday: fmt.weekdayLabel(date),
        expenseCents: sum.expenseCents,
        incomeCents: sum.incomeCents,
        items
      }
    })
}

module.exports = {
  STORAGE_KEY,
  BACKUP_APP,
  BACKUP_VERSION,
  MAX_AMOUNT,
  getRecords,
  saveRecords,
  addRecord,
  updateRecord,
  removeRecord,
  getRecord,
  clearRecords,
  buildBackup,
  importCategories,
  importDeletedCategories,
  importCategoryOverrides,
  importCategoryOrder,
  countCategoryUsage,
  migrateCategory,
  sanitizeRecord,
  importRecords,
  recordsOfMonth,
  summarize,
  groupByDay
}
