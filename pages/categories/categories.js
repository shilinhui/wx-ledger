const store = require('../../utils/store')
const cats = require('../../utils/categories')

Page({
  data: {
    type: 'expense',
    list: [],
    customCount: 0,
    deletedCount: 0,
    dragKey: '',
    dragIndex: -1,
    dragOffset: 0,
    editingKey: '',
    name: '',
    iconGroups: [],
    colors: [],
    selIcon: '',
    selColor: ''
  },

  onLoad(options) {
    // 管理分类页禁用转发菜单
    if (typeof wx.hideShareMenu === 'function') {
      wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    }
    const type = options && options.type === 'income' ? 'income' : 'expense'
    this.setData({
      type,
      iconGroups: cats.ICON_GROUPS,
      colors: cats.COLOR_OPTIONS,
      selIcon: cats.ICON_OPTIONS[0],
      selColor: cats.COLOR_OPTIONS[0]
    })
  },

  onShow() {
    this.load()
  },

  load() {
    const type = this.data.type
    const customKeys = cats.getCustomCategories().filter(c => c.type === type).map(c => c.key)
    const otherKey = cats.OTHER_KEY[type]
    const list = cats.getCategories(type).map(c => ({
      key: c.key,
      name: c.name,
      icon: c.icon,
      color: c.color,
      custom: customKeys.indexOf(c.key) !== -1,
      canEdit: c.key !== otherKey,
      canDelete: c.key !== otherKey,
      iconStyle: 'background:' + c.color + '1a;',
      count: store.countCategoryUsage(type, c.key)
    }))
    this.setData({
      list,
      customCount: customKeys.length,
      deletedCount: cats.getDeletedBuiltinKeys(type).length
    })
  },

  resetForm() {
    this.setData({
      editingKey: '',
      name: '',
      selIcon: cats.ICON_OPTIONS[0],
      selColor: cats.COLOR_OPTIONS[0]
    })
  },

  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.type) return
    this.setData({ type }, () => {
      this.resetForm()
      this.load()
    })
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value })
  },

  chooseIcon(e) {
    this.setData({ selIcon: e.currentTarget.dataset.icon })
  },

  chooseColor(e) {
    this.setData({ selColor: e.currentTarget.dataset.color })
  },

  onEdit(e) {
    const key = e.currentTarget.dataset.key
    const item = this.data.list.find(c => c.key === key)
    if (!item || !item.canEdit) return
    this.setData({
      editingKey: key,
      name: item.name,
      selIcon: item.icon,
      selColor: item.color
    })
  },

  onCancelEdit() {
    this.resetForm()
  },

  onSave() {
    const payload = {
      name: this.data.name,
      icon: this.data.selIcon,
      color: this.data.selColor
    }
    try {
      if (this.data.editingKey) {
        const item = this.data.list.find(c => c.key === this.data.editingKey)
        if (item && item.custom) cats.updateCustomCategory(this.data.editingKey, payload)
        else cats.updateBuiltinCategory(this.data.editingKey, payload)
        wx.showToast({ title: '已保存', icon: 'success' })
      } else {
        cats.addCustomCategory(Object.assign({ type: this.data.type }, payload))
        wx.showToast({ title: '已添加', icon: 'success' })
      }
    } catch (err) {
      wx.showToast({ title: err.message || '保存失败', icon: 'none' })
      return
    }
    this.resetForm()
    this.load()
  },

  onRemove(e) {
    const key = e.currentTarget.dataset.key
    const item = this.data.list.find(c => c.key === key)
    if (!item) return
    const type = this.data.type
    const count = store.countCategoryUsage(type, key)
    const otherKey = cats.OTHER_KEY[type]

    const doRemove = () => {
      try {
        if (count > 0) store.migrateCategory(type, key, otherKey)
        if (item.custom) cats.removeCustomCategory(key)
        else cats.removeBuiltinCategory(key)
      } catch (err) {
        wx.showToast({ title: err.message || '删除失败', icon: 'none' })
        return
      }
      if (this.data.editingKey === key) this.resetForm()
      this.load()
      wx.showToast({ title: '已删除', icon: 'success' })
    }

    if (!item.canDelete) {
      wx.showToast({ title: '「其他」为保底分类，不能删除', icon: 'none' })
      return
    }

    if (count > 0) {
      wx.showModal({
        title: '删除分类「' + item.name + '」',
        content: '该分类下有 ' + count + ' 笔账单，删除后这些账单将归入「其他」。',
        confirmText: '删除',
        confirmColor: '#F2543D',
        success: res => {
          if (res.confirm) doRemove()
        }
      })
    } else {
      doRemove()
    }
  },

  // ---- 拖动排序（按住右侧 ≡ 手柄）----
  onDragStart(e) {
    if (this.data.list.length < 2) return
    const key = e.currentTarget.dataset.key
    const idx = this.data.list.findIndex(c => c.key === key)
    const touch = e.touches && e.touches[0]
    if (idx === -1 || !touch) return
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const rowH = 112 * (info.windowWidth / 750) // 与 wxss 中 .cat-row 高度 112rpx 对应
    this._drag = { idx, startY: touch.clientY, rowH }
    this.setData({ dragKey: key, dragIndex: idx, dragOffset: 0 })
  },

  onDragMove(e) {
    if (!this._drag) return
    const touch = e.touches && e.touches[0]
    if (!touch) return
    const d = this._drag
    let dy = touch.clientY - d.startY
    const minDy = -d.idx * d.rowH
    const maxDy = (this.data.list.length - 1 - d.idx) * d.rowH
    if (dy < minDy) dy = minDy
    if (dy > maxDy) dy = maxDy
    this.setData({ dragOffset: dy })
  },

  onDragEnd() {
    if (!this._drag) return
    const d = this._drag
    this._drag = null
    const delta = Math.round(this.data.dragOffset / d.rowH)
    const list = this.data.list.slice()
    const from = d.idx
    const to = Math.max(0, Math.min(list.length - 1, from + delta))
    if (to !== from) {
      const moved = list.splice(from, 1)[0]
      list.splice(to, 0, moved)
      try {
        cats.saveCategoryOrder(this.data.type, list.map(c => c.key))
      } catch (err) {
        wx.showToast({ title: err.message || '保存顺序失败', icon: 'none' })
      }
    }
    this.setData({ dragKey: '', dragIndex: -1, dragOffset: 0 })
    if (to !== from) this.load()
  },

  onDragCancel() {
    this._drag = null
    this.setData({ dragKey: '', dragIndex: -1, dragOffset: 0 })
  },

  // 恢复被删除的内置分类
  onRestoreBuiltins() {
    const type = this.data.type
    wx.showModal({
      title: '恢复默认分类',
      content: '将恢复被删除的默认分类（与现有分类重名的会跳过）。',
      confirmText: '恢复',
      success: res => {
        if (!res.confirm) return
        try {
          const r = cats.restoreBuiltinCategories(type)
          this.load()
          let msg = '已恢复 ' + r.restored + ' 个'
          if (r.skipped > 0) msg += '，' + r.skipped + ' 个因重名未恢复'
          wx.showToast({ title: msg, icon: 'none' })
        } catch (err) {
          wx.showToast({ title: err.message || '恢复失败', icon: 'none' })
        }
      }
    })
  }
})
