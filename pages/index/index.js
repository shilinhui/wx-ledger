const store = require('../../utils/store')
const fmt = require('../../utils/format')
const cats = require('../../utils/categories')

Page({
  data: {
    ym: '',
    monthLabel: '',
    expenseText: '0.00',
    incomeText: '0.00',
    groups: [],
    hasRecords: false,
    monthCount: 0,
    nextDisabled: true
  },

  onLoad() {
    this.setData({ ym: fmt.monthOf(fmt.todayStr()) })
  },

  onShow() {
    this.load()
  },

  load() {
    const ym = this.data.ym
    const list = store.recordsOfMonth(store.getRecords(), ym)
    const sum = store.summarize(list)
    const groups = store.groupByDay(list).map(g => ({
      date: g.date,
      dayLabel: g.dayLabel,
      weekday: g.weekday,
      expenseText: fmt.formatMoney(fmt.fromCents(g.expenseCents)),
      incomeText: fmt.formatMoney(fmt.fromCents(g.incomeCents)),
      hasIncome: g.incomeCents > 0,
      items: g.items.map(r => {
        const c = cats.getCategory(r.type, r.category)
        return {
          id: r.id,
          type: r.type,
          catName: c.name,
          catIcon: c.icon,
          catColor: c.color,
          note: r.note || '',
          amountText: (r.type === 'income' ? '+' : '-') + fmt.formatMoney(r.amount)
        }
      })
    }))

    const currentMonth = fmt.monthOf(fmt.todayStr())
    this.setData({
      monthLabel: fmt.monthLabel(ym),
      expenseText: fmt.formatMoney(sum.expense),
      incomeText: fmt.formatMoney(sum.income),
      groups,
      hasRecords: list.length > 0,
      monthCount: list.length,
      nextDisabled: ym >= currentMonth
    })
  },

  prevMonth() {
    this.setData({ ym: fmt.shiftMonth(this.data.ym, -1) }, () => this.load())
  },

  nextMonth() {
    if (this.data.nextDisabled) return
    this.setData({ ym: fmt.shiftMonth(this.data.ym, 1) }, () => this.load())
  },

  goAdd() {
    wx.navigateTo({ url: '/pages/add/add' })
  },

  onTapRecord(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/add/add?id=' + encodeURIComponent(id) })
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
