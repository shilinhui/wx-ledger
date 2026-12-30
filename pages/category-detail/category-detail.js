const store = require('../../utils/store')
const fmt = require('../../utils/format')
const cats = require('../../utils/categories')

function addDays(dateStr, n) {
  const d = fmt.strToDate(dateStr)
  d.setDate(d.getDate() + n)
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

function periodText(mode, period) {
  if (mode === 'week') return weekLabel(period)
  if (mode === 'year') return period + '年'
  return fmt.monthLabel(period)
}

Page({
  data: {
    type: 'expense',
    category: '',
    mode: 'month',
    period: '',
    catName: '',
    catIcon: '',
    catColor: '#8f959e',
    periodLabel: '',
    totalText: '0.00',
    totalCount: 0,
    groups: [],
    isEmpty: true
  },

  onLoad(options) {
    // 明细页含金额信息，禁用转发菜单
    if (typeof wx.hideShareMenu === 'function') {
      wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    }
    const opts = options || {}
    const type = opts.type === 'income' ? 'income' : 'expense'
    const category = decodeURIComponent(opts.category || '')
    const mode = ['month', 'week', 'year'].indexOf(opts.mode) !== -1 ? opts.mode : 'month'
    const period = decodeURIComponent(opts.period || '')
    const cat = cats.getCategory(type, category)
    wx.setNavigationBarTitle({ title: cat.name + ' · 明细' })
    this.setData({
      type,
      category,
      mode,
      period,
      catName: cat.name,
      catIcon: cat.icon,
      catColor: cat.color,
      periodLabel: periodText(mode, period)
    })
  },

  onShow() {
    this.load()
  },

  load() {
    const mode = this.data.mode
    const period = this.data.period
    if (!period) {
      this.setData({ groups: [], isEmpty: true, totalText: '0.00', totalCount: 0 })
      return
    }
    const all = store.getRecords()
    let inPeriod
    if (mode === 'month') {
      inPeriod = store.recordsOfMonth(all, period)
    } else if (mode === 'year') {
      inPeriod = all.filter(r => r.date.slice(0, 4) === period)
    } else {
      const start = period
      const end = addDays(start, 6)
      inPeriod = all.filter(r => r.date >= start && r.date <= end)
    }
    const list = inPeriod.filter(r => r.type === this.data.type && r.category === this.data.category)
    const sum = store.summarize(list)
    const totalCents = this.data.type === 'income' ? sum.incomeCents : sum.expenseCents

    const groups = store.groupByDay(list).map(g => ({
      date: g.date,
      dayLabel: g.dayLabel,
      weekday: g.weekday,
      dayTotalText: fmt.formatMoney(fmt.fromCents(this.data.type === 'income' ? g.incomeCents : g.expenseCents)),
      items: g.items.map(r => ({
        id: r.id,
        note: r.note || '—',
        amountText: fmt.formatMoney(r.amount)
      }))
    }))

    this.setData({
      totalText: fmt.formatMoney(fmt.fromCents(totalCents)),
      totalCount: list.length,
      groups,
      isEmpty: list.length === 0
    })
  },

  onTapRecord(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/add/add?id=' + encodeURIComponent(id) })
  }
})
