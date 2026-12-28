// 资源访问属性的展示辅助
const ACCESS_META = {
    free: { label: '免费', badgeClass: 'badge-free' },
    trial: { label: '试读', badgeClass: 'badge-trial' },
    member: { label: '会员', badgeClass: 'badge-member' },
    display: { label: '介绍展示', badgeClass: 'badge-display' },
};

function accessMeta(access) {
    return ACCESS_META[access] || ACCESS_META.free;
}

function priceText(item) {
    if (!item || !item.price || Number(item.price) <= 0) return '';
    return '¥' + Number(item.price).toFixed(2);
}

// 封面与海报：库里存的是 CDN 地址，但该 CDN 对图片会 301 跳转到
// raw.githubusercontent.com，小程序运行环境取不到，实测全部裂图。
// 这里把已知的远端地址换成本地包内资源；换正式图床后删掉本函数即可。
function resolveAsset(url) {
    if (!url || typeof url !== 'string') return url;
    if (url.indexOf('cloud-big-aircraft-assets') < 0) return url;
    const name = url.split('/').pop().split('?')[0];
    if (name.indexOf('cover-') === 0) return '/images/covers/' + name;
    if (name.indexOf('poster-') === 0) return '/images/posters/' + name;
    return url;
}

function decorate(item) {
    const meta = accessMeta(item.access);
    return Object.assign({}, item, {
        accessLabel: meta.label,
        badgeClass: meta.badgeClass,
        priceText: priceText(item),
        coverClass: 'cover-' + (item.cover_theme || 'navy'),
        cover_url: resolveAsset(item.cover_url),
        poster_url: resolveAsset(item.poster_url),
    });
}

module.exports = { decorate, resolveAsset };
