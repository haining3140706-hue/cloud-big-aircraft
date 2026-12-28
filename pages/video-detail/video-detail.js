const { cloud } = require('../../utils/cloud');
const { decorate } = require('../../utils/access');
const unlock = require('../../utils/unlock');

// 模拟播放：完整片长映射为 100 进度 tick，每 tick 200ms（演示节奏）
const TICK_MS = 200;
const FULL_TICKS = 100;
const TRIAL_TICKS = 30; // 试看约 30% 进度

Page({
    data: {
        loading: true,
        error: '',
        video: null,
        related: [],
        // 模拟播放器
        playing: false,
        progress: 0,
        trialMode: false, // 当前为试看模式
        trialEnded: false,
        unlockedAll: false,
        paywallVisible: false,
    },

    onLoad(options) {
        this.id = Number(options.id);
        this.loadDetail();
    },

    onUnload() {
        this.stopTimer();
    },

    onHide() {
        this.pausePlay();
    },

    async loadDetail() {
        this.setData({ loading: true, error: '' });
        try {
            const { data, error } = await cloud.database
                .from('videos')
                .select('*')
                .eq('id', this.id)
                .single();
            if (error) throw error;
            if (!data) throw new Error('not found');
            const video = decorate(data);
            const relRes = await cloud.database
                .from('videos')
                .select('*')
                .eq('category', video.category)
                .neq('id', video.id)
                .limit(4);
            this.setData({
                loading: false,
                video,
                related: (relRes.data || []).map(decorate),
                unlockedAll: unlock.canAccess(video, 'video'),
            });
        } catch (e) {
            this.setData({ loading: false, error: '影像信息加载失败' });
        }
    },

    stopTimer() {
        if (this.playTimer) {
            clearInterval(this.playTimer);
            this.playTimer = null;
        }
    },

    pausePlay() {
        this.stopTimer();
        if (this.data.playing) this.setData({ playing: false });
    },

    onPlayTap() {
        if (this.data.playing) {
            this.pausePlay();
            return;
        }
        if (this.data.trialEnded && !this.data.unlockedAll) {
            this.openPaywall();
            return;
        }
        const trialMode = !this.data.unlockedAll && this.data.video.access !== 'free';
        this.setData({ playing: true, trialMode });
        this.stopTimer();
        this.playTimer = setInterval(() => {
            let p = this.data.progress + 1;
            const limit = this.data.trialMode ? TRIAL_TICKS : FULL_TICKS;
            if (p >= limit) {
                this.stopTimer();
                if (this.data.trialMode) {
                    // 试看结束
                    this.setData({ playing: false, progress: 0, trialEnded: true });
                } else {
                    // 播放完毕
                    this.setData({ playing: false, progress: 0 });
                    wx.showToast({ title: '播放完毕（演示）', icon: 'none' });
                }
                return;
            }
            this.setData({ progress: p });
        }, TICK_MS);
    },

    onWatchFull() {
        this.openPaywall();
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
            unlock.unlockItem('video', this.id);
        }
        this.setData({
            paywallVisible: false,
            trialEnded: false,
            unlockedAll: true,
        });
        wx.showToast({ title: mode === 'member' ? '会员已开通' : '已解锁本片', icon: 'success' });
        // 解锁后自动开始完整播放
        setTimeout(() => this.onPlayTap(), 600);
    },

    goVideo(e) {
        this.stopTimer();
        const { id } = e.currentTarget.dataset;
        wx.redirectTo({ url: '/pages/video-detail/video-detail?id=' + id });
    },
});
