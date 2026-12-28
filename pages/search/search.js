const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');

Page({
    data: {
        keyword: '',
        searched: false,
        searching: false,
        magazines: [],
        books: [],
        videos: [],
        articles: [],
        history: [],
        hotWords: ['C919', 'ARJ21', '三剑客', '彗星客机', '边疆天路', '工业旅游'],
    },

    onLoad() {
        const history = wx.getStorageSync('search_history') || [];
        this.setData({ history });
    },

    onInput(e) {
        this.setData({ keyword: e.detail.value });
    },

    onClearHistory() {
        wx.removeStorageSync('search_history');
        this.setData({ history: [] });
    },

    onHotTap(e) {
        this.setData({ keyword: e.currentTarget.dataset.word });
        this.doSearch();
    },

    onConfirm() {
        this.doSearch();
    },

    saveHistory(word) {
        let history = this.data.history.filter((h) => h !== word);
        history.unshift(word);
        history = history.slice(0, 10);
        wx.setStorageSync('search_history', history);
        this.setData({ history });
    },

    async doSearch() {
        const keyword = (this.data.keyword || '').trim();
        if (!keyword || this.data.searching) return;
        this.saveHistory(keyword);
        this.setData({ searching: true, searched: true });
        const like = '%' + keyword + '%';
        try {
            const [magRes, bookRes, videoRes, kbRes] = await Promise.all([
                cloud.database.from('magazines').select('*').or('title.ilike.' + like + ',summary.ilike.' + like + ',issue_no.ilike.' + like),
                cloud.database.from('books').select('*').or('title.ilike.' + like + ',subtitle.ilike.' + like + ',summary.ilike.' + like + ',author.ilike.' + like),
                cloud.database.from('videos').select('*').or('title.ilike.' + like + ',summary.ilike.' + like + ',category.ilike.' + like),
                cloud.database.from('kb_documents').select('id,title,source_type,source_ref,content').or('title.ilike.' + like + ',content.ilike.' + like),
            ]);
            this.setData({
                searching: false,
                magazines: (magRes.data || []).map(decorate),
                books: (bookRes.data || []).map(decorate),
                videos: (videoRes.data || []).map(decorate),
                articles: (kbRes.data || []).map((d) => ({
                    id: d.id,
                    title: d.title,
                    source_ref: d.source_ref || d.source_type || '',
                    snippet: (d.content || '').slice(0, 80) + '…',
                })),
            });
        } catch (e) {
            this.setData({ searching: false });
            wx.showToast({ title: '搜索失败，请重试', icon: 'none' });
        }
    },

    goMagazine(e) {
        wx.navigateTo({ url: '/pages/magazine-detail/magazine-detail?id=' + e.currentTarget.dataset.id });
    },

    goBook(e) {
        wx.navigateTo({ url: '/pages/book-detail/book-detail?id=' + e.currentTarget.dataset.id });
    },

    goVideo(e) {
        wx.navigateTo({ url: '/pages/video-detail/video-detail?id=' + e.currentTarget.dataset.id });
    },

    goAskAi() {
        wx.navigateTo({ url: '/pages/ai-chat/ai-chat' });
    },
});
