const store = require('../../utils/store')
const fmt = require('../../utils/format')
const cats = require('../../utils/categories')

Page({
  data: {
    mode: 'month', // month | year
    ym: '',
    year: '',
    periodLabel: '',
    nextDisabled: true,
    type: 'expense',
    totalLabel: '总支出',
    totalText: '0.00',
    totalCount: 0,
    items: [],
    isEmpty: true,
    months: []
  },

  onLoad() {
    const today = fmt.todayStr()
    const ym = fmt.monthOf(today)
    this.setData({ ym, year: ym.slice(0, 4) })
  },

  onShow() {
    this.load()
  },

  load() {
    const mode = this.data.mode
    const type = this.data.type
    const all = store.getRecords()

    const inPeriod = mode === 'month'
      ? store.recordsOfMonth(all, this.data.ym)
      : all.filter(r => r.date.slice(0, 4) === this.data.year)
    const list = inPeriod.filter(r => r.type === type)

    // 分类汇总
    const map = {}
    let totalCents = 0
    list.forEach(r => {
      const cents = fmt.toCents(r.amount)
      totalCents += cents
      if (!map[r.category]) map[r.category] = { cents: 0, count: 0 }
      map[r.category].cents += cents
      map[r.category].count += 1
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

    const today = fmt.todayStr()
    const curYm = fmt.monthOf(today)
    const curYear = curYm.slice(0, 4)
    const nextDisabled = mode === 'month'
      ? this.data.ym >= curYm
      : this.data.year >= curYear

    const periodLabel = mode === 'month'
      ? fmt.monthLabel(this.data.ym)
      : this.data.year + '年'

    let totalLabel = type === 'expense' ? '总支出' : '总收入'
    if (mode === 'year') totalLabel = type === 'expense' ? '全年总支出' : '全年总收入'

    this.setData({
      periodLabel,
      nextDisabled,
      totalLabel,
      totalText: fmt.formatMoney(fmt.fromCents(totalCents)),
      totalCount: list.length,
      items,
      isEmpty: items.length === 0,
      months
    })
  },

  switchMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.mode) return
    const patch = { mode }
    // 切到按年时，默认看当前浏览月份所在的那一年
    if (mode === 'year') patch.year = this.data.ym.slice(0, 4)
    this.setData(patch, () => this.load())
  },

  prevPeriod() {
    if (this.data.mode === 'month') {
      this.setData({ ym: fmt.shiftMonth(this.data.ym, -1) }, () => this.load())
    } else {
      this.setData({ year: String(Number(this.data.year) - 1) }, () => this.load())
    }
  },

  nextPeriod() {
    if (this.data.nextDisabled) return
    if (this.data.mode === 'month') {
      this.setData({ ym: fmt.shiftMonth(this.data.ym, 1) }, () => this.load())
    } else {
      this.setData({ year: String(Number(this.data.year) + 1) }, () => this.load())
    }
  },

  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.type) return
    this.setData({ type }, () => this.load())
  },

  // 年度视图点某个月 → 跳到该月统计
  onSelectMonth(e) {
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
