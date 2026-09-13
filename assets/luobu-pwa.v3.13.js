(() => {
    'use strict';
    const VERSION = '3.13-luobu';
    const byId = id => document.getElementById(id);
    const dialog = byId('info-dialog');
    const shareURL = new URL('./luobu.html', location.href).href;
    let registration = null, installPrompt = null, toastTimer = null;
    let lastUpdateCheck = 0;
    const displayMode = matchMedia('(display-mode: standalone)');
    const standalone = () => displayMode.matches || navigator.standalone === true;

    function showInfo(title, message, url = '') {
        byId('dialog-title').textContent = title;
        byId('dialog-message').textContent = message;
        byId('share-url').hidden = !url;
        byId('share-url').value = url;
        if (!dialog.open) dialog.showModal();
        if (url) { byId('share-url').focus(); byId('share-url').select(); }
    }
    function toast(message) {
        clearTimeout(toastTimer);
        byId('feedback').textContent = message;
        byId('feedback').hidden = false;
        toastTimer = setTimeout(() => { byId('feedback').hidden = true; }, 3500);
    }
    function syncStatus() {
        const saved = Boolean(navigator.serviceWorker?.controller);
        byId('connection-status').textContent = `V3.13 · ${navigator.onLine
            ? (saved ? '可离线浏览' : '在线浏览') : (saved ? '离线 · 星光已保存' : '当前离线')}`;
        byId('install').hidden = standalone();
    }
    byId('share').addEventListener('click', async () => {
        const data = { title: '洛布辛苦啦 💗', text: '送给你的一颗心，点开看看。', url: shareURL };
        try {
            if (navigator.share) { await navigator.share(data); return; }
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareURL);
                toast('爱心链接已复制'); return;
            }
        } catch (error) {
            if (error.name === 'AbortError') return;
        }
        showInfo('分享这颗爱心', '复制下面的链接，把星光送给洛布。', shareURL);
    });
    addEventListener('beforeinstallprompt', event => {
        event.preventDefault(); installPrompt = event; syncStatus();
    });
    addEventListener('appinstalled', () => { installPrompt = null; syncStatus(); toast('爱心已添加到主屏幕'); });
    displayMode.addEventListener('change', syncStatus);
    byId('install').addEventListener('click', async () => {
        if (installPrompt) {
            const prompt = installPrompt; installPrompt = null;
            try { await prompt.prompt(); await prompt.userChoice; return; }
            catch { /* Fall through to instructions if native installation is unavailable. */ }
        }
        const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        showInfo('让星光留在身边', isAppleMobile
            ? '用 Safari 打开此页面，轻点“分享”，选择“添加到主屏幕”。\n首次联网加载并保存资源后，即可离线打开。'
            : '在浏览器菜单中选择“安装应用”或“添加到主屏幕”。若没有该选项，也可以收藏本页。\n首次联网加载并保存资源后，即可离线打开。');
    });
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    if (!matchMedia('(pointer: coarse)').matches) {
        byId('install-hint').textContent = '轻点爱心 · 拖动旋转 · 滚轮缩放';
    }
    byId('update-ready').addEventListener('click', () => location.reload());
    function queryWorkerVersion() {
        const worker = navigator.serviceWorker?.controller;
        if (!worker || !window.MessageChannel) return;
        const channel = new MessageChannel();
        const timeout = setTimeout(() => channel.port1.close(), 3000);
        channel.port1.onmessage = event => {
            clearTimeout(timeout); channel.port1.close();
            if (typeof event.data?.version === 'string' && event.data.version !== VERSION) {
                byId('update-ready').hidden = false;
            }
        };
        worker.postMessage({ type: 'HEART_VERSION' }, [channel.port2]);
    }
    async function checkUpdate(force = false) {
        if (!registration || !navigator.onLine || document.hidden) return;
        if (!force && Date.now() - lastUpdateCheck < 60 * 60 * 1000) return;
        lastUpdateCheck = Date.now();
        try { await registration.update(); } catch { /* A transient network failure is not fatal. */ }
    }
    async function registerWorker() {
        if (!('serviceWorker' in navigator) || !window.isSecureContext) { syncStatus(); return; }
        navigator.serviceWorker.addEventListener('controllerchange', () => { syncStatus(); queryWorkerVersion(); });
        try {
            registration = await navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' });
            lastUpdateCheck = Date.now();
            syncStatus(); queryWorkerVersion();
        } catch (error) {
            byId('connection-status').textContent = 'V3.13 · 离线保存暂不可用';
            console.warn('离线资源暂未保存，页面仍可联网使用。', error);
        }
    }
    addEventListener('online', () => { syncStatus(); checkUpdate(true); });
    addEventListener('offline', syncStatus);
    addEventListener('pageshow', () => { syncStatus(); checkUpdate(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncStatus(); checkUpdate(); } });
    syncStatus();
    if (document.readyState === 'complete') registerWorker();
    else addEventListener('load', registerWorker, { once: true });
})();
