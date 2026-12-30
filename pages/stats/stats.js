const store = require('../../utils/store')
const fmt = require('../../utils/format')
const cats = require('../../utils/categories')

function addDays(dateStr, n) {
  const d = fmt.strToDate(dateStr)
  d.setDate(d.getDate() + n)
  return fmt.dateToStr(d)
}

// 所在周的周一（YYYY-MM-DD）
function weekStartOf(dateStr) {
  const d = fmt.strToDate(dateStr)
  const diff = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - diff)
  return fmt.dateToStr(d)
}

function weekLabel(startStr) {
  const s = fmt.strToDate(startStr)
  const e = fmt.strToDate(addDays(startStr, 6))
  const y1 = s.getFullYear()
  const y2 = e.getFullYear()
  const head = y1 + '.' + (s.getMonth() + 1) + '.' + s.getDate()
  const tail = (y2 !== y1 ? y2 + '.' : '') + (e.getMonth() + 1) + '.' + e.getDate()
  return head + ' - ' + tail
}

function shortDate(dateStr) {
  const d = fmt.strToDate(dateStr)
  return (d.getMonth() + 1) + '.' + d.getDate()
}

Page({
  data: {
    mode: 'month', // month | week | year
    ym: '',
    weekStart: '',
    year: '',
    periodLabel: '',
    nextDisabled: true,
    type: 'expense',
    totalLabel: '总支出',
    totalText: '0.00',
    totalCount: 0,
    items: [],
    isEmpty: true,
    months: [],
    days: []
  },

  onLoad() {
    const today = fmt.todayStr()
    const ym = fmt.monthOf(today)
    this.setData({ ym, year: ym.slice(0, 4), weekStart: weekStartOf(today) })
  },

  onShow() {
    this.load()
  },

  load() {
    const mode = this.data.mode
    const type = this.data.type
    const all = store.getRecords()

    let inPeriod
    if (mode === 'month') {
      inPeriod = store.recordsOfMonth(all, this.data.ym)
    } else if (mode === 'year') {
      inPeriod = all.filter(r => r.date.slice(0, 4) === this.data.year)
    } else {
      const start = this.data.weekStart
      const end = addDays(start, 6)
      inPeriod = all.filter(r => r.date >= start && r.date <= end)
    }
    const list = inPeriod.filter(r => r.type === type)

    // 分类汇总
    const map = {}
    let totalCents = 0
    list.forEach(r => {
      const cents = fmt.toCents(r.amount)
      totalCents += cents
      if (!map[r.category]) map[r.category] = { cents: 0, count: 0, list: [] }
      map[r.category].cents += cents
      map[r.category].count += 1
      map[r.category].list.push(r)
    })

    const items = Object.keys(map)
      .map(key => {
        const c = cats.getCategory(type, key)
        const cents = map[key].cents
        const pct = totalCents > 0 ? (cents * 100) / totalCents : 0
        return {
          key,
          name: c.name,
          icon: c.icon,
          color: c.color,
          cents,
          count: map[key].count,
          amountText: fmt.formatMoney(fmt.fromCents(cents)),
          pctText: pct.toFixed(1) + '%',
          barStyle: 'width:' + Math.max(pct, 2).toFixed(1) + '%;background:' + c.color + ';',
          iconStyle: 'background:' + c.color + '1a;'
        }
      })
      .sort((a, b) => b.cents - a.cents)
      .map((it, i) => Object.assign(it, { rankText: i < 9 ? '0' + (i + 1) : '' + (i + 1) }))

    // 年度视图：按月汇总
    let months = []
    if (mode === 'year') {
      const mMap = {}
      list.forEach(r => {
        const m = r.date.slice(5, 7)
        if (!mMap[m]) mMap[m] = { cents: 0, count: 0 }
        mMap[m].cents += fmt.toCents(r.amount)
        mMap[m].count += 1
      })
      const keys = Object.keys(mMap).sort()
      const maxCents = keys.reduce((mx, k) => Math.max(mx, mMap[k].cents), 0)
      const barColor = type === 'income' ? '#06B476' : '#F2543D'
      months = keys.map(k => {
        const cents = mMap[k].cents
        const w = maxCents > 0 ? (cents * 100) / maxCents : 0
        return {
          key: k,
          ym: this.data.year + '-' + k,
          label: Number(k) + '月',
          count: mMap[k].count,
          amountText: fmt.formatMoney(fmt.fromCents(cents)),
          barStyle: 'width:' + Math.max(w, 3).toFixed(1) + '%;background:' + barColor + ';'
        }
      })
    }

    // 周视图：按天汇总
    let days = []
    if (mode === 'week') {
      const dMap = {}
      list.forEach(r => {
        if (!dMap[r.date]) dMap[r.date] = { cents: 0, count: 0 }
        dMap[r.date].cents += fmt.toCents(r.amount)
        dMap[r.date].count += 1
      })
      const keys = Object.keys(dMap).sort()
      const maxCents = keys.reduce((mx, k) => Math.max(mx, dMap[k].cents), 0)
      const barColor = type === 'income' ? '#06B476' : '#F2543D'
      days = keys.map(k => {
        const cents = dMap[k].cents
        const w = maxCents > 0 ? (cents * 100) / maxCents : 0
        return {
          key: k,
          date: k,
          ym: k.slice(0, 7),
          label: fmt.weekdayLabel(k) + ' ' + shortDate(k),
          count: dMap[k].count,
          amountText: fmt.formatMoney(fmt.fromCents(cents)),
          barStyle: 'width:' + Math.max(w, 3).toFixed(1) + '%;background:' + barColor + ';'
        }
      })
    }

    const today = fmt.todayStr()
    const curYm = fmt.monthOf(today)
    const curYear = curYm.slice(0, 4)
    const curWeekStart = weekStartOf(today)
    let nextDisabled
    if (mode === 'month') nextDisabled = this.data.ym >= curYm
    else if (mode === 'year') nextDisabled = this.data.year >= curYear
    else nextDisabled = this.data.weekStart >= curWeekStart

    let periodLabel
    if (mode === 'month') periodLabel = fmt.monthLabel(this.data.ym)
    else if (mode === 'year') periodLabel = this.data.year + '年'
    else periodLabel = weekLabel(this.data.weekStart)

    let totalLabel = type === 'expense' ? '总支出' : '总收入'
    if (mode === 'year') totalLabel = type === 'expense' ? '全年总支出' : '全年总收入'
    if (mode === 'week') totalLabel = type === 'expense' ? '本周支出' : '本周收入'

    this.setData({
      periodLabel,
      nextDisabled,
      totalLabel,
      totalText: fmt.formatMoney(fmt.fromCents(totalCents)),
      totalCount: list.length,
      items,
      isEmpty: items.length === 0,
      months,
      days
    })
  },

  switchMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.mode) return
    const patch = { mode }
    if (mode === 'year') {
      // 切到按年时，默认看当前浏览时间所在的那一年
      patch.year = (this.data.mode === 'week' ? this.data.weekStart : this.data.ym).slice(0, 4)
    }
    if (mode === 'week') {
      // 切到按周时，默认看本周
      patch.weekStart = weekStartOf(fmt.todayStr())
    }
    this.setData(patch, () => this.load())
  },

  prevPeriod() {
    if (this.data.mode === 'month') {
      this.setData({ ym: fmt.shiftMonth(this.data.ym, -1) }, () => this.load())
    } else if (this.data.mode === 'year') {
      this.setData({ year: String(Number(this.data.year) - 1) }, () => this.load())
    } else {
      this.setData({ weekStart: addDays(this.data.weekStart, -7) }, () => this.load())
    }
  },

  nextPeriod() {
    if (this.data.nextDisabled) return
    if (this.data.mode === 'month') {
      this.setData({ ym: fmt.shiftMonth(this.data.ym, 1) }, () => this.load())
    } else if (this.data.mode === 'year') {
      this.setData({ year: String(Number(this.data.year) + 1) }, () => this.load())
    } else {
      this.setData({ weekStart: addDays(this.data.weekStart, 7) }, () => this.load())
    }
  },

  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.type) return
    this.setData({ type }, () => this.load())
  },

  // 点击分类行：跳转到该分类的明细页
  onTapCategory(e) {
    const key = e.currentTarget.dataset.key
    const mode = this.data.mode
    const period = mode === 'month'
      ? this.data.ym
      : (mode === 'week' ? this.data.weekStart : this.data.year)
    wx.navigateTo({
      url: '/pages/category-detail/category-detail?type=' + this.data.type +
        '&category=' + encodeURIComponent(key) +
        '&mode=' + mode +
        '&period=' + encodeURIComponent(period)
    })
  },

  // 年度视图点某个月 → 跳到该月统计
  onSelectMonth(e) {
    const ym = e.currentTarget.dataset.ym
    this.setData({ mode: 'month', ym }, () => this.load())
  },

  // 周视图点某一天 → 跳到该月统计
  onSelectDay(e) {
    const ym = e.currentTarget.dataset.ym
    this.setData({ mode: 'month', ym }, () => this.load())
  },

  onShareAppMessage() {
    return {
      title: '记账本 · 简单好用的本地记账工具',
      path: '/pages/index/index',
      imageUrl: '/assets/share/share-cover.png'
    }
  },

  onShareTimeline() {
    return {
      title: '记账本 · 简单好用的本地记账工具',
      imageUrl: '/assets/share/share-cover.png'
    }
  }
})
