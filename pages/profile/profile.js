const { cloud } = require('../../utils/cloud');
const unlock = require('../../utils/unlock');

const app = getApp();

Page({
    data: {
        loggedIn: false,
        loggingIn: false,
        userName: '',
        history: [],
        historyLoading: false,
        isMember: false,
        paywallVisible: false,
    },

    onShow() {
        this.setData({ isMember: unlock.isMember() });
        this.refreshSession();
    },

    async refreshSession() {
        try {
            const { data: session } = await app.ensureSession();
            if (session && session.user) {
                this.setData({
                    loggedIn: true,
                    userName: session.user.name || session.user.nickname || '微信用户',
                });
                this.loadHistory();
            } else {
                this.setData({ loggedIn: false, userName: '', history: [] });
            }
        } catch (e) {
            this.setData({ loggedIn: false, userName: '', history: [] });
        }
    },

    async onLogin() {
        if (this.data.loggingIn) return;
        this.setData({ loggingIn: true });
        try {
            const session = await app.wechatLogin();
            this.setData({
                loggedIn: true,
                userName: (session && session.user && (session.user.name || session.user.nickname)) || '微信用户',
            });
            this.loadHistory();
        } catch (e) {
            wx.showToast({ title: '登录失败，请重试', icon: 'none' });
        } finally {
            this.setData({ loggingIn: false });
        }
    },

    async loadHistory() {
        this.setData({ historyLoading: true });
        try {
            const { data, error } = await cloud.database
                .from('qa_history')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(20);
            if (error) throw error;
            this.setData({ history: data || [] });
        } catch (e) {
            this.setData({ history: [] });
        } finally {
            this.setData({ historyLoading: false });
        }
    },

    goAiChat() {
        wx.navigateTo({ url: '/pages/ai-chat/ai-chat' });
    },

    openMemberPaywall() {
        this.setData({ paywallVisible: true });
    },

    closePaywall() {
        this.setData({ paywallVisible: false });
    },

    onUnlocked() {
        unlock.setMember();
        this.setData({ paywallVisible: false, isMember: true });
        wx.showToast({ title: '会员已开通（演示）', icon: 'success' });
    },

    onAbout() {
        wx.showModal({
            title: '关于云上大飞机',
            content: '上海《大飞机》杂志社有限公司官方小程序，提供大飞机科普、数字期刊、航空影像等内容服务。',
            showCancel: false,
            confirmText: '知道了',
        });
    },
});
