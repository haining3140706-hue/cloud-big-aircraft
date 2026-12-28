const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');
const unlock = require('../../utils/unlock');

Page({
    data: {
        loading: true,
        error: '',
        book: null,
        unlockedAll: false,
        paywallVisible: false,
    },

    onLoad(options) {
        this.id = Number(options.id);
        this.loadDetail();
    },

    onShow() {
        if (this.data.book) {
            this.setData({ unlockedAll: unlock.canAccess(this.data.book, 'book') });
        }
    },

    async loadDetail() {
        this.setData({ loading: true, error: '' });
        try {
            const { data, error } = await cloud.database
                .from('books')
                .select('*')
                .eq('id', this.id)
                .single();
            if (error) throw error;
            if (!data) throw new Error('not found');
            const book = decorate(data);
            this.setData({
                loading: false,
                book,
                unlockedAll: unlock.canAccess(book, 'book'),
            });
        } catch (e) {
            this.setData({ loading: false, error: '图书信息加载失败' });
        }
    },

    // 阅读入口：任何状态都可进入，阅读器内处理试读/拦阻
    onReadTap() {
        wx.navigateTo({
            url: '/pages/reader/reader?type=book&id=' + this.id + '&ch=0',
        });
    },

    openPaywall() {
        this.setData({ paywallVisible: true });
    },

    closePaywall() {
        this.setData({ paywallVisible: false });
    },

    onUnlocked(e) {
        const mode = e.detail.mode;
        if (mode === 'member') {
            unlock.setMember();
        } else {
            unlock.unlockItem('book', this.id);
        }
        this.setData({
            paywallVisible: false,
            unlockedAll: unlock.canAccess(this.data.book, 'book'),
        });
        wx.showToast({ title: mode === 'member' ? '会员已开通' : '已解锁本书', icon: 'success' });
    },
});
