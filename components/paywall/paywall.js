Component({
    properties: {
        visible: { type: Boolean, value: false },
        title: { type: String, value: '解锁完整内容' },
        targetLabel: { type: String, value: '本期内容' },
        priceText: { type: String, value: '' },
        memberOnly: { type: Boolean, value: false },
    },

    data: {
        selected: 'single',
        paying: false,
        paid: false,
    },

    methods: {
        onMaskTap() {
            if (!this.data.paying) this.triggerEvent('close');
        },

        onSelect(e) {
            this.setData({ selected: e.currentTarget.dataset.mode });
        },

        onConfirm() {
            if (this.data.paying || this.data.paid) return;
            this.setData({ paying: true });
            // 模拟支付流程（演示环境，不产生真实扣费）
            setTimeout(() => {
                this.setData({ paying: false, paid: true });
                setTimeout(() => {
                    const mode = this.data.selected;
                    this.setData({ paid: false });
                    this.triggerEvent('unlocked', { mode });
                }, 800);
            }, 1200);
        },
    },
});
