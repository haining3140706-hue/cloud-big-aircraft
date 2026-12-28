const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');

Page({
    data: {
        loading: true,
        error: '',
        books: [],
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
                .from('books')
                .select('*')
                .order('created_at', { ascending: false });
            if (error) throw error;
            this.setData({ loading: false, books: (data || []).map(decorate) });
        } catch (e) {
            this.setData({ loading: false, error: '图书列表加载失败，请稍后重试' });
        }
    },

    goBook(e) {
        const { id } = e.currentTarget.dataset;
        wx.navigateTo({ url: '/pages/book-detail/book-detail?id=' + id });
    },
});
