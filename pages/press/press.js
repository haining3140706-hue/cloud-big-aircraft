const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');

Page({
    data: {
        loading: true,
        error: '',
        magazines: [],
        years: [],
        activeYear: 'all',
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
                .from('magazines')
                .select('*')
                .order('year', { ascending: false })
                .order('issue_no', { ascending: false });
            if (error) throw error;
            const magazines = (data || []).map(decorate);
            const yearSet = [];
            magazines.forEach((m) => {
                if (m.year && yearSet.indexOf(m.year) < 0) yearSet.push(m.year);
            });
            this.setData({ loading: false, magazines, years: yearSet });
        } catch (e) {
            this.setData({ loading: false, error: '期刊列表加载失败，请稍后重试' });
        }
    },

    switchYear(e) {
        this.setData({ activeYear: e.currentTarget.dataset.year });
    },

    goMagazine(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/magazine-detail/magazine-detail?id=' + id });
    },
});
