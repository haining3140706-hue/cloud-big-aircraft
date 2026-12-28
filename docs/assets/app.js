/* ==========================================================================
   云上大飞机 H5 版 · 单页应用
   由微信小程序源码 1:1 复刻为网页（hash 路由），数据内嵌于 assets/data.js。
   与小程序端的三处差异：
     1. 无微信授权登录 → 「微信登录」为演示态，写入本地会话；
     2. 支付为模拟流程 → 与小程序一致（本地解锁记录），不产生真实扣费；
     3. AI 问答不接大模型 → 本地知识库检索后直接给出带出处的摘录回答。
   ========================================================================== */
(function () {
  'use strict';

  var D = window.__BACA__ || { magazines: [], books: [], videos: [], kb: [], MAG_CHAPTERS: [], BOOK_CHAPTERS: {}, MAG_CONTENT: {}, BOOK_CONTENT: {} };

  var phone = document.getElementById('phone');
  var screenEl = document.getElementById('screen');
  var navTitleEl = document.getElementById('navTitle');
  var navBackEl = document.getElementById('navBack');
  var overlayEl = document.getElementById('overlay');
  var toastEl = document.getElementById('toast');
  var tabbarEl = document.getElementById('tabbar');

  // ------------------------------------------------------------------
  // 基础工具
  // ------------------------------------------------------------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function lsGet(key, def) {
    try {
      var raw = localStorage.getItem('baca_' + key);
      return raw == null ? def : JSON.parse(raw);
    } catch (e) { return def; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem('baca_' + key, JSON.stringify(val)); } catch (e) {}
  }
  function lsDel(key) {
    try { localStorage.removeItem('baca_' + key); } catch (e) {}
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  var toastTimer = null;
  function showToast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1500);
  }

  // ------------------------------------------------------------------
  // 访问权益 & 资源映射（对应 utils/access.js）
  // ------------------------------------------------------------------
  var ACCESS_META = {
    free: { label: '免费', badgeClass: 'badge-free' },
    trial: { label: '试读', badgeClass: 'badge-trial' },
    member: { label: '会员', badgeClass: 'badge-member' },
    display: { label: '介绍展示', badgeClass: 'badge-display' }
  };
  function priceText(item) {
    if (!item || !item.price || Number(item.price) <= 0) return '';
    return '¥' + Number(item.price).toFixed(2);
  }
  // 库里存的是 CDN 地址，H5 使用随仓库托管的本地图片
  function resolveAsset(url) {
    if (!url || typeof url !== 'string') return url;
    var name = url.split('/').pop().split('?')[0];
    if (name.indexOf('cover-') === 0) return 'images/covers/' + name;
    if (name.indexOf('poster-') === 0) return 'images/posters/' + name;
    return url;
  }
  function decorate(item) {
    var meta = ACCESS_META[item.access] || ACCESS_META.free;
    var out = {};
    for (var k in item) if (Object.prototype.hasOwnProperty.call(item, k)) out[k] = item[k];
    out.accessLabel = meta.label;
    out.badgeClass = meta.badgeClass;
    out.priceText = priceText(item);
    out.coverClass = 'cover-' + (item.cover_theme || 'navy');
    out.cover_url = resolveAsset(item.cover_url);
    out.poster_url = resolveAsset(item.poster_url);
    return out;
  }

  var MAGAZINES = (D.magazines || []).map(decorate);
  var BOOKS = (D.books || []).map(decorate);
  var VIDEOS = (D.videos || []).map(decorate);
  var KB = D.kb || [];

  function issueNum(m) {
    var r = /第(\d+)期/.exec(m.issue_no || '');
    return r ? Number(r[1]) : 0;
  }
  function sortMagazines(list) {
    return list.slice().sort(function (a, b) { return (b.year - a.year) || (issueNum(b) - issueNum(a)); });
  }
  function sortByCreatedDesc(list) {
    return list.slice().sort(function (a, b) { return String(b.created_at || '').localeCompare(String(a.created_at || '')); });
  }

  function findMag(id) { for (var i = 0; i < MAGAZINES.length; i++) if (MAGAZINES[i].id === id) return MAGAZINES[i]; return null; }
  function findBook(id) { for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].id === id) return BOOKS[i]; return null; }
  function findVideo(id) { for (var i = 0; i < VIDEOS.length; i++) if (VIDEOS[i].id === id) return VIDEOS[i]; return null; }

  // ------------------------------------------------------------------
  // 解锁状态（对应 utils/unlock.js，localStorage 持久化）
  // ------------------------------------------------------------------
  function getStore() {
    var s = lsGet('unlock_store', null);
    if (!s || typeof s !== 'object') s = { member: false, items: {} };
    if (!s.items || typeof s.items !== 'object') s.items = {};
    return s;
  }
  function saveStore(s) { lsSet('unlock_store', s); }
  var unlock = {
    isMember: function () { return !!getStore().member; },
    setMember: function () { var s = getStore(); s.member = true; saveStore(s); },
    isItemUnlocked: function (type, id) { return !!getStore().items[type + ':' + id]; },
    unlockItem: function (type, id) { var s = getStore(); s.items[type + ':' + id] = true; saveStore(s); },
    canAccess: function (item, type) {
      if (!item) return false;
      if (item.access === 'free') return true;
      if (this.isMember()) return true;
      return this.isItemUnlocked(type, item.id);
    }
  };

  // ------------------------------------------------------------------
  // 演示会话（替代微信登录）
  // ------------------------------------------------------------------
  function getSession() { return lsGet('session', null); }
  function setSession(s) { lsSet('session', s); }

  // ------------------------------------------------------------------
  // 通用局部模板
  // ------------------------------------------------------------------
  function badgeHtml(item) {
    return '<span class="badge ' + item.badgeClass + '">' + esc(item.accessLabel) + '</span>';
  }
  function videoSceneHtml() {
    return '<div class="video-scene"><div class="moon"></div><div class="mountain m1"></div><div class="mountain m2"></div></div>';
  }
  function coverBlock(item, extraClass) {
    // 期刊封面（大飞机刊名 + 期号 + 新刊角标）
    var out = '<div class="' + extraClass + ' ' + item.coverClass + (item.cover_url ? ' has-img' : '') + '">';
    if (item.cover_url) {
      out += '<img class="cover-img" src="' + esc(item.cover_url) + '" alt="" loading="lazy"><div class="cover-mask"></div>';
    }
    out += '<div class="cover-title">大飞机</div><div class="cover-sub">LARGE AIRCRAFT</div><div class="cover-issue">' + esc(item.issue_no) + '</div>';
    if (item.is_new) out += '<div class="cover-flag">新刊</div>';
    out += '</div>';
    return out;
  }

  // ------------------------------------------------------------------
  // 浮层：支付弹层 / 弹窗
  // ------------------------------------------------------------------
  var overlay = { type: null, opts: null, selected: 'single', paying: false, paid: false, timers: [] };

  function clearOverlayTimers() {
    overlay.timers.forEach(function (t) { clearTimeout(t); });
    overlay.timers = [];
  }
  function closeOverlay() {
    clearOverlayTimers();
    overlay.type = null;
    overlay.opts = null;
    overlay.paying = false;
    overlay.paid = false;
    overlayEl.innerHTML = '';
  }
  function openPaywall(opts) {
    clearOverlayTimers();
    overlay.type = 'paywall';
    overlay.opts = opts || {};
    overlay.selected = overlay.opts.memberOnly ? 'member' : 'single';
    overlay.paying = false;
    overlay.paid = false;
    renderPaywall();
  }
  function renderPaywall() {
    var o = overlay.opts || {};
    var target = o.targetLabel || '本期内容';
    var html = '<div class="paywall-mask" data-ov="mask"><div class="paywall-sheet" data-ov="sheet">';
    if (!overlay.paid) {
      html += '<div class="sheet-handle"></div>' +
        '<div class="sheet-title">' + esc(o.title || '解锁完整内容') + '</div>' +
        '<div class="sheet-target">' + esc(target) + '</div>' +
        '<div class="option-list">';
      if (!o.memberOnly) {
        html += '<div class="option ' + (overlay.selected === 'single' ? 'selected' : '') + '" data-ov="select" data-mode="single">' +
          '<div class="option-main"><div class="option-name">单篇购买</div><div class="option-sub">仅解锁' + esc(target) + '</div></div>' +
          '<div class="option-price">' + esc(o.priceText || '¥6.00') + '</div></div>';
      }
      html += '<div class="option ' + (overlay.selected === 'member' ? 'selected' : '') + '" data-ov="select" data-mode="member">' +
        '<div class="option-main"><div class="option-name">开通会员 <span class="option-reco">推荐</span></div><div class="option-sub">畅读全部期刊 · 图书 · 影像</div></div>' +
        '<div class="option-price member">¥18.00<span class="option-unit">/月</span></div></div>' +
        '</div>' +
        '<div class="confirm-btn ' + (overlay.paying ? 'paying' : '') + '" data-ov="confirm">' + (overlay.paying ? '支付中…' : '确认支付（模拟）') + '</div>' +
        '<div class="sheet-note">演示环境 · 不会产生真实扣费；正式上线后接入微信支付</div>';
    } else {
      html += '<div class="paid-box"><div class="paid-icon">✓</div><div class="paid-title">解锁成功</div><div class="paid-sub">内容已可完整访问</div></div>';
    }
    html += '</div></div>';
    overlayEl.innerHTML = html;
  }
  function openModal(opts) {
    clearOverlayTimers();
    overlay.type = 'modal';
    overlay.opts = opts || {};
    overlayEl.innerHTML = '<div class="wx-modal-mask" data-ov="modal-mask"><div class="wx-modal">' +
      '<div class="wx-modal-title">' + esc(opts.title || '') + '</div>' +
      '<div class="wx-modal-content">' + esc(opts.content || '') + '</div>' +
      '<div class="wx-modal-btn" data-ov="modal-ok">' + esc(opts.confirmText || '确定') + '</div>' +
      '</div></div>';
  }
  overlayEl.addEventListener('click', function (e) {
    if (overlay.type === 'paywall') {
      var sel = e.target.closest('[data-ov="select"]');
      if (sel) { overlay.selected = sel.getAttribute('data-mode'); renderPaywall(); return; }
      var conf = e.target.closest('[data-ov="confirm"]');
      if (conf) {
        if (overlay.paying || overlay.paid) return;
        overlay.paying = true;
        renderPaywall();
        overlay.timers.push(setTimeout(function () {
          overlay.paying = false;
          overlay.paid = true;
          renderPaywall();
          overlay.timers.push(setTimeout(function () {
            var mode = overlay.selected;
            var cb = overlay.opts && overlay.opts.onUnlocked;
            overlay.paid = false;
            closeOverlay();
            if (cb) cb(mode);
          }, 800));
        }, 1200));
        return;
      }
      var mask = e.target.closest('[data-ov="mask"]');
      if (mask && !e.target.closest('[data-ov="sheet"]')) {
        if (!overlay.paying) {
          var onClose = overlay.opts && overlay.opts.onClose;
          closeOverlay();
          if (onClose) onClose();
        }
      }
    } else if (overlay.type === 'modal') {
      var ok = e.target.closest('[data-ov="modal-ok"]');
      var mmask = e.target.closest('[data-ov="modal-mask"]');
      if (ok || (mmask && !e.target.closest('.wx-modal'))) closeOverlay();
    }
  });

  // ------------------------------------------------------------------
  // 路由与页面挂载
  // ------------------------------------------------------------------
  var app = { stack: [], page: null };

  function normalize(hash) { return hash.charAt(0) === '#' ? hash : '#' + hash; }
  function currentHash() { return location.hash || '#/home'; }

  function parseRoute(hash) {
    var path = String(hash || '#/home').replace(/^#/, '');
    var segs = path.split('/').filter(function (s) { return s !== ''; });
    if (!segs.length) return { key: 'home', params: {} };
    var k = segs[0];
    if (segs.length === 1) {
      if (['home', 'press', 'books', 'videos', 'profile', 'search', 'ai-chat'].indexOf(k) >= 0) return { key: k, params: {} };
    }
    if (segs.length === 2 && k === 'magazine') return { key: 'magazine-detail', params: { id: Number(segs[1]) } };
    if (segs.length === 2 && k === 'book') return { key: 'book-detail', params: { id: Number(segs[1]) } };
    if (segs.length === 2 && k === 'video') return { key: 'video-detail', params: { id: Number(segs[1]) } };
    if (segs.length === 4 && k === 'reader') return { key: 'reader', params: { type: segs[1], id: Number(segs[2]), ch: Number(segs[3]) } };
    return { key: 'home', params: {} };
  }

  var FACTORY = {
    'home': function (p) { return createHome(p); },
    'press': function (p) { return createPress(p); },
    'books': function (p) { return createBooks(p); },
    'videos': function (p) { return createVideos(p); },
    'profile': function (p) { return createProfile(p); },
    'search': function (p) { return createSearch(p); },
    'ai-chat': function (p) { return createAiChat(p); },
    'magazine-detail': function (p) { return createMagazineDetail(p); },
    'book-detail': function (p) { return createBookDetail(p); },
    'video-detail': function (p) { return createVideoDetail(p); },
    'reader': function (p) { return createReader(p); }
  };

  function updateNavTitle() {
    var page = app.page;
    var t = page ? (typeof page.title === 'function' ? page.title() : page.title) : '云上大飞机';
    t = t || '云上大飞机';
    navTitleEl.textContent = t;
    document.title = t === '云上大飞机' ? t : t + ' · 云上大飞机';
  }

  function renderPage() {
    var page = app.page;
    if (!page) return;
    var st = screenEl.scrollTop;
    screenEl.innerHTML = page.html();
    if (typeof page.after === 'function') page.after(screenEl);
    screenEl.scrollTop = st;
    updateNavTitle();
  }

  function setState(partial) {
    var page = app.page;
    if (!page) return;
    if (partial) {
      for (var k in partial) {
        if (Object.prototype.hasOwnProperty.call(partial, k)) page.state[k] = partial[k];
      }
    }
    renderPage();
  }

  function mountPage(hash) {
    var route = parseRoute(hash);
    if (app.page && typeof app.page.onLeave === 'function') {
      try { app.page.onLeave(); } catch (e) {}
    }
    closeOverlay();
    var page = FACTORY[route.key](route.params || {});
    app.page = page;
    var isTab = !!page.tab;
    phone.classList.toggle('non-tab', !isTab);
    phone.classList.toggle('can-back', !isTab);
    var items = tabbarEl.querySelectorAll('.tab-item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', items[i].getAttribute('data-tab') === page.scope);
    }
    screenEl.className = 'screen route-' + page.scope;
    screenEl.scrollTop = 0;
    screenEl.innerHTML = page.html();
    if (typeof page.after === 'function') page.after(screenEl);
    updateNavTitle();
    if (typeof page.mounted === 'function') page.mounted();
  }

  function push(hash) {
    hash = normalize(hash);
    if (app.stack[app.stack.length - 1] !== hash) app.stack.push(hash);
    if (currentHash() === hash) { mountPage(hash); return; }
    location.hash = hash; // 触发 hashchange → mountPage
  }
  function replace(hash) {
    hash = normalize(hash);
    app.stack[app.stack.length - 1] = hash;
    try { history.replaceState(null, '', hash); } catch (e) { location.hash = hash; return; }
    mountPage(hash);
  }
  function switchTab(hash) {
    hash = normalize(hash);
    app.stack = [hash];
    try { history.replaceState(null, '', hash); } catch (e) { location.hash = hash; if (currentHash() === hash) mountPage(hash); return; }
    mountPage(hash);
  }
  function back() {
    if (app.stack.length > 1) {
      app.stack.pop();
      var prev = app.stack[app.stack.length - 1];
      try { history.replaceState(null, '', prev); } catch (e) {}
      mountPage(prev);
    } else {
      switchTab('#/home');
    }
  }

  window.addEventListener('hashchange', function () {
    var h = currentHash();
    var idx = app.stack.lastIndexOf(h);
    if (idx >= 0) app.stack = app.stack.slice(0, idx + 1);
    else app.stack.push(h);
    mountPage(h);
  });

  navBackEl.addEventListener('click', function () { back(); });
  tabbarEl.addEventListener('click', function (e) {
    var el = e.target.closest('.tab-item');
    if (!el) return;
    switchTab('#/' + el.getAttribute('data-tab'));
  });

  screenEl.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || !screenEl.contains(el)) return;
    var page = app.page;
    if (!page || !page.actions) return;
    var fn = page.actions[el.getAttribute('data-act')];
    if (fn) { e.preventDefault(); fn.call(page, el.dataset, el, e); }
  });
  screenEl.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.dataset || !el.dataset.input) return;
    var page = app.page;
    var fn = page && page.inputs && page.inputs[el.dataset.input];
    if (fn) fn.call(page, el.value, el, e);
  });
  screenEl.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.keyCode !== 13) return;
    var el = e.target;
    if (!el || !el.dataset || !el.dataset.enter) return;
    e.preventDefault();
    var page = app.page;
    var fn = page && page.actions && page.actions[el.dataset.enter];
    if (fn) fn.call(page, el.dataset, el, e);
  });

  // ==================================================================
  // 首页
  // ==================================================================
  function createHome() {
    var magazines = sortMagazines(MAGAZINES).slice(0, 6);
    var books = sortByCreatedDesc(BOOKS).slice(0, 4);
    var videos = sortByCreatedDesc(VIDEOS).slice(0, 4);
    var featuredVideo = videos[0] || null;
    var banner = null;
    for (var i = 0; i < magazines.length; i++) { if (magazines[i].is_new) { banner = magazines[i]; break; } }
    if (!banner) banner = magazines[0] || null;

    var page = {
      scope: 'home', tab: true, title: '云上大飞机', state: {}, actions: {},
      html: function () {
        var out = '<div class="page">';
        // 品牌头部
        out += '<div class="brand-header">' +
          '<div class="brand-logo"><span class="brand-plane-txt">✈</span></div>' +
          '<div class="brand-text"><div class="brand-name">云上大飞机</div><div class="brand-sub">上海《大飞机》杂志社官方平台</div></div>' +
          '</div>';
        // 搜索
        out += '<div class="search-wrap" data-act="goSearch"><div class="search-box">' +
          '<span class="search-icon">⌕</span><span class="search-placeholder">搜索期刊 / 图书 / 视频 / 文章</span><span class="search-hot">热搜：C919</span>' +
          '</div></div>';
        // Banner
        if (banner) {
          out += '<div class="banner" data-act="goMagazine" data-id="' + banner.id + '">' +
            (banner.cover_url ? '<img class="banner-img" src="' + esc(banner.cover_url) + '" alt="">' : '') +
            '<div class="banner-mask"></div>' +
            '<div class="banner-inner">' +
            '<div class="banner-tag">封面报道</div>' +
            '<div class="banner-title">' + esc(banner.issue_no) + '</div>' +
            '<div class="banner-desc">' + esc(banner.summary) + '</div>' +
            '<div class="banner-actions"><span class="banner-btn">立即阅读</span>' +
            '<div class="banner-dots"><div class="dot active"></div><div class="dot"></div><div class="dot"></div></div></div>' +
            '</div></div>';
        }
        // AI 问答入口
        out += '<div class="ai-entry card" data-act="goAiChat">' +
          '<div class="ai-bar"></div><div class="ai-icon">✦</div>' +
          '<div class="ai-text"><div class="ai-title-row"><span class="ai-title">AI 航空知识问答</span><span class="badge badge-member">来源可溯</span></div>' +
          '<div class="ai-sub">基于授权出版内容 · 回答标明出处</div></div>' +
          '<div class="ai-btn">去问一问</div></div>';

        // 最新期刊
        out += '<div class="section-head"><div class="bar"></div><div class="title">最新期刊</div><div class="more" data-act="goPress">按期检索 ›</div></div>';
        out += '<div class="mag-scroll"><div class="mag-row">';
        magazines.forEach(function (m) {
          out += '<div class="mag-item" data-act="goMagazine" data-id="' + m.id + '">' +
            coverBlock(m, 'mag-cover') +
            '<div class="mag-name">' + esc(m.summary) + '</div>' +
            '<div class="mag-meta">' + badgeHtml(m) + (m.priceText ? '<span class="mag-price">单买 ' + m.priceText + '</span>' : '') + '</div>' +
            '</div>';
        });
        out += '</div></div>';

        // 精选图书
        out += '<div class="section-head"><div class="bar"></div><div class="title">精选图书</div><div class="more" data-act="goBooks">全部 ›</div></div>';
        out += '<div class="book-card card">';
        books.forEach(function (b) {
          out += '<div class="book-row" data-act="goBook" data-id="' + b.id + '">' +
            '<div class="book-cover ' + b.coverClass + (b.cover_url ? ' has-img' : '') + '">' +
            (b.cover_url ? '<img class="cover-img" src="' + esc(b.cover_url) + '" alt="" loading="lazy">' : '<div class="cover-title book-cover-title">' + esc(b.title) + '</div>') +
            '</div>' +
            '<div class="book-info"><div class="book-title">' + esc(b.title) + '</div><div class="book-sub">' + esc(b.subtitle) + '</div>' +
            '<div class="book-badges">' + badgeHtml(b) + '</div></div>' +
            '<div class="row-arrow">›</div></div>';
        });
        out += '</div>';

        // 航空影像精选
        if (featuredVideo) {
          out += '<div class="section-head"><div class="bar"></div><div class="title">航空影像精选</div><div class="more" data-act="goVideos">全部 ›</div></div>';
          out += '<div class="video-hero" data-act="goVideo" data-id="' + featuredVideo.id + '">' +
            (featuredVideo.poster_url ? '<img class="video-poster" src="' + esc(featuredVideo.poster_url) + '" alt="" loading="lazy">' : videoSceneHtml()) +
            '<div class="video-scrim"></div><div class="video-play">▶</div>' +
            '<div class="video-info"><div class="video-title">《' + esc(featuredVideo.title) + '》' + esc(featuredVideo.episode_label || '') + '</div>' +
            '<div class="video-sub">' + esc(featuredVideo.summary) + ' · ' + esc(featuredVideo.duration) + '</div></div>' +
            '<span class="badge badge-free video-badge">免费</span></div>';
        }
        out += '<div class="home-footer">上海《大飞机》杂志社有限公司</div></div>';
        return out;
      },
      actions: {
        goSearch: function () { push('#/search'); },
        goAiChat: function () { push('#/ai-chat'); },
        goMagazine: function (ds) { push('#/magazine/' + ds.id); },
        goBook: function (ds) { push('#/book/' + ds.id); },
        goVideo: function (ds) { push('#/video/' + ds.id); },
        goPress: function () { switchTab('#/press'); },
        goBooks: function () { switchTab('#/books'); },
        goVideos: function () { switchTab('#/videos'); }
      }
    };
    return page;
  }

  // ==================================================================
  // 数字报刊（期刊列表 + 年份筛选）
  // ==================================================================
  function createPress() {
    var magazines = sortMagazines(MAGAZINES);
    var years = [];
    magazines.forEach(function (m) { if (m.year && years.indexOf(m.year) < 0) years.push(m.year); });
    var page = {
      scope: 'press', tab: true, title: '数字报刊', state: { activeYear: 'all' }, actions: {},
      html: function () {
        var st = page.state;
        var out = '<div class="page">';
        out += '<div class="press-intro"><div class="press-title">《大飞机》数字期刊</div><div class="press-sub">按月更新 · 部分期次开放试读</div></div>';
        if (years.length > 1) {
          out += '<div class="year-scroll"><div class="year-row">' +
            '<div class="year-chip ' + (st.activeYear === 'all' ? 'active' : '') + '" data-act="switchYear" data-year="all">全部</div>';
          years.forEach(function (y) {
            out += '<div class="year-chip ' + (String(st.activeYear) === String(y) ? 'active' : '') + '" data-act="switchYear" data-year="' + y + '">' + y + '年</div>';
          });
          out += '</div></div>';
        }
        out += '<div class="mag-grid">';
        magazines.forEach(function (m) {
          if (!(st.activeYear === 'all' || String(m.year) === String(st.activeYear))) return;
          out += '<div class="mag-cell" data-act="goMagazine" data-id="' + m.id + '">' +
            coverBlock(m, 'mag-cover') +
            '<div class="mag-name">' + esc(m.summary) + '</div>' +
            '<div class="mag-meta">' + badgeHtml(m) + (m.priceText ? '<span class="mag-price">' + m.priceText + '</span>' : '') + '</div>' +
            '</div>';
        });
        out += '</div><div class="press-footer">更多过刊陆续上架中</div></div>';
        return out;
      },
      actions: {
        switchYear: function (ds) { setState({ activeYear: ds.year }); },
        goMagazine: function (ds) { push('#/magazine/' + ds.id); }
      }
    };
    return page;
  }

  // ==================================================================
  // 科普图书
  // ==================================================================
  function createBooks() {
    var books = sortByCreatedDesc(BOOKS);
    var page = {
      scope: 'books', tab: true, title: '科普图书', state: {}, actions: {},
      html: function () {
        var out = '<div class="page">';
        out += '<div class="books-intro"><div class="books-title">航空科普图书</div><div class="books-sub">杂志社出品 · 正版授权数字阅读</div></div>';
        out += '<div class="book-list">';
        books.forEach(function (b) {
          out += '<div class="book-item card" data-act="goBook" data-id="' + b.id + '">' +
            '<div class="book-cover ' + b.coverClass + (b.cover_url ? ' has-img' : '') + '">' +
            (b.cover_url ? '<img class="cover-img" src="' + esc(b.cover_url) + '" alt="" loading="lazy">'
              : '<div class="cover-title">' + esc(b.title) + '</div><div class="cover-sub">' + esc(b.author) + '</div>') +
            '</div>' +
            '<div class="book-info"><div class="book-title">' + esc(b.title) + '</div>' +
            (b.subtitle ? '<div class="book-sub">' + esc(b.subtitle) + '</div>' : '') +
            (b.author ? '<div class="book-author">' + esc(b.author) + '</div>' : '') +
            '<div class="book-meta">' + badgeHtml(b) + (b.priceText ? '<span class="book-price">' + b.priceText + '</span>' : '') + '</div>' +
            '</div></div>';
        });
        out += '</div><div class="books-footer">更多图书陆续上架中</div></div>';
        return out;
      },
      actions: {
        goBook: function (ds) { push('#/book/' + ds.id); }
      }
    };
    return page;
  }

  // ==================================================================
  // 航空影像
  // ==================================================================
  function createVideos() {
    var videos = sortByCreatedDesc(VIDEOS);
    var categories = [];
    videos.forEach(function (v) { if (v.category && categories.indexOf(v.category) < 0) categories.push(v.category); });
    var page = {
      scope: 'videos', tab: true, title: '航空影像', state: { activeCategory: 'all' }, actions: {},
      html: function () {
        var st = page.state;
        var out = '<div class="page">';
        out += '<div class="videos-intro"><div class="videos-title">航空影像</div><div class="videos-sub">纪录片 · 科普短片 · 工业旅游</div></div>';
        if (categories.length > 1) {
          out += '<div class="cat-scroll"><div class="cat-row">' +
            '<div class="cat-chip ' + (st.activeCategory === 'all' ? 'active' : '') + '" data-act="switchCategory" data-category="all">全部</div>';
          categories.forEach(function (c) {
            out += '<div class="cat-chip ' + (st.activeCategory === c ? 'active' : '') + '" data-act="switchCategory" data-category="' + esc(c) + '">' + esc(c) + '</div>';
          });
          out += '</div></div>';
        }
        out += '<div class="video-list">';
        videos.forEach(function (v) {
          if (!(st.activeCategory === 'all' || v.category === st.activeCategory)) return;
          out += '<div class="video-item card" data-act="goVideo" data-id="' + v.id + '">' +
            '<div class="video-thumb">' +
            (v.poster_url ? '<img class="video-poster" src="' + esc(v.poster_url) + '" alt="" loading="lazy">' : videoSceneHtml()) +
            '<div class="video-play">▶</div><div class="video-duration">' + esc(v.duration) + '</div></div>' +
            '<div class="video-info"><div class="video-title">' + esc(v.title) + (v.episode_label ? '<span> · ' + esc(v.episode_label) + '</span>' : '') + '</div>' +
            '<div class="video-summary">' + esc(v.summary) + '</div>' +
            '<div class="video-meta">' + badgeHtml(v) + '<span class="video-category">' + esc(v.category) + '</span></div></div>' +
            '</div>';
        });
        out += '</div><div class="videos-footer">影像内容持续更新中</div></div>';
        return out;
      },
      actions: {
        switchCategory: function (ds) { setState({ activeCategory: ds.category }); },
        goVideo: function (ds) { push('#/video/' + ds.id); }
      }
    };
    return page;
  }

  // ==================================================================
  // 我的
  // ==================================================================
  function readQaHistory() {
    var list = lsGet('qa_history', []);
    if (!Array.isArray(list)) list = [];
    return list.slice().sort(function (a, b) { return String(b.created_at || '').localeCompare(String(a.created_at || '')); }).slice(0, 20);
  }
  function saveQaHistory(question, answer) {
    var list = lsGet('qa_history', []);
    if (!Array.isArray(list)) list = [];
    list.unshift({ id: Date.now(), question: question, answer: answer, created_at: new Date().toISOString() });
    lsSet('qa_history', list.slice(0, 50));
  }

  function createProfile() {
    var session = getSession();
    var loggedIn = !!(session && session.user);
    var page = {
      scope: 'profile', tab: true, title: '我的',
      state: {
        loggedIn: loggedIn,
        loggingIn: false,
        userName: loggedIn ? (session.user.name || session.user.nickname || '微信用户') : '',
        history: loggedIn ? readQaHistory() : [],
        historyLoading: false,
        isMember: unlock.isMember()
      },
      mounted: function () {
        var m = unlock.isMember();
        if (m !== page.state.isMember) { page.state.isMember = m; renderPage(); }
      },
      html: function () {
        var st = page.state;
        var out = '<div class="page">';
        // 用户信息
        out += '<div class="user-card"><div class="user-avatar"><span class="user-avatar-txt">✈</span></div>';
        if (st.loggedIn) {
          out += '<div class="user-info"><div class="user-name">' + esc(st.userName) + '</div><div class="user-sub">已登录 · 欢迎使用云上大飞机</div></div>';
        } else {
          out += '<div class="user-info"><div class="user-name">未登录</div><div class="user-sub">登录后可使用 AI 问答、查看提问记录</div></div>' +
            '<div class="login-btn" data-act="onLogin">' + (st.loggingIn ? '登录中…' : '微信登录') + '</div>';
        }
        out += '</div>';
        // 会员中心
        out += '<div class="member-card ' + (st.isMember ? 'is-member' : '') + '">' +
          '<div class="member-info"><div class="member-title">' + (st.isMember ? '尊享会员' : '开通会员') + '</div>' +
          '<div class="member-sub">' + (st.isMember ? '全场期刊 · 图书 · 影像畅读中' : '畅读全场期刊、图书与航空影像') + '</div></div>' +
          (st.isMember ? '<div class="member-badge">已开通</div>' : '<div class="member-btn" data-act="openMemberPaywall">¥18/月 开通</div>') +
          '</div>';
        // 功能入口
        out += '<div class="menu-card card">' +
          '<div class="menu-row" data-act="goAiChat"><div class="menu-icon">✦</div><div class="menu-label">AI 航空知识问答</div><div class="menu-arrow">›</div></div>' +
          '<div class="menu-row" data-act="onAbout"><div class="menu-icon">ℹ</div><div class="menu-label">关于云上大飞机</div><div class="menu-arrow">›</div></div>' +
          '</div>';
        // 提问记录
        if (st.loggedIn) {
          out += '<div class="section-head"><div class="bar"></div><div class="title">我的提问记录</div></div>';
          if (st.historyLoading) out += '<div class="state-box">正在加载记录…</div>';
          else if (!st.history.length) out += '<div class="state-box">还没有提问记录，去问问 AI 吧</div>';
          else {
            out += '<div class="history-list">';
            st.history.forEach(function (h) {
              out += '<div class="history-item card"><div class="history-q">问：' + esc(h.question) + '</div>' +
                '<div class="history-a">' + esc(h.answer) + '</div>' +
                '<div class="history-time">' + esc(fmtTime(h.created_at)) + '</div></div>';
            });
            out += '</div>';
          }
        }
        out += '<div class="profile-footer">上海《大飞机》杂志社有限公司</div></div>';
        return out;
      },
      actions: {
        onLogin: function () {
          if (page.state.loggingIn) return;
          setState({ loggingIn: true });
          setTimeout(function () {
            setSession({ user: { name: '微信用户' } });
            if (app.page !== page) return;
            setState({ loggingIn: false, loggedIn: true, userName: '微信用户', history: readQaHistory() });
          }, 600);
        },
        goAiChat: function () { push('#/ai-chat'); },
        openMemberPaywall: function () {
          openPaywall({
            title: '开通云上大飞机会员',
            targetLabel: '全场内容',
            memberOnly: true,
            onUnlocked: function () {
              unlock.setMember();
              if (app.page !== page) return;
              setState({ isMember: true });
              showToast('会员已开通（演示）');
            }
          });
        },
        onAbout: function () {
          openModal({
            title: '关于云上大飞机',
            content: '上海《大飞机》杂志社有限公司官方小程序，提供大飞机科普、数字期刊、航空影像等内容服务。',
            confirmText: '知道了'
          });
        }
      }
    };
    return page;
  }

  // ==================================================================
  // AI 航空知识问答（本地知识库检索 + 模拟流式输出）
  // ==================================================================
  function scoreDoc(doc, keywords) {
    var text = (doc.title || '') + '\n' + (doc.content || '');
    var score = 0;
    keywords.forEach(function (kw) {
      if (!kw) return;
      if (text.indexOf(kw) >= 0) score += (doc.title || '').indexOf(kw) >= 0 ? 3 : 1;
    });
    return score;
  }
  function extractKeywords(question) {
    var cleaned = String(question).replace(/[，。！？、；：""''（）()\s\.,!\?;:]/g, '');
    var kws = [];
    for (var len = 4; len >= 2; len--) {
      for (var i = 0; i + len <= cleaned.length; i++) kws.push(cleaned.slice(i, i + len));
    }
    var stop = ['什么', '怎么', '为什么', '多少', '哪些', '请问', '一下', '告诉我', '介绍'];
    return kws.filter(function (k) { return stop.indexOf(k) < 0; }).slice(0, 40);
  }
  function retrieveDocs(question) {
    var kws = extractKeywords(question);
    return KB.map(function (doc) { return { doc: doc, score: scoreDoc(doc, kws) }; })
      .filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 3)
      .map(function (x) { return x.doc; });
  }
  function buildAnswer(question, docs) {
    if (!docs.length) {
      return '该内容未收录于本刊资料。建议换一种问法，或前往「数字报刊」「科普图书」中检索相关内容。';
    }
    var parts = docs.map(function (d, i) { return d.content + '[' + (i + 1) + ']'; });
    return '根据《大飞机》杂志社授权出版内容，为你找到以下信息：\n\n' + parts.join('\n\n');
  }

  var QUICK_QUESTIONS = [
    'C919的航程是多少？',
    'C919使用的是什么发动机？',
    '国产大飞机三剑客是指哪三款？',
    '世界上第一种商用喷气客机是什么？'
  ];

  function createAiChat() {
    var session = getSession();
    var page = {
      scope: 'ai-chat', tab: false, title: 'AI 航空知识问答',
      streaming: null,
      state: {
        loggedIn: !!(session && session.user),
        checking: false,
        messages: [],
        input: '',
        sending: false
      },
      onLeave: function () {
        if (page.streaming) { clearInterval(page.streaming); page.streaming = null; }
      },
      html: function () {
        var st = page.state;
        var out = '<div class="page">';
        if (!st.loggedIn) {
          out += '<div class="gate"><div class="gate-icon">✦</div><div class="gate-title">AI 航空知识问答</div>' +
            '<div class="gate-sub">基于《大飞机》杂志社授权出版内容，回答标明出处</div>' +
            '<div class="gate-btn" data-act="onLogin">微信一键登录后开始提问</div></div>';
        } else {
          out += '<div class="chat-scroll" id="chatScroll">';
          if (!st.messages.length) {
            out += '<div class="welcome"><div class="welcome-avatar">✦</div><div class="welcome-title">你好，我是大飞机科普助手</div>' +
              '<div class="welcome-sub">可以问我 C919、ARJ21、世界商用飞机史等问题</div><div class="quick-list">';
            QUICK_QUESTIONS.forEach(function (q) {
              out += '<div class="quick-item" data-act="onQuickAsk" data-q="' + esc(q) + '">' + esc(q) + '</div>';
            });
            out += '</div></div>';
          }
          st.messages.forEach(function (m, i) {
            if (m.role === 'user') {
              out += '<div class="msg-row user" data-idx="' + i + '"><div class="bubble user-bubble">' + esc(m.content) + '</div></div>';
            } else {
              var isLast = i === st.messages.length - 1;
              var typing = st.sending && isLast;
              out += '<div class="msg-row ai" data-idx="' + i + '"><div class="ai-avatar">✦</div><div class="ai-body">' +
                '<div class="bubble ai-bubble"><span class="bubble-text">' + esc(m.content) + '</span>' + (typing ? '<span class="typing">▍</span>' : '') + '</div>';
              if (m.sources && m.sources.length) {
                out += '<div class="source-card"><div class="source-head">参考来源</div>';
                m.sources.forEach(function (src, si) {
                  out += '<div class="source-item"><span class="source-no">[' + (si + 1) + ']</span><div class="source-info">' +
                    '<div class="source-title">' + esc(src.title) + '</div>' +
                    (src.source_ref ? '<div class="source-ref">' + esc(src.source_ref) + '</div>' : '') +
                    '</div></div>';
                });
                out += '</div>';
              }
              if (!typing) out += '<div class="ai-disclaimer">AI生成内容，仅供参考</div>';
              out += '</div></div>';
            }
          });
          out += '<div class="chat-bottom-pad"></div></div>';
          out += '<div class="input-bar"><input class="chat-input" data-input="chat" data-enter="onSend" value="' + esc(st.input) + '" placeholder="向大飞机助手提问…" ' + (st.sending ? 'disabled' : '') + '>' +
            '<div class="send-btn ' + ((st.sending || !st.input) ? 'disabled' : '') + '" data-act="onSend">发送</div></div>';
        }
        out += '</div>';
        return out;
      },
      mounted: function () {
        scrollChatBottom();
        if (page.state.loggedIn) focusChatInput();
      },
      inputs: {
        chat: function (v) {
          page.state.input = v;
          var btn = screenEl.querySelector('.send-btn');
          if (btn) btn.classList.toggle('disabled', page.state.sending || !String(v || '').trim());
        }
      },
      actions: {
        onLogin: function () {
          setSession({ user: { name: '微信用户' } });
          page.state.loggedIn = true;
          renderPage();
          focusChatInput();
        },
        onQuickAsk: function (ds) {
          page.state.input = ds.q;
          send();
        },
        onSend: function () { send(); }
      }
    };

    function scrollChatBottom() {
      var sc = screenEl.querySelector('#chatScroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
    }
    function focusChatInput() {
      var el = screenEl.querySelector('.chat-input');
      if (el && !page.state.sending) {
        try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
      }
    }

    function send() {
      var st = page.state;
      var question = String(st.input || '').trim();
      if (!question || st.sending) return;
      if (!st.loggedIn) { showToast('请先登录'); return; }

      st.messages.push({ role: 'user', content: question });
      var aiIndex = st.messages.length;
      st.messages.push({ role: 'assistant', content: '', sources: [] });
      st.input = '';
      st.sending = true;
      renderPage();
      scrollChatBottom();
      focusChatInput();

      var docs = retrieveDocs(question);
      var answer = buildAnswer(question, docs);
      var shown = 0;
      if (page.streaming) clearInterval(page.streaming);
      page.streaming = setInterval(function () {
        shown += 2;
        var partial = answer.slice(0, shown);
        var row = screenEl.querySelector('.msg-row.ai[data-idx="' + aiIndex + '"]');
        var textEl = row ? row.querySelector('.bubble-text') : null;
        if (textEl) textEl.textContent = partial;
        var sc = screenEl.querySelector('#chatScroll');
        if (sc) sc.scrollTop = sc.scrollHeight;
        if (shown >= answer.length) {
          clearInterval(page.streaming);
          page.streaming = null;
          var sources = docs.map(function (d) { return { title: d.title, source_ref: d.source_ref || d.source_type || '' }; });
          st.messages[aiIndex] = { role: 'assistant', content: answer, sources: sources };
          st.sending = false;
          saveQaHistory(question, answer);
          if (app.page === page) { renderPage(); scrollChatBottom(); }
        }
      }, 24);
    }

    return page;
  }

  // ==================================================================
  // 期刊详情
  // ==================================================================
  function createMagazineDetail(params) {
    var id = Number(params.id);
    var m = findMag(id);
    var page = {
      scope: 'magazine-detail', tab: false, title: '期刊详情', state: {}, actions: {},
      html: function () {
        var out = '<div class="page">';
        if (!m) {
          return out + '<div class="state-box"><div>期刊信息加载失败</div><div class="retry-btn" data-act="retry">重新加载</div></div></div>';
        }
        var unlockedAll = unlock.canAccess(m, 'magazine');
        // 期刊头部
        out += '<div class="mag-hero">' +
          '<div class="mag-hero-cover ' + m.coverClass + (m.cover_url ? ' has-img' : '') + '">' +
          (m.cover_url ? '<img class="cover-img" src="' + esc(m.cover_url) + '" alt=""><div class="cover-mask"></div>' : '') +
          '<div class="cover-title">大飞机</div><div class="cover-sub">LARGE AIRCRAFT</div><div class="cover-issue">' + esc(m.issue_no) + '</div>' +
          (m.is_new ? '<div class="cover-flag">新刊</div>' : '') +
          '</div>' +
          '<div class="mag-hero-info">' +
          '<div class="mag-hero-issue">' + esc(m.issue_no) + '</div>' +
          '<div class="mag-hero-title">' + esc(m.title) + '</div>' +
          '<div class="mag-hero-summary">' + esc(m.summary) + '</div>' +
          '<div class="mag-hero-meta">' + badgeHtml(m) + (m.priceText ? '<span class="mag-hero-price">单买 ' + m.priceText + '</span>' : '') + '</div>' +
          '</div></div>';
        // 目录
        out += '<div class="section-head"><div class="bar"></div><div class="title">本期目录</div></div>';
        out += '<div class="chapter-card card">';
        D.MAG_CHAPTERS.forEach(function (c, i) {
          var state;
          if (unlockedAll || m.access === 'free') state = 'open';
          else if (m.access === 'trial' && i === 0) state = 'trial';
          else state = 'preview';
          var badge = (state === 'open' || state === 'trial')
            ? '<span class="badge badge-free">' + (state === 'trial' ? '试读' : '已解锁') + '</span>'
            : '<span class="badge badge-member">试读+解锁</span>';
          out += '<div class="chapter-row" data-act="onChapterTap" data-index="' + i + '">' +
            '<div class="chapter-no">' + esc(c.no) + '</div><div class="chapter-title">' + esc(c.title) + '</div>' + badge + '</div>';
        });
        out += '</div>';
        // 购买拦阻提示
        if (!unlockedAll && m.access !== 'free') {
          out += '<div class="paywall card"><div class="paywall-title">阅读完整内容</div>' +
            '<div class="paywall-sub">单期购买 ' + esc(m.priceText || '¥6.00') + '，或开通会员畅读全部期刊</div>' +
            '<div class="paywall-actions"><div class="paywall-btn primary" data-act="openPaywall">立即解锁</div></div>' +
            '<div class="paywall-note">演示环境 · 支付为模拟流程</div></div>';
        }
        if (unlockedAll && m.access !== 'free') {
          out += '<div class="unlocked-tip">✓ 本期已全部解锁，可完整阅读</div>';
        }
        out += '</div>';
        return out;
      },
      actions: {
        onChapterTap: function (ds) { push('#/reader/magazine/' + id + '/' + Number(ds.index)); },
        openPaywall: function () {
          if (!m) return;
          openPaywall({
            title: '解锁本期期刊',
            targetLabel: m.issue_no,
            priceText: m.priceText || '¥6.00',
            onUnlocked: function (mode) {
              if (mode === 'member') unlock.setMember(); else unlock.unlockItem('magazine', id);
              showToast(mode === 'member' ? '会员已开通' : '已解锁本期');
              if (app.page === page) renderPage();
            }
          });
        },
        retry: function () { replace('#/magazine/' + id); }
      }
    };
    return page;
  }

  // ==================================================================
  // 图书详情
  // ==================================================================
  function createBookDetail(params) {
    var id = Number(params.id);
    var book = findBook(id);
    var page = {
      scope: 'book-detail', tab: false, title: '图书详情', state: {}, actions: {},
      html: function () {
        var out = '<div class="page">';
        if (!book) {
          return out + '<div class="state-box"><div>图书信息加载失败</div><div class="retry-btn" data-act="retry">重新加载</div></div></div>';
        }
        var unlockedAll = unlock.canAccess(book, 'book');
        // 图书头部
        out += '<div class="book-hero">' +
          '<div class="book-hero-cover ' + book.coverClass + (book.cover_url ? ' has-img' : '') + '">' +
          (book.cover_url ? '<img class="cover-img" src="' + esc(book.cover_url) + '" alt="">'
            : '<div class="cover-title">' + esc(book.title) + '</div><div class="cover-sub">' + esc(book.author) + '</div>') +
          '</div>' +
          '<div class="book-hero-info">' +
          '<div class="book-hero-title">' + esc(book.title) + '</div>' +
          (book.subtitle ? '<div class="book-hero-sub">' + esc(book.subtitle) + '</div>' : '') +
          (book.author ? '<div class="book-hero-author">' + esc(book.author) + '</div>' : '') +
          '<div class="book-hero-meta">' + badgeHtml(book) + (book.priceText ? '<span class="book-hero-price">' + book.priceText + '</span>' : '') + '</div>' +
          '</div></div>';
        // 内容简介
        out += '<div class="section-head"><div class="bar"></div><div class="title">内容简介</div></div>' +
          '<div class="summary-card card"><div class="summary-text">' + esc(book.summary) + '</div></div>';
        // 底部操作条
        var btnLabel = (unlockedAll || book.access === 'free') ? '开始阅读' : (book.access === 'trial' ? '免费试读第一章' : '试读 / 解锁');
        out += '<div class="action-bar">' +
          ((book.priceText && !unlockedAll) ? '<div class="action-price">' + book.priceText + '</div>' : '') +
          '<div class="action-btn" data-act="onReadTap">' + btnLabel + '</div></div>';
        out += '</div>';
        return out;
      },
      actions: {
        onReadTap: function () { push('#/reader/book/' + id + '/0'); },
        retry: function () { replace('#/book/' + id); }
      }
    };
    return page;
  }

  // ==================================================================
  // 影像详情（模拟播放器）
  // ==================================================================
  function createVideoDetail(params) {
    var id = Number(params.id);
    var video = findVideo(id);
    var related = [];
    if (video) {
      related = sortByCreatedDesc(VIDEOS).filter(function (v) { return v.category === video.category && v.id !== video.id; }).slice(0, 4);
    }
    var TICK_MS = 200, FULL_TICKS = 100, TRIAL_TICKS = 30;
    var timer = null;

    var page = {
      scope: 'video-detail', tab: false, title: '影像详情',
      state: {
        playing: false,
        progress: 0,
        trialMode: false,
        trialEnded: false,
        unlockedAll: video ? unlock.canAccess(video, 'video') : false
      },
      onLeave: function () { stopTimer(); },
      html: function () {
        var st = page.state;
        var v = video;
        var out = '<div class="page">';
        if (!v) {
          return out + '<div class="state-box"><div>影像信息加载失败</div><div class="retry-btn" data-act="retry">重新加载</div></div></div>';
        }
        // 播放器区域
        out += '<div class="player" data-act="onPlayTap">' +
          (v.poster_url ? '<img class="video-poster ' + (st.playing ? 'dimmed' : '') + '" src="' + esc(v.poster_url) + '" alt="">' : videoSceneHtml()) +
          '<div class="video-scrim"></div>' +
          (st.playing ? '<div class="video-play playing">❚❚</div>' : '<div class="video-play">▶</div>') +
          '<div class="video-duration">' + ((st.trialMode && st.playing) ? '试看中' : esc(v.duration)) + '</div>';
        if (st.playing) {
          var pct = st.trialMode ? st.progress / 30 * 100 : st.progress;
          out += '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>';
        }
        if (st.trialEnded) {
          out += '<div class="trial-overlay"><div class="trial-overlay-title">试看结束</div>' +
            '<div class="trial-overlay-sub">完整正片 ' + esc(v.duration) + '，解锁后继续观看</div>' +
            '<div class="trial-overlay-btn" data-act="onWatchFull">解锁观看完整版</div></div>';
        }
        out += '</div>';
        // 试看提示条
        if (!st.unlockedAll && v.access !== 'free' && !st.trialEnded) {
          out += '<div class="trial-strip"><span class="trial-strip-txt">本片为' + esc(v.accessLabel) + '内容，可免费试看前 30%</span>' +
            '<span class="trial-strip-btn" data-act="openPaywall">直接解锁</span></div>';
        }
        // 视频信息
        out += '<div class="info-card"><div class="info-title">' + esc(v.title) + (v.episode_label ? '<span> · ' + esc(v.episode_label) + '</span>' : '') + '</div>' +
          '<div class="info-meta">' + badgeHtml(v) + '<span class="info-category">' + esc(v.category) + '</span></div>' +
          '<div class="info-summary">' + esc(v.summary) + '</div></div>';
        // 相关推荐
        if (related.length) {
          out += '<div class="section-head"><div class="bar"></div><div class="title">相关推荐</div></div><div class="related-list">';
          related.forEach(function (r) {
            out += '<div class="related-item card" data-act="goVideo" data-id="' + r.id + '">' +
              '<div class="related-thumb">' +
              (r.poster_url ? '<img class="video-poster" src="' + esc(r.poster_url) + '" alt="" loading="lazy">' : '') +
              '<div class="related-play">▶</div><div class="related-duration">' + esc(r.duration) + '</div></div>' +
              '<div class="related-info"><div class="related-title">' + esc(r.title) + '</div>' + badgeHtml(r) + '</div></div>';
          });
          out += '</div>';
        }
        out += '</div>';
        return out;
      },
      actions: {
        onPlayTap: function () { onPlayTap(); },
        onWatchFull: function () { openVideoPaywall(); },
        openPaywall: function () { openVideoPaywall(); },
        goVideo: function (ds) { stopTimer(); replace('#/video/' + ds.id); },
        retry: function () { replace('#/video/' + id); }
      }
    };

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
    }
    function isUnlocked() { return unlock.canAccess(video, 'video'); }

    function onPlayTap() {
      if (!video) return;
      var st = page.state;
      if (st.playing) {
        stopTimer();
        setState({ playing: false });
        return;
      }
      if (st.trialEnded && !isUnlocked()) {
        openVideoPaywall();
        return;
      }
      var trialMode = !isUnlocked() && video.access !== 'free';
      setState({ playing: true, trialMode: trialMode });
      stopTimer();
      timer = setInterval(function () {
        var p = st.progress + 1;
        var limit = st.trialMode ? TRIAL_TICKS : FULL_TICKS;
        if (p >= limit) {
          stopTimer();
          if (st.trialMode) {
            setState({ playing: false, progress: 0, trialEnded: true });
          } else {
            setState({ playing: false, progress: 0 });
            showToast('播放完毕（演示）');
          }
          return;
        }
        st.progress = p;
        var fill = screenEl.querySelector('.progress-fill');
        if (fill) fill.style.width = (st.trialMode ? (p / 30 * 100) : p) + '%';
      }, TICK_MS);
    }

    function openVideoPaywall() {
      if (!video) return;
      openPaywall({
        title: '解锁本片',
        targetLabel: '《' + video.title + '》' + (video.episode_label || ''),
        priceText: '¥3.00',
        onUnlocked: function (mode) {
          if (mode === 'member') unlock.setMember(); else unlock.unlockItem('video', id);
          showToast(mode === 'member' ? '会员已开通' : '已解锁本片');
          if (app.page !== page) return;
          setState({ unlockedAll: true, trialEnded: false, playing: false, progress: 0 });
          setTimeout(function () { if (app.page === page) onPlayTap(); }, 600);
        }
      });
    }

    return page;
  }

  // ==================================================================
  // 搜索
  // ==================================================================
  function createSearch() {
    var hotWords = ['C919', 'ARJ21', '三剑客', '彗星客机', '边疆天路', '工业旅游'];
    var history0 = lsGet('search_history', []);
    if (!Array.isArray(history0)) history0 = [];
    var page = {
      scope: 'search', tab: false, title: '搜索',
      state: { keyword: '', searched: false, magazines: [], books: [], videos: [], articles: [], history: history0 },
      mounted: function () {
        var el = screenEl.querySelector('.search-input');
        if (el) { try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} } }
      },
      inputs: { search: function (v) { page.state.keyword = v; } },
      html: function () {
        var st = page.state;
        var out = '<div class="page">';
        // 搜索栏
        out += '<div class="search-header"><div class="search-input-wrap"><span class="search-icon">⌕</span>' +
          '<input class="search-input" data-input="search" data-enter="onConfirm" value="' + esc(st.keyword) + '" placeholder="搜索期刊 / 图书 / 视频 / 文章"></div>' +
          '<div class="search-btn" data-act="onConfirm">搜索</div></div>';
        if (!st.searched) {
          if (st.history.length) {
            out += '<div class="section-head"><div class="bar"></div><div class="title">搜索历史</div><div class="more" data-act="onClearHistory">清空</div></div><div class="word-cloud">';
            st.history.forEach(function (w) { out += '<div class="word-chip" data-act="onHotTap" data-word="' + esc(w) + '">' + esc(w) + '</div>'; });
            out += '</div>';
          }
          out += '<div class="section-head"><div class="bar"></div><div class="title">热门搜索</div></div><div class="word-cloud">';
          hotWords.forEach(function (w) { out += '<div class="word-chip hot" data-act="onHotTap" data-word="' + esc(w) + '">' + esc(w) + '</div>'; });
          out += '</div>';
        } else {
          if (st.articles.length) {
            out += '<div class="section-head"><div class="bar"></div><div class="title">文章</div></div><div class="result-list">';
            st.articles.forEach(function (a) {
              out += '<div class="result-item card"><div class="result-title">' + esc(a.title) + '</div><div class="result-snippet">' + esc(a.snippet) + '</div>' +
                (a.source_ref ? '<div class="result-ref">来源：' + esc(a.source_ref) + '</div>' : '') + '</div>';
            });
            out += '</div>';
          }
          if (st.magazines.length) {
            out += '<div class="section-head"><div class="bar"></div><div class="title">期刊</div></div><div class="result-list">';
            st.magazines.forEach(function (m) {
              out += '<div class="result-item card" data-act="goMagazine" data-id="' + m.id + '"><div class="result-title">' + esc(m.issue_no) + ' · ' + esc(m.title) + '</div>' +
                '<div class="result-snippet">' + esc(m.summary) + '</div>' + badgeHtml(m) + '</div>';
            });
            out += '</div>';
          }
          if (st.books.length) {
            out += '<div class="section-head"><div class="bar"></div><div class="title">图书</div></div><div class="result-list">';
            st.books.forEach(function (b) {
              out += '<div class="result-item card" data-act="goBook" data-id="' + b.id + '"><div class="result-title">' + esc(b.title) + '</div>' +
                '<div class="result-snippet">' + esc(b.summary) + '</div>' + badgeHtml(b) + '</div>';
            });
            out += '</div>';
          }
          if (st.videos.length) {
            out += '<div class="section-head"><div class="bar"></div><div class="title">影像</div></div><div class="result-list">';
            st.videos.forEach(function (v) {
              out += '<div class="result-item card" data-act="goVideo" data-id="' + v.id + '"><div class="result-title">' + esc(v.title) + (v.episode_label ? '<span> · ' + esc(v.episode_label) + '</span>' : '') + '</div>' +
                '<div class="result-snippet">' + esc(v.summary) + '</div>' + badgeHtml(v) + '</div>';
            });
            out += '</div>';
          }
          if (!st.magazines.length && !st.books.length && !st.videos.length && !st.articles.length) {
            out += '<div class="state-box"><div>没有找到「' + esc(st.keyword) + '」相关内容</div><div class="retry-btn" data-act="goAskAi">试试问 AI 助手</div></div>';
          }
        }
        out += '</div>';
        return out;
      },
      actions: {
        onConfirm: function () { doSearch(); },
        onClearHistory: function () { lsDel('search_history'); setState({ history: [] }); },
        onHotTap: function (ds) { page.state.keyword = ds.word; doSearch(); },
        goMagazine: function (ds) { push('#/magazine/' + ds.id); },
        goBook: function (ds) { push('#/book/' + ds.id); },
        goVideo: function (ds) { push('#/video/' + ds.id); },
        goAskAi: function () { push('#/ai-chat'); }
      }
    };

    function saveHistory(word) {
      var history = page.state.history.filter(function (h) { return h !== word; });
      history.unshift(word);
      history = history.slice(0, 10);
      lsSet('search_history', history);
      page.state.history = history;
    }
    function doSearch() {
      var kw = String(page.state.keyword || '').trim();
      if (!kw) return;
      saveHistory(kw);
      var lower = kw.toLowerCase();
      function has(s) { return String(s || '').toLowerCase().indexOf(lower) >= 0; }
      var magazines = MAGAZINES.filter(function (m) { return has(m.title) || has(m.summary) || has(m.issue_no); });
      var books = BOOKS.filter(function (b) { return has(b.title) || has(b.subtitle) || has(b.summary) || has(b.author); });
      var videos = VIDEOS.filter(function (v) { return has(v.title) || has(v.summary) || has(v.category); });
      var articles = KB.filter(function (d) { return has(d.title) || has(d.content); }).map(function (d) {
        return { id: d.id, title: d.title, source_ref: d.source_ref || d.source_type || '', snippet: String(d.content || '').slice(0, 80) + '…' };
      });
      setState({ searched: true, magazines: magazines, books: books, videos: videos, articles: articles });
    }

    return page;
  }

  // ==================================================================
  // 阅读器（期刊章节 / 图书章节）
  // ==================================================================
  function createReader(params) {
    var type = params.type === 'book' ? 'book' : 'magazine';
    var id = Number(params.id);
    var item = type === 'book' ? findBook(id) : findMag(id);
    var chapters = type === 'book' ? (D.BOOK_CHAPTERS[id] || D.BOOK_CHAPTERS['1']) : D.MAG_CHAPTERS;
    if (!chapters || !chapters.length) chapters = [{ no: '', title: '正文' }];
    var chIndex = Number(params.ch) || 0;
    if (chIndex < 0) chIndex = 0;
    if (chIndex >= chapters.length) chIndex = chapters.length - 1;
    var routeHash = '#/reader/' + type + '/' + id + '/' + chIndex;

    function currentChapter() { return chapters[chIndex]; }
    function getFullParas() {
      var ch = currentChapter();
      if (type === 'book') return D.BOOK_CONTENT[id + ':' + chIndex] || D.BOOK_CONTENT['1:0'];
      return D.MAG_CONTENT[ch.no] || D.MAG_CONTENT['01'];
    }

    var page = {
      scope: 'reader', tab: false,
      title: function () { return currentChapter() ? currentChapter().title : '阅读'; },
      state: {},
      html: function () {
        var out = '<div class="page">';
        if (!item) {
          return out + '<div class="state-box"><div>内容加载失败</div><div class="retry-btn" data-act="retry">重新加载</div></div></div>';
        }
        var ch = currentChapter();
        var fullParas = getFullParas();
        // 本章可完整阅读：免费内容 / 已解锁 / 试读内容的第一章
        var accessible = unlock.canAccess(item, type) || (item.access === 'trial' && chIndex === 0);
        var previewOnly = !accessible;
        out += '<div class="reader-head">' +
          '<div class="reader-parent">' + esc(type === 'book' ? item.title : item.issue_no) + '</div>' +
          '<div class="reader-title">' + esc(ch.no) + ' ' + esc(ch.title) + '</div>' +
          '<div class="reader-meta">' + badgeHtml(item) + ((!previewOnly && item.access === 'trial') ? '<span class="reader-free-tag">本章试读</span>' : '') + '</div>' +
          '</div>';
        if (!previewOnly) {
          out += '<div class="reader-body">';
          fullParas.forEach(function (p) { out += '<div class="para">' + esc(p) + '</div>'; });
          out += '</div>';
        } else {
          out += '<div class="reader-body">';
          fullParas.slice(0, 2).forEach(function (p) { out += '<div class="para">' + esc(p) + '</div>'; });
          out += '</div>' +
            '<div class="trial-mask"></div>' +
            '<div class="trial-panel card"><div class="trial-title">试读到此为止</div>' +
            '<div class="trial-sub">解锁后可阅读本章及全部内容</div>' +
            '<div class="trial-actions"><div class="trial-btn primary" data-act="openPaywall">解锁全文</div></div>' +
            '<div class="trial-note">' + ((item.priceText ? '单买 ' + item.priceText + ' · ' : '') + '会员免费畅读') + '</div></div>';
        }
        out += '<div class="chapter-nav">' +
          '<div class="nav-btn ' + (chIndex > 0 ? '' : 'disabled') + '" data-act="goChapter" data-delta="-1">‹ 上一章</div>' +
          '<div class="nav-btn ' + (chIndex < chapters.length - 1 ? '' : 'disabled') + '" data-act="goChapter" data-delta="1">下一章 ›</div>' +
          '</div></div>';
        return out;
      },
      actions: {
        goChapter: function (ds) {
          var next = chIndex + Number(ds.delta);
          if (next < 0 || next >= chapters.length) return;
          chIndex = next;
          screenEl.scrollTop = 0;
          setState({});
        },
        openPaywall: function () {
          if (!item) return;
          openPaywall({
            title: '解锁完整内容',
            targetLabel: type === 'book' ? '《' + item.title + '》' : item.issue_no,
            priceText: item.priceText || '¥6.00',
            onUnlocked: function (mode) {
              if (mode === 'member') unlock.setMember(); else unlock.unlockItem(type, id);
              showToast(mode === 'member' ? '会员已开通' : '已解锁');
              if (app.page === page) renderPage();
            }
          });
        },
        retry: function () { replace(routeHash); }
      }
    };
    return page;
  }

  // ------------------------------------------------------------------
  // 启动
  // ------------------------------------------------------------------
  if (!location.hash) {
    try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; }
  }
  app.stack = [currentHash()];
  mountPage(currentHash());
})();
