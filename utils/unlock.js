// 解锁状态管理（演示环境：本地存储持久化，正式环境应对接真实支付与订单）
const KEY = 'unlock_store';

function getStore() {
    try {
        return wx.getStorageSync(KEY) || { member: false, items: {} };
    } catch (e) {
        return { member: false, items: {} };
    }
}

function saveStore(s) {
    wx.setStorageSync(KEY, s);
}

function isMember() {
    return !!getStore().member;
}

function setMember() {
    const s = getStore();
    s.member = true;
    saveStore(s);
}

function itemKey(type, id) {
    return type + ':' + id;
}

function isItemUnlocked(type, id) {
    return !!getStore().items[itemKey(type, id)];
}

function unlockItem(type, id) {
    const s = getStore();
    s.items[itemKey(type, id)] = true;
    saveStore(s);
}

// 完整访问权限：免费内容，或已开通会员，或已单独购买
function canAccess(item, type) {
    if (!item) return false;
    if (item.access === 'free') return true;
    if (isMember()) return true;
    return isItemUnlocked(type, item.id);
}

module.exports = { isMember, setMember, isItemUnlocked, unlockItem, canAccess };
