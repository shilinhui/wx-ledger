function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 本地日期 → YYYY-MM-DD
function dateToStr(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function todayStr() {
  return dateToStr(new Date())
}

// YYYY-MM-DD → 本地 Date（避免 new Date('YYYY-MM-DD') 按 UTC 解析）
function strToDate(s) {
  const parts = String(s).split('-').map(Number)
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function monthOf(dateStr) {
  return String(dateStr).slice(0, 7)
}

function monthToStr(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1)
}

// ym: YYYY-MM，delta: ±1
function shiftMonth(ym, delta) {
  const parts = ym.split('-').map(Number)
  return monthToStr(new Date(parts[0], parts[1] - 1 + delta, 1))
}

function monthLabel(ym) {
  const parts = ym.split('-').map(Number)
  return parts[0] + '年' + parts[1] + '月'
}

function dayLabel(dateStr) {
  const d = strToDate(dateStr)
  return (d.getMonth() + 1) + '月' + d.getDate() + '日'
}

function weekdayLabel(dateStr) {
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return names[strToDate(dateStr).getDay()]
}

function toCents(amount) {
  return Math.round(Number(amount) * 100) || 0
}

function fromCents(cents) {
  return cents / 100
}

// 金额展示：两位小数
function formatMoney(amount) {
  const cents = toCents(amount)
  return (cents / 100).toFixed(2)
}

module.exports = {
  pad,
  dateToStr,
  todayStr,
  strToDate,
  monthOf,
  shiftMonth,
  monthLabel,
  dayLabel,
  weekdayLabel,
  toCents,
  fromCents,
  formatMoney
}
