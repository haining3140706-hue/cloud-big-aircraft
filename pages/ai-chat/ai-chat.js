const { cloud } = require('../../utils/cloud');

const app = getApp();

// 本地知识库检索：按关键词重合度打分
function scoreDoc(doc, keywords) {
    const text = (doc.title || '') + '\n' + (doc.content || '');
    let score = 0;
    keywords.forEach((kw) => {
        if (!kw) return;
        if (text.indexOf(kw) >= 0) score += (doc.title || '').indexOf(kw) >= 0 ? 3 : 1;
    });
    return score;
}

function extractKeywords(question) {
    // 去掉标点，按2-4字滑动窗口取词，简单实用
    const cleaned = question.replace(/[，。！？、；：""''（）()\s\.,!\?;:]/g, '');
    const kws = [];
    for (let len = 4; len >= 2; len--) {
        for (let i = 0; i + len <= cleaned.length; i++) {
            kws.push(cleaned.slice(i, i + len));
        }
    }
    // 常见停用
    const stop = ['什么', '怎么', '为什么', '多少', '哪些', '请问', '一下', '告诉我', '介绍'];
    return kws.filter((k) => stop.indexOf(k) < 0).slice(0, 40);
}

Page({
    data: {
        loggedIn: false,
        checking: true,
        messages: [], // {role, content, sources}
        inputValue: '',
        sending: false,
        kbDocs: [],
        scrollToId: '',
    },

    onLoad() {
        this.conversationId = 'conv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        this.initPage();
    },

    async initPage() {
        try {
            const { data: session } = await app.ensureSession();
            const loggedIn = !!(session && session.user);
            this.setData({ loggedIn, checking: false });
            if (loggedIn) {
                this.prepareChat();
            }
        } catch (e) {
            this.setData({ loggedIn: false, checking: false });
        }
    },

    async onLogin() {
        try {
            wx.showLoading({ title: '登录中…' });
            await app.wechatLogin();
            wx.hideLoading();
            this.setData({ loggedIn: true });
            this.prepareChat();
        } catch (e) {
            wx.hideLoading();
            wx.showToast({ title: '登录失败，请重试', icon: 'none' });
        }
    },

    async prepareChat() {
        // 预取知识库
        try {
            const { data } = await cloud.database
                .from('kb_documents')
                .select('id,title,source_type,source_ref,content');
            this.setData({ kbDocs: data || [] });
        } catch (e) {
            // 知识库拉取失败不阻塞聊天，退化为无引用回答
        }
    },

    onInput(e) {
        this.setData({ inputValue: e.detail.value });
    },

    onQuickAsk(e) {
        const q = e.currentTarget.dataset.q;
        this.setData({ inputValue: q });
        this.onSend();
    },

    retrieveDocs(question) {
        const kws = extractKeywords(question);
        return this.data.kbDocs
            .map((doc) => ({ doc, score: scoreDoc(doc, kws) }))
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 3)
            .map((x) => x.doc);
    },

    async onSend() {
        const question = (this.data.inputValue || '').trim();
        if (!question || this.data.sending) return;
        if (!this.data.loggedIn) {
            wx.showToast({ title: '请先登录', icon: 'none' });
            return;
        }

        const messages = this.data.messages.concat([{ role: 'user', content: question }]);
        const aiIndex = messages.length;
        messages.push({ role: 'assistant', content: '', sources: [] });
        this.setData({
            messages,
            inputValue: '',
            sending: true,
            scrollToId: 'msg-' + aiIndex,
        });

        // RAG 检索
        const docs = this.retrieveDocs(question);
        let systemPrompt = '你是"云上大飞机"小程序的航空科普助手，基于上海《大飞机》杂志社的授权出版内容回答用户关于大飞机、民航客机、航空工业的问题。回答要准确、通俗、有条理，适合公众阅读。';
        if (docs.length > 0) {
            systemPrompt += '\n\n以下是与问题相关的资料内容，请优先依据这些资料回答，并在引用资料的语句后标注来源编号，如[1][2]：\n';
            docs.forEach((doc, i) => {
                systemPrompt += '\n[' + (i + 1) + ']《' + doc.title + '》\n' + doc.content + '\n';
            });
            systemPrompt += '\n如果资料中没有相关内容，可以基于通用知识回答，但需说明"该内容未收录于本刊资料"。';
        } else {
            systemPrompt += '\n\n当前未检索到相关资料，请基于通用知识回答，并说明"该内容未收录于本刊资料"。';
        }

        const llmMessages = [{ role: 'system', content: systemPrompt }];
        // 带上最近几轮对话上下文
        const historyTurns = messages.slice(0, aiIndex).slice(-6);
        historyTurns.forEach((m) => {
            if (m.role === 'user' || (m.role === 'assistant' && m.content)) {
                llmMessages.push({ role: m.role, content: m.content });
            }
        });

        let answer = '';
        try {
            const stream = await cloud.llm.chat.completions.create({
                model: 'auto',
                messages: llmMessages,
                stream: true,
                conversationId: this.conversationId,
            });
            for await (const chunk of stream) {
                const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
                const piece = delta && delta.content;
                if (piece) {
                    answer += piece;
                    const updated = this.data.messages.slice();
                    updated[aiIndex] = { role: 'assistant', content: answer, sources: [] };
                    this.setData({ messages: updated, scrollToId: 'msg-' + aiIndex });
                }
            }
            if (!answer) {
                answer = '暂时无法生成回答，请稍后重试。';
            }
        } catch (e) {
            answer = '回答生成失败，请稍后重试。';
        }

        // 完成：挂上来源 + 更新额度 + 落库
        const finalMessages = this.data.messages.slice();
        finalMessages[aiIndex] = {
            role: 'assistant',
            content: answer,
            sources: docs.map((d) => ({ title: d.title, source_ref: d.source_ref || d.source_type || '' })),
        };
        this.setData({
            messages: finalMessages,
            sending: false,
        });

        try {
            const { data: session } = await app.ensureSession();
            await cloud.database.from('qa_history').insert({
                owner_name: (session && session.user && (session.user.name || session.user.nickname)) || '微信用户',
                question,
                answer,
            });
        } catch (e) {
            // 记录失败不影响主流程
        }
    },
});
