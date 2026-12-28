const { createMiniProgramWorkBuddyCloud } = require('@tencent-ai/workbuddy-cloud-sdk/miniprogram');
const { createDiagnosticWx } = require('./workbuddy-cloud-diagnostics');

const cloud = createMiniProgramWorkBuddyCloud({
    endpoint: 'https://mp-api.app.workbuddy.host',
    publishableKey: 'wbpk_UbnLFNA23t5osH4fF4O1tp_DWqoD39DFuh77MyK7ZpF9mmeqtHh7QbY',
    workBuddyOAuthClientId: 'cb_jq6QyEPkOkJXPcpz0JxS_wbapp_UbnLFNA23t5osH4fF4O1tp',
    wx: createDiagnosticWx(wx),
});

module.exports = { cloud };
