const EXPENSE_CATEGORIES = [
  { key: 'food', name: '餐饮', icon: '🍜', color: '#ff8a3d' },
  { key: 'transport', name: '交通', icon: '🚌', color: '#3d8bff' },
  { key: 'shopping', name: '购物', icon: '🛍️', color: '#f25ec0' },
  { key: 'housing', name: '居住', icon: '🏠', color: '#7a6cff' },
  { key: 'entertainment', name: '娱乐', icon: '🎮', color: '#19b8a6' },
  { key: 'medical', name: '医疗', icon: '💊', color: '#f05b5b' },
  { key: 'education', name: '教育', icon: '📚', color: '#e0a800' },
  { key: 'other_expense', name: '其他', icon: '📦', color: '#8f959e' }
]

const INCOME_CATEGORIES = [
  { key: 'salary', name: '工资', icon: '💼', color: '#07c160' },
  { key: 'bonus', name: '奖金', icon: '🎁', color: '#ff8a3d' },
  { key: 'invest', name: '理财', icon: '📈', color: '#3d8bff' },
  { key: 'parttime', name: '兼职', icon: '💡', color: '#7a6cff' },
  { key: 'other_income', name: '其他', icon: '💰', color: '#8f959e' }
]

const CATEGORIES = {
  expense: EXPENSE_CATEGORIES,
  income: INCOME_CATEGORIES
}

const OTHER_KEY = {
  expense: 'other_expense',
  income: 'other_income'
}

const FALLBACK = { key: 'unknown', name: '未分类', icon: '❓', color: '#b0b5bd' }

const CUSTOM_STORAGE_KEY = 'ledger_custom_categories_v1'
const DELETED_STORAGE_KEY = 'ledger_deleted_builtin_categories_v1'
const CUSTOM_KEY_PREFIX = 'c_'
const NAME_MAX = 8

// 内置 key → 类型 映射
const BUILTIN_TYPE = {}
Object.keys(CATEGORIES).forEach(t => {
  CATEGORIES[t].forEach(c => { BUILTIN_TYPE[c.key] = t })
})

// 新建分类时可选图标与颜色
const ICON_OPTIONS = [
  '🍜', '🍔', '☕', '🧋', '🍎', '🛒', '👕', '💄', '🚗', '🚌',
  '🚇', '✈️', '🏠', '💡', '📱', '🎮', '🎬', '🎵', '⚽', '📚',
  '💊', '🐱', '🎁', '👜', '💰', '📈', '💼', '🧾', '📦', '❤️'
]

const COLOR_OPTIONS = [
  '#ff8a3d', '#f25ec0', '#f05b5b', '#e0a800', '#07c160', '#19b8a6',
  '#3d8bff', '#7a6cff', '#a855f7', '#00b4d8', '#8f959e', '#64748b'
]

function validType(type) {
  return type === 'expense' || type === 'income'
}

function validColor(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)
}

function normalizeName(name) {
  return String(name == null ? '' : name).trim()
}

function normalizeIcon(icon) {
  return typeof icon === 'string' && icon ? icon.slice(0, 8) : ICON_OPTIONS[0]
}

// 清洗单条自定义分类，非法返回 null
function sanitizeCustom(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (!validType(raw.type)) return null
  const name = normalizeName(raw.name)
  if (!name || Array.from(name).length > NAME_MAX) return null
  const key = typeof raw.key === 'string' && raw.key.indexOf(CUSTOM_KEY_PREFIX) === 0
    ? raw.key
    : makeKey()
  const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0
    ? Number(raw.createdAt)
    : Date.now()
  return {
    key,
    type: raw.type,
    name,
    icon: normalizeIcon(raw.icon),
    color: validColor(raw.color) ? raw.color.toLowerCase() : COLOR_OPTIONS[0],
    createdAt
  }
}

function getCustomCategories() {
  try {
    const list = wx.getStorageSync(CUSTOM_STORAGE_KEY)
    if (!Array.isArray(list)) return []
    return list.map(sanitizeCustom).filter(Boolean)
  } catch (e) {
    console.warn('读取自定义分类失败', e)
    return []
  }
}

function saveCustomCategories(list) {
  try {
    wx.setStorageSync(CUSTOM_STORAGE_KEY, list)
  } catch (e) {
    console.warn('保存自定义分类失败', e)
  }
}

