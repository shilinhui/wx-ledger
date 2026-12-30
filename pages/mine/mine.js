const store = require('../../utils/store')
const fmt = require('../../utils/format')

Page({
  data: {
    recordCount: 0,
    expenseTotalText: '0.00',
    incomeTotalText: '0.00',
    busy: false
  },

  onLoad() {
    // 我的页含累计金额，禁用转发菜单
    if (typeof wx.hideShareMenu === 'function') {
      wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    }
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const all = store.getRecords()
    const sum = store.summarize(all)
    this.setData({
      recordCount: all.length,
      expenseTotalText: fmt.formatMoney(sum.expense),
      incomeTotalText: fmt.formatMoney(sum.income)
    })
  },

  // 生成备份文件并转发到微信聊天
  onExportFile() {
    if (this.data.busy) return
    const all = store.getRecords()
    if (all.length === 0) {
      wx.showToast({ title: '还没有账单可导出', icon: 'none' })
      return
    }
    this.setData({ busy: true })
    const now = new Date()
    const stamp = '' + now.getFullYear() + fmt.pad(now.getMonth() + 1) + fmt.pad(now.getDate()) +
      '-' + fmt.pad(now.getHours()) + fmt.pad(now.getMinutes())
    const fileName = 'ledger-backup-' + stamp + '.json'
    const filePath = wx.env.USER_DATA_PATH + '/' + fileName
    const content = JSON.stringify(store.buildBackup(), null, 2)

    wx.getFileSystemManager().writeFile({
      filePath,
      data: content,
      encoding: 'utf8',
      success: () => {
        if (typeof wx.shareFileMessage === 'function') {
          wx.shareFileMessage({
            filePath,
            fileName,
            success: () => this.setData({ busy: false }),
            fail: err => {
              console.warn('转发文件失败', err)
              this.setData({ busy: false })
              // 用户取消转发也会走 fail，不算错误；兜底提示可复制
              wx.showToast({ title: '未发送，可改用「复制到剪贴板」', icon: 'none' })
            }
          })
        } else {
          this.setData({ busy: false })
          wx.showToast({ title: '当前微信版本不支持发送文件，请用复制导出', icon: 'none' })
        }
      },
      fail: err => {
        console.warn('写备份文件失败', err)
        this.setData({ busy: false })
        wx.showToast({ title: '生成备份文件失败', icon: 'none' })
      }
    })
  },

  // 把备份内容复制到剪贴板
  onExportCopy() {
    const all = store.getRecords()
    if (all.length === 0) {
      wx.showToast({ title: '还没有账单可导出', icon: 'none' })
      return
    }
    wx.setClipboardData({
      data: JSON.stringify(store.buildBackup()),
      success: () => wx.showToast({ title: '备份已复制，可粘贴到聊天保存', icon: 'none' })
    })
  },

  // 从微信聊天选择备份文件导入
  onImportFile() {
    if (this.data.busy) return
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: res => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file) return
        wx.getFileSystemManager().readFile({
          filePath: file.path,
          encoding: 'utf8',
          success: r => this.handleImportText(r.data),
          fail: err => {
            console.warn('读取备份文件失败', err)
            wx.showToast({ title: '读取文件失败', icon: 'none' })
          }
        })
      },
      fail: err => {
        if (err && /cancel/.test(err.errMsg || '')) return
        console.warn('选择文件失败', err)
      }
    })
  },

  // 从剪贴板内容导入
  onImportClipboard() {
    if (this.data.busy) return
    wx.getClipboardData({
      success: res => this.handleImportText(res.data),
      fail: () => wx.showToast({ title: '读取剪贴板失败', icon: 'none' })
    })
  },

  handleImportText(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '').trim()
    if (!raw) {
      wx.showToast({ title: '备份内容为空', icon: 'none' })
      return
    }
    let data
    try {
      data = JSON.parse(raw)
    } catch (e) {
      wx.showToast({ title: '不是有效的备份内容', icon: 'none' })
      return
    }
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.records) ? data.records : null)
    if (!list) {
      wx.showToast({ title: '不是有效的备份内容', icon: 'none' })
      return
    }
    if (list.length === 0) {
      wx.showToast({ title: '备份里没有记录', icon: 'none' })
      return
    }
    wx.showModal({
      title: '导入备份',
      content: '备份里有 ' + list.length + ' 条记录，将合并到现有账单（已存在的记录会自动跳过）。',
      confirmText: '导入',
      success: res => {
        if (!res.confirm) return
        try {
          // 先导入自定义分类，再导入账单（账单里的自定义分类才能匹配上）
          const catRes = store.importCategories(data && !Array.isArray(data) ? data.categories : [])
          const delRes = store.importDeletedCategories(data && !Array.isArray(data) ? data.deletedCategories : [])
          const ovRes = store.importCategoryOverrides(data && !Array.isArray(data) ? data.categoryOverrides : {})
          const ordRes = store.importCategoryOrder(data && !Array.isArray(data) ? data.categoryOrder : {})
          const result = store.importRecords(list, 'merge')
          this.refresh()
          let msg = '新增 ' + result.imported + ' 条，跳过 ' + result.skipped + ' 条，当前共 ' + result.total + ' 条。'
          if (catRes.imported > 0) msg += ' 新增自定义分类 ' + catRes.imported + ' 个。'
          if (delRes.imported > 0) msg += ' 同步隐藏默认分类 ' + delRes.imported + ' 个。'
          if (ovRes.imported > 0) msg += ' 同步分类修改 ' + ovRes.imported + ' 个。'
          if (ordRes.imported > 0) msg += ' 同步分类排序。'
          wx.showModal({
            title: '导入完成',
            content: msg,
            showCancel: false
          })
        } catch (e) {
          console.warn('导入失败', e)
          wx.showToast({ title: '导入失败：' + (e.message || '格式错误'), icon: 'none' })
        }
      }
    })
  },

  onClearAll() {
    if (this.data.busy) return
    if (this.data.recordCount === 0) {
      wx.showToast({ title: '当前没有记录', icon: 'none' })
      return
    }
    wx.showModal({
      title: '清空所有账单？',
      content: '共 ' + this.data.recordCount + ' 条记录，清空后无法恢复，建议先导出备份。',
      confirmText: '清空',
      confirmColor: '#f54a45',
      success: res => {
        if (res.confirm) {
          store.clearRecords()
          this.refresh()
          wx.showToast({ title: '已清空', icon: 'success' })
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
