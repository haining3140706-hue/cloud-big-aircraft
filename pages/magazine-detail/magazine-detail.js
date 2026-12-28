const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');
const unlock = require('../../utils/unlock');
const { MAG_CHAPTERS } = require('../reader/content');

Page({
    data: {
        loading: true,
        error: '',
        magazine: null,
        chapters: [],
        unlockedAll: false,
        paywallVisible: false,
    },

    onLoad(options) {
        this.id = Number(options.id);
        this.loadDetail();
    },

    onShow() {
        // 从阅读器返回后刷新解锁状态
        if (this.data.magazine) this.refreshAccess();
    },

    async loadDetail() {
        this.setData({ loading: true, error: '' });
        try {
            const { data, error } = await cloud.database
                .from('magazines')
                .select('*')
                .eq('id', this.id)
                .single();
            if (error) throw error;
            if (!data) throw new Error('not found');
            this.setData({ loading: false, magazine: decorate(data) });
            this.refreshAccess();
        } catch (e) {
            this.setData({ loading: false, error: '期刊信息加载失败' });
        }
    },

    refreshAccess() {
        const m = this.data.magazine;
        const unlockedAll = unlock.canAccess(m, 'magazine');
        const chapters = MAG_CHAPTERS.map((c, i) => {
            let state = 'locked';
            if (unlockedAll || m.access === 'free') state = 'open';
            else if (m.access === 'trial' && i === 0) state = 'trial';
            else state = 'preview'; // 可进入试读前两段
            return { no: c.no, title: c.title, state };
        });
        this.setData({ chapters, unlockedAll });
    },

    onChapterTap(e) {
        const index = Number(e.currentTarget.dataset.index);
        wx.navigateTo({
            url: '/pages/reader/reader?type=magazine&id=' + this.id + '&ch=' + index,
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
            unlock.unlockItem('magazine', this.id);
        }
        this.setData({ paywallVisible: false });
        this.refreshAccess();
        wx.showToast({ title: mode === 'member' ? '会员已开通' : '已解锁本期', icon: 'success' });
    },
});
