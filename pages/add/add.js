const store = require('../../utils/store')
const fmt = require('../../utils/format')
const cats = require('../../utils/categories')

function decorate(list, selectedKey) {
  return list.map(c => {
    const on = c.key === selectedKey
    return Object.assign({}, c, {
      selected: on,
      iconBg: on ? c.color : c.color + '1a',
      iconShadow: on ? '0 10rpx 24rpx ' + c.color + '66' : 'none'
    })
  })
}

Page({
  data: {
    isEdit: false,
    id: '',
    type: 'expense',
    categories: [],
    selectedKey: '',
    amountText: '',
    note: '',
    date: '',
    today: '',
    saving: false
  },

  onLoad(options) {
    // 记一笔/编辑页含金额信息，禁用转发菜单
    if (typeof wx.hideShareMenu === 'function') {
      wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    }
    const today = fmt.todayStr()
    const list = cats.getCategories('expense')
    const firstKey = list[0].key

    if (options && options.id) {
      const rec = store.getRecord(decodeURIComponent(options.id))
      if (rec) {
        const recList = cats.getCategories(rec.type)
        let selKey = cats.getCategory(rec.type, rec.category).key
        // 旧数据/异常分类兜底到「其他」
        if (!recList.some(c => c.key === selKey)) {
          selKey = recList[recList.length - 1].key
        }
        wx.setNavigationBarTitle({ title: '编辑账单' })
        this.setData({
          today,
          isEdit: true,
          id: rec.id,
          type: rec.type,
          categories: decorate(recList, selKey),
          selectedKey: selKey,
          amountText: fmt.formatMoney(rec.amount),
          note: rec.note || '',
          date: rec.date
        })
        this._ready = true
        return
      }
      wx.showToast({ title: '记录不存在', icon: 'none' })
    }
    this.setData({
      today,
      date: today,
      type: 'expense',
      categories: decorate(list, firstKey),
      selectedKey: firstKey
    })
    this._ready = true
  },

  onShow() {
    // 从「管理分类」页返回时刷新分类列表
    if (!this._ready) return
    this.refreshCategories()
  },

  refreshCategories() {
    const list = cats.getCategories(this.data.type)
    let selKey = this.data.selectedKey
    if (!list.some(c => c.key === selKey)) selKey = list[0].key
    this.setData({ categories: decorate(list, selKey), selectedKey: selKey })
  },

  goManage() {
    wx.navigateTo({ url: '/pages/categories/categories?type=' + this.data.type })
  },

  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.type) return
    const list = cats.getCategories(type)
    const firstKey = list[0].key
    this.setData({
      type,
      categories: decorate(list, firstKey),
      selectedKey: firstKey
    })
  },

  chooseCategory(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.selectedKey) return
    this.setData({
      selectedKey: key,
      categories: decorate(cats.getCategories(this.data.type), key)
    })
  },

  // 只保留数字和一个小数点，最多两位小数，整数最多 8 位
  onAmountInput(e) {
    let v = String(e.detail.value || '')
    v = v.replace(/[^\d.]/g, '')
    const dot = v.indexOf('.')
    if (dot !== -1) {
      v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '')
      const [intPart, decPart] = v.split('.')
      v = intPart.slice(0, 8) + '.' + decPart.slice(0, 2)
    } else {
      v = v.slice(0, 8)
    }
    this.setData({ amountText: v })
    return v
  },

  onNoteInput(e) {
    this.setData({ note: e.detail.value })
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value })
  },

  onSave() {
    if (this.data.saving) return
    const amount = Number(this.data.amountText)
    if (!this.data.amountText || !isFinite(amount) || amount <= 0) {
      wx.showToast({ title: '请输入正确的金额', icon: 'none' })
      return
    }
    const payload = {
      type: this.data.type,
      amount: Math.round(amount * 100) / 100,
      category: this.data.selectedKey,
      date: this.data.date,
      note: this.data.note.trim()
    }
    this.setData({ saving: true })
    try {
      if (this.data.isEdit) store.updateRecord(this.data.id, payload)
      else store.addRecord(payload)
    } catch (e) {
      console.warn('保存失败', e)
      this.setData({ saving: false })
      wx.showToast({ title: '保存失败，请重试', icon: 'none' })
      return
    }
    wx.showToast({ title: this.data.isEdit ? '已保存' : '已记一笔', icon: 'success', duration: 600 })
    setTimeout(() => wx.navigateBack(), 600)
  },

  onDelete() {
    if (this.data.saving) return
    wx.showModal({
      title: '删除这笔记录？',
      content: '删除后无法恢复',
      confirmText: '删除',
      confirmColor: '#F2543D',
      success: res => {
        if (res.confirm) {
          store.removeRecord(this.data.id)
          setTimeout(() => wx.navigateBack(), 300)
        }
      }
    })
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
