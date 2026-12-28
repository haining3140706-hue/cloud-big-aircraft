const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');

Page({
    data: {
        loading: true,
        error: '',
        videos: [],
        categories: [],
        activeCategory: 'all',
    },

    onLoad() {
        this.loadList();
    },

    onPullDownRefresh() {
        this.loadList().then(() => wx.stopPullDownRefresh());
    },

    async loadList() {
        this.setData({ loading: true, error: '' });
        try {
            const { data, error } = await cloud.database
                .from('videos')
                .select('*')
                .order('created_at', { ascending: false });
            if (error) throw error;
            const videos = (data || []).map(decorate);
            const catSet = [];
            videos.forEach((v) => {
                if (v.category && catSet.indexOf(v.category) < 0) catSet.push(v.category);
            });
            this.setData({ loading: false, videos, categories: catSet });
        } catch (e) {
            this.setData({ loading: false, error: '影像列表加载失败，请稍后重试' });
        }
    },

    switchCategory(e) {
        this.setData({ activeCategory: e.currentTarget.dataset.category });
    },

    goVideo(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/video-detail/video-detail?id=' + id });
    },
});
