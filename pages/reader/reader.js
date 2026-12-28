const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');
const unlock = require('../../utils/unlock');
const { MAG_CHAPTERS, BOOK_CHAPTERS, getMagContent, getBookContent } = require('./content');

Page({
    data: {
        loading: true,
        error: '',
        item: null,
        chapterTitle: '',
        chapterNo: '',
        paragraphs: [],
        // 试读拦阻
        previewOnly: false, // 当前章节仅试读
        previewParas: [], // 试读可见段落
        hasPrev: false,
        hasNext: false,
        // 支付弹层
        paywallVisible: false,
    },

    onLoad(options) {
        this.type = options.type || 'magazine';
        this.id = Number(options.id);
        this.chIndex = Number(options.ch || 0);
        this.loadItem();
    },

    async loadItem() {
        this.setData({ loading: true, error: '' });
        try {
            const table = this.type === 'book' ? 'books' : 'magazines';
            const { data, error } = await cloud.database.from(table).select('*').eq('id', this.id).single();
            if (error) throw error;
            if (!data) throw new Error('not found');
            this.item = data;
            this.renderChapter();
        } catch (e) {
            this.setData({ loading: false, error: '内容加载失败' });
        }
    },

    getChapters() {
        if (this.type === 'book') {
            return BOOK_CHAPTERS[this.id] || BOOK_CHAPTERS[1];
        }
        return MAG_CHAPTERS;
    },

    // 本章可完整阅读：免费内容 / 已解锁 / 试读内容的第一章
    chapterAccessible() {
        const item = this.item;
        if (unlock.canAccess(item, this.type)) return true;
        if (item.access === 'trial' && this.chIndex === 0) return true;
        return false;
    },

    renderChapter() {
        const chapters = this.getChapters();
        const ch = chapters[this.chIndex];
        const fullParas = this.type === 'book'
            ? getBookContent(this.id, this.chIndex)
            : getMagContent(ch.no);
        const accessible = this.chapterAccessible();

        this.setData({
            loading: false,
            item: decorate(this.item),
            chapterTitle: ch.title,
            chapterNo: ch.no,
            paragraphs: accessible ? fullParas : [],
            previewOnly: !accessible,
            previewParas: accessible ? [] : fullParas.slice(0, 2),
            hasPrev: this.chIndex > 0,
            hasNext: this.chIndex < chapters.length - 1,
        });
        wx.setNavigationBarTitle({ title: ch.title });
    },

    goChapter(e) {
        const delta = Number(e.currentTarget.dataset.delta);
        const next = this.chIndex + delta;
        const chapters = this.getChapters();
        if (next < 0 || next >= chapters.length) return;
        this.chIndex = next;
        this.renderChapter();
        wx.pageScrollTo({ scrollTop: 0, duration: 0 });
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
            unlock.unlockItem(this.type, this.id);
        }
        this.setData({ paywallVisible: false });
        this.renderChapter();
        wx.showToast({ title: mode === 'member' ? '会员已开通' : '已解锁', icon: 'success' });
    },
});