function makeKey() {
  return CUSTOM_KEY_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function isBuiltinKey(type, key) {
  return (CATEGORIES[type] || []).some(c => c.key === key)
}

// ---- 被删除的内置分类 ----

function readDeletedBuiltin() {
  try {
    const list = wx.getStorageSync(DELETED_STORAGE_KEY)
    if (!Array.isArray(list)) return []
    const seen = {}
    return list.filter(k => {
      if (typeof k !== 'string' || !BUILTIN_TYPE[k] || k === OTHER_KEY[BUILTIN_TYPE[k]] || seen[k]) return false
      seen[k] = true
      return true
    })
  } catch (e) {
    console.warn('读取已删除分类失败', e)
    return []
  }
}

function saveDeletedBuiltin(list) {
  try {
    wx.setStorageSync(DELETED_STORAGE_KEY, list)
  } catch (e) {
    console.warn('保存已删除分类失败', e)
  }
}

// 不传 type 返回全部
function getDeletedBuiltinKeys(type) {
  const list = readDeletedBuiltin()
  return type ? list.filter(k => BUILTIN_TYPE[k] === type) : list
}

function removeBuiltinCategory(key) {
  const type = BUILTIN_TYPE[key]
  if (!type) throw new Error('不是内置分类')
  if (key === OTHER_KEY[type]) throw new Error('「其他」为保底分类，不能删除')
  const list = readDeletedBuiltin()
  if (list.indexOf(key) === -1) {
    list.push(key)
    saveDeletedBuiltin(list)
  }
}

// 恢复默认分类：恢复该类型下被删的内置分类，与现有分类重名的跳过
function restoreBuiltinCategories(type) {
  if (!validType(type)) throw new Error('分类类型不正确')
  const del = readDeletedBuiltin()
  const target = del.filter(k => BUILTIN_TYPE[k] === type)
  const remain = del.filter(k => BUILTIN_TYPE[k] !== type)
  const activeNames = {}
  getCategories(type).forEach(c => { activeNames[c.name] = true })
  let restored = 0
  let skipped = 0
  target.forEach(k => {
    const b = (CATEGORIES[type] || []).find(c => c.key === k)
    if (!b) return
    if (activeNames[b.name]) {
      skipped++
      remain.push(k) // 重名的继续留在已删除列表
      return
    }
    activeNames[b.name] = true
    restored++
  })
  saveDeletedBuiltin(remain)
  return { restored, skipped }
}

// 备份导入：合并已删除的内置分类标记
function importDeletedBuiltinKeys(rawList) {
  if (!Array.isArray(rawList)) return { imported: 0, skipped: 0 }
  const list = readDeletedBuiltin()
  const seen = {}
  list.forEach(k => { seen[k] = true })
  let imported = 0
  let skipped = 0
  rawList.forEach(raw => {
    if (typeof raw !== 'string' || !BUILTIN_TYPE[raw] || raw === OTHER_KEY[BUILTIN_TYPE[raw]] || seen[raw]) {
      skipped++
      return
    }
    seen[raw] = true
    list.push(raw)
    imported++
  })
  if (imported > 0) saveDeletedBuiltin(list)
  return { imported, skipped }
}

// 内置（过滤已删）+ 自定义
function getCategories(type) {
  const deleted = {}
  readDeletedBuiltin().forEach(k => { deleted[k] = true })
  const builtin = (CATEGORIES[type] || EXPENSE_CATEGORIES).filter(c => !deleted[c.key])
  const custom = getCustomCategories().filter(c => c.type === type)
  return builtin.concat(custom)
}

function getCategory(type, key) {
  const list = getCategories(type)
  return list.find(c => c.key === key) || FALLBACK
}

function validateName(type, name, excludeKey) {
  if (!name) return '请输入分类名称'
  if (Array.from(name).length > NAME_MAX) return '分类名称最多 ' + NAME_MAX + ' 个字'
  const dup = getCategories(type).some(c => c.name === name && c.key !== excludeKey)
  if (dup) return '已有同名分类「' + name + '」'
  return ''
}

function addCustomCategory(input) {
  const type = input && input.type
  if (!validType(type)) throw new Error('分类类型不正确')
  const name = normalizeName(input.name)
  const err = validateName(type, name, '')
  if (err) throw new Error(err)
  const item = {
    key: makeKey(),
    type,
    name,
    icon: normalizeIcon(input.icon),
    color: validColor(input.color) ? input.color.toLowerCase() : COLOR_OPTIONS[0],
    createdAt: Date.now()
  }
  const list = getCustomCategories()
  list.push(item)
  saveCustomCategories(list)
  return item
}

function updateCustomCategory(key, patch) {
  const list = getCustomCategories()
  const idx = list.findIndex(c => c.key === key)
  if (idx === -1) throw new Error('只能修改自定义分类')
  const old = list[idx]
  const next = Object.assign({}, old, {
    name: patch.name !== undefined ? normalizeName(patch.name) : old.name,
    icon: patch.icon !== undefined ? normalizeIcon(patch.icon) : old.icon,
    color: patch.color !== undefined && validColor(patch.color) ? patch.color.toLowerCase() : old.color
  })
  const err = validateName(old.type, next.name, key)
  if (err) throw new Error(err)
  list[idx] = next
  saveCustomCategories(list)
  return next
}

function removeCustomCategory(key) {
  const list = getCustomCategories()
  if (!list.some(c => c.key === key)) throw new Error('分类不存在')
  saveCustomCategories(list.filter(c => c.key !== key))
}

// 备份导入：合并，按 key 或 同类型同名 去重
function importCustomCategories(rawList) {
  if (!Array.isArray(rawList)) return { imported: 0, skipped: 0 }
  const list = getCustomCategories()
  const seenKey = {}
  const seenName = {}
  list.forEach(c => {
    seenKey[c.key] = true
    seenName[c.type + '|' + c.name] = true
  })
  let imported = 0
  let skipped = 0
  rawList.forEach(raw => {
    const item = sanitizeCustom(raw)
    if (!item) {
      skipped++
      return
    }
    if (seenKey[item.key] || seenName[item.type + '|' + item.name]) {
      skipped++
      return
    }
    seenKey[item.key] = true
    seenName[item.type + '|' + item.name] = true
    list.push(item)
    imported++
  })
  if (imported > 0) saveCustomCategories(list)
  return { imported, skipped }
}

module.exports = {
  CATEGORIES,
  OTHER_KEY,
  CUSTOM_STORAGE_KEY,
  DELETED_STORAGE_KEY,
  NAME_MAX,
  ICON_OPTIONS,
  COLOR_OPTIONS,
  getCustomCategories,
  saveCustomCategories,
  isBuiltinKey,
  getCategories,
  getCategory,
  addCustomCategory,
  updateCustomCategory,
  removeCustomCategory,
  importCustomCategories,
  getDeletedBuiltinKeys,
  removeBuiltinCategory,
  restoreBuiltinCategories,
  importDeletedBuiltinKeys
}
