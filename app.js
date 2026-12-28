try {
    require('@tencent-ai/workbuddy-analytics').init({ applicationId: '__WORKBUDDY_APPLICATION_ID__' });
} catch (_) {}

const { cloud } = require('./utils/cloud');

App({
    globalData: {
        appName: '云上大飞机',
    },
    onLaunch() {
        // 全局加载思源黑体网络字体（子集 woff2，约 1.25MB）
        // iOS/安卓/Windows 预览统一使用；加载失败自动回退系统字体
        // 注：部分预览运行时没有 wx.loadFontFace，调用会抛错并弹出黄色提示，这里先判断再调用。
        if (typeof wx.loadFontFace !== 'function') return;
        wx.loadFontFace({
            global: true,
            family: 'SourceHanSansSC',
            source: 'url("https://cdn.jsdelivr.net/gh/haining3140706-hue/cloud-big-aircraft-assets@main/SourceHanSansSC-Regular-subset.woff2")',
            scopes: ['webview', 'native'],
            fail() {
                // 静默回退到字体栈中的系统字体
            },
        });
    },
    ensureSession() {
        if (!this.sessionPromise) {
            this.sessionPromise = cloud.auth.getSession();
        }
        return this.sessionPromise;
    },
    resetSession() {
        this.sessionPromise = null;
    },
    // 微信登录：成功返回 session，失败抛出 error
    async wechatLogin() {
        const code = await new Promise((resolve, reject) => {
            wx.login({
                success: (res) => resolve(res.code),
                fail: (err) => reject(err),
            });
        });
        const appid = wx.getAccountInfoSync().miniProgram.appId;
        const { data: session, error } = await cloud.auth.signInWithWechat(code, appid);
        if (error) throw error;
        this.resetSession();
        return session;
    },
});
