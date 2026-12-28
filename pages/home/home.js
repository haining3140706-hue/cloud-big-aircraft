const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');

Page({
    data: {
        loading: true,
        error: '',
        magazines: [],
        books: [],
        featuredVideo: null,
        bannerMagazine: null,
    },

    onLoad() {
        this.loadAll();
    },

    onPullDownRefresh() {
        this.loadAll().then(() => wx.stopPullDownRefresh());
    },

    async loadAll() {
        this.setData({ loading: true, error: '' });
        try {
            const [magRes, bookRes, videoRes] = await Promise.all([
                cloud.database.from('magazines').select('*').order('year', { ascending: false }).order('issue_no', { ascending: false }).limit(6),
                cloud.database.from('books').select('*').order('created_at', { ascending: false }).limit(4),
                cloud.database.from('videos').select('*').order('created_at', { ascending: false }).limit(4),
            ]);
            if (magRes.error) throw magRes.error;
            if (bookRes.error) throw bookRes.error;
            if (videoRes.error) throw videoRes.error;
            const magazines = (magRes.data || []).map(decorate);
            const featuredRaw = (videoRes.data || [])[0] || null;
            this.setData({
                loading: false,
                magazines,
                books: (bookRes.data || []).map(decorate),
                featuredVideo: featuredRaw ? decorate(featuredRaw) : null,
                bannerMagazine: magazines.find((m) => m.is_new) || magazines[0] || null,
            });
        } catch (e) {
            this.setData({ loading: false, error: '内容加载失败，请稍后重试' });
        }
    },

    goSearch() {
        wx.navigateTo({ url: '/pages/search/search' });
    },

    goAiChat() {
        wx.navigateTo({ url: '/pages/ai-chat/ai-chat' });
    },

    goMagazine(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/magazine-detail/magazine-detail?id=' + id });
    },

    goBook(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/book-detail/book-detail?id=' + id });
    },

    goVideo(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/video-detail/video-detail?id=' + id });
    },

    goTab(e) {
        const { url } = e.currentTarget.dataset;
        wx.switchTab({ url });
    },
});
