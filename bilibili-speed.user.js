// ==UserScript==
// @name         哔哩哔哩 · 倍速增强
// @namespace    kpchen/bilibili-speed
// @version      1.0.0
// @author       kpchen
// @license      MIT
// @description  在 B 站播放器的倍速菜单里选择 12 个预设档位，或输入 0.25～4 倍速，最多保留两位小数。支持快捷键微调、恢复原速和切集记忆。
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/bangumi/play/*
// @match        https://www.bilibili.com/list/*
// @match        https://www.bilibili.com/medialist/play/*
// @match        https://www.bilibili.com/cheese/play/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

/*
MIT License

Copyright (c) 2026 kpchen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(() => {
    'use strict';

    const MIN = 0.25, MAX = 4, STEP = 0.1;
    const PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 4];
    const KEY = 'bili-speed-v1';
    const AREA = '.bpx-player-video-area';
    const TRIGGER = '.bpx-player-ctrl-playbackrate';
    const PANEL = 'bili-speed-panel';
    if (document.getElementById(PANEL)) return;

    const clamp = n => Math.max(MIN, Math.min(MAX, Math.round(n * 100) / 100));
    const valid = n => Number.isFinite(n) && n >= MIN && n <= MAX;
    let stored;
    try { stored = localStorage.getItem(KEY); } catch { /* 禁用存储时只在本页记忆 */ }
    let remember = stored !== 'off';
    let preferred = valid(Number(stored)) ? clamp(Number(stored)) : null;
    let media, area, trigger, mediaEvents, controlEvents, hideTimer, tipTimer, originalDefault;

    // 只收起原生弹层，保留播放器的按钮、当前倍速显示和全屏布局。
    const css = document.createElement('style');
    css.textContent = `
        ${TRIGGER}:has(> #${PANEL}) > :is(.bpx-player-ctrl-playbackrate-menu,.bpx-player-ctrl-playbackrate-unlogin) {
            display: none !important;
        }
        ${TRIGGER}:has(> #${PANEL}) .bpx-player-ctrl-playbackrate-result::after {
            content: '+'; color: #42dcff; font: 700 11px/1 sans-serif; vertical-align: 4px; margin-left: 1px;
        }
    `;
    document.head.append(css);

    const panel = document.createElement('div');
    panel.id = PANEL;
    panel.hidden = true;
    const ui = panel.attachShadow({ mode: 'open' });
    ui.innerHTML = `
    <style>
        :host {
            all: initial; position: absolute; z-index: 10; bottom: calc(100% - 1px); left: 50%;
            transform: translateX(-50%); padding-bottom: 18px !important; cursor: default;
            color: #fafcff; font: 500 13px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;
            font-variant-numeric: tabular-nums; --sky: #48d8ff; color-scheme: dark;
        }
        :host([hidden]) { display: none !important }
        * { box-sizing: border-box }
        section {
            width: 264px; max-width: var(--width, 264px); max-height: var(--height, 340px); overflow: auto;
            padding: 13px; border: 1px solid #ffffff24; border-radius: 12px;
            background: rgba(20,24,31,.97); box-shadow: 0 8px 32px #0005; user-select: none;
        }
        header,footer,button,.stepper,label { display: flex; align-items: center }
        header,footer { justify-content: space-between; gap: 6px }
        header { font-weight: 600; font-size: 14px }
        button,input { color: inherit; font: inherit; padding: 0; margin: 0; border: 0; background: none }
        button { cursor: pointer; justify-content: center; border-radius: 6px }
        button:hover { background: #ffffff20 }
        button:focus-visible, input:focus-visible { outline: 2px solid var(--sky); outline-offset: -2px }
        button:disabled { color: #ffffff50; cursor: default }
        .stepper { background: #070b1166; border: 1px solid #ffffff24; border-radius: 8px }
        .stepper button { width: 30px; height: 30px; font: 17px/1 "Helvetica Neue",sans-serif }
        label { justify-content: center; width: 62px; color: var(--sky); cursor: text }
        input { width: 45px; height: 28px; text-align: center; border-radius: 5px; user-select: text }
        @supports (field-sizing:content) {
            input { field-sizing: content; width: auto; min-width: 16px; max-width: 48px; padding-inline: 3px }
        }
        input[aria-invalid=true] { color: #ff9baf }
        .grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 5px; margin: 12px 0 }
        .grid button { height: 31px; background: #ffffff10; font-size: 13px }
        .grid button:hover { background: #ffffff23 }
        .grid button[aria-pressed=true] { background: var(--sky); color: #082631; font-weight: 700 }
        footer { font-size: 12px; color: #b9c1ce }
        #memory { gap: 7px; color: #f0f3f8; padding: 3px 1px }
        i { display: block; width: 25px; padding: 2px; border-radius: 9px; background: #667181 }
        i::after { content: ""; display: block; width: 10px; height: 10px; border-radius: 50%; background: white }
        [aria-checked=true] i { background: #00a8d7 }
        [aria-checked=true] i::after { margin-left: auto }
        kbd { font: 12px monospace; color: #fff; letter-spacing: 2px }
        #error { display: block; text-align: center; color: #ffb3c1; font-size: 12px; margin-top: 7px }
        #error:empty { display: none }
    </style>
    <section role="group" aria-label="倍速设置">
        <header>播放速度
            <div class="stepper">
                <button id="minus" aria-label="减速 0.1 倍" title="减速 0.1 倍">−</button>
                <label><input type="text" inputmode="decimal" maxlength="6" aria-label="自定义倍速" title="输入 0.25 至 4，回车确认">×</label>
                <button id="plus" aria-label="加速 0.1 倍" title="加速 0.1 倍">+</button>
            </div>
        </header>
        <span role="alert" id="error"></span>
        <div class="grid">${PRESETS.map(n => `<button data-rate="${n}">${n}×</button>`).join('')}</div>
        <footer>
            <button id="memory" role="switch">记住倍速<i></i></button>
            <span><kbd>[ ]</kbd> 微调　<kbd>\\</kbd> 原速</span>
        </footer>
    </section>`;
    const select = selector => ui.querySelector(selector);
    const input = select('input'), memory = select('#memory'), error = select('#error');
    const presets = ui.querySelectorAll('[data-rate]');
    const tip = document.createElement('div');
    tip.setAttribute('role', 'status');
    tip.style.cssText = 'position:absolute;top:16%;left:50%;transform:translateX(-50%);z-index:80;pointer-events:none;background:#111822e8;color:white;padding:7px 16px;border-radius:8px;font:bold 16px/1.5 sans-serif;opacity:0;transition:opacity .12s';

    function flash(message) {
        if (!area) return;
        if (tip.parentNode !== area) area.append(tip);
        tip.textContent = message;
        tip.style.opacity = '1';
        clearTimeout(tipTimer);
        tipTimer = setTimeout(() => { tip.style.opacity = '0'; }, 800);
    }

    function save(rate) {
        preferred = remember ? rate : null;
        try { localStorage.setItem(KEY, remember ? String(rate) : 'off'); }
        catch { flash('无法保存设置，仅本页生效'); }
    }

    const current = () => clamp(media?.playbackRate || 1);
    function render() {
        const rate = current();
        if (ui.activeElement !== input) input.value = String(rate);
        memory.setAttribute('aria-checked', String(remember));
        select('#minus').disabled = rate <= MIN;
        select('#plus').disabled = rate >= MAX;
        for (const btn of presets) btn.setAttribute('aria-pressed', String(Number(btn.dataset.rate) === rate));
    }

    // 只有主动选择才写入偏好，站内长按快进和换源产生的 ratechange 仅刷新显示。
    function apply(rate, manual = false) {
        if (!media?.isConnected || !valid(rate)) return;
        try {
            if (media.playbackRate !== rate) media.playbackRate = rate;
            if (remember && media.defaultPlaybackRate !== rate) {
                originalDefault ??= media.defaultPlaybackRate;
                media.defaultPlaybackRate = rate;
            }
        } catch {
            flash('播放器暂不支持该倍速');
            return;
        }
        if (manual && remember) save(rate);
        render();
    }

    function message(text = '') {
        error.textContent = text;
        input.setAttribute('aria-invalid', String(!!text));
    }

    function commit() {
        const value = input.value.normalize('NFKC').trim().replace(',', '.');
        const n = Number(value);
        if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) || !valid(n)) {
            message('请输入 0.25 至 4，最多两位小数');
            return false;
        }
        message();
        apply(clamp(n), true);
        return true;
    }

    function closePanel() {
        clearTimeout(hideTimer);
        if (panel.hidden) return;
        panel.hidden = true;
        trigger?.setAttribute('aria-expanded', 'false');
        message();
    }

    function openPanel() {
        clearTimeout(hideTimer);
        if (!media || !trigger || !area) return;
        const box = area.getBoundingClientRect(), button = trigger.getBoundingClientRect();
        // 在小窗中让菜单留在视频画面内，底部透明区连接按钮与菜单。
        const width = Math.min(264, box.width - 16);
        const middle = Math.max(box.left + width / 2 + 8,
            Math.min(box.right - width / 2 - 8, button.left + button.width / 2));
        panel.style.left = (middle - button.left) + 'px';
        panel.style.setProperty('--width', width + 'px');
        panel.style.setProperty('--height', Math.max(90, button.top - box.top - 26) + 'px');
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        render();
    }

    input.onfocus = () => input.select();
    input.oninput = () => message();
    input.onchange = () => { if (!panel.hidden) commit(); };

    for (const name of ['pointerdown', 'mousedown', 'mouseup', 'dblclick', 'keyup']) {
        panel.addEventListener(name, event => event.stopPropagation());
    }
    panel.addEventListener('click', event => {
        event.stopPropagation();
        const button = event.composedPath().find(n => n.tagName === 'BUTTON');
        if (!button) return;
        message();
        if (button === memory) {
            remember = !remember;
            save(current());
            if (remember) {
                apply(preferred);
            } else if (originalDefault != null) {
                // 同一个 <video> 换源时会沿用 defaultPlaybackRate，关闭记忆时还原它。
                media.defaultPlaybackRate = originalDefault;
                originalDefault = null;
            }
            render();
        } else if (button.dataset.rate) {
            apply(Number(button.dataset.rate), true);
            closePanel();
        } else {
            apply(clamp(current() + (button.id === 'plus' ? STEP : -STEP)), true);
        }
    });

    function mount(button) {
        controlEvents?.abort();
        closePanel();
        panel.remove();
        trigger = button;
        if (!trigger) return;
        controlEvents = new AbortController();
        const options = { signal: controlEvents.signal };
        trigger.append(panel);
        trigger.setAttribute('aria-expanded', 'false');
        trigger.addEventListener('mouseenter', openPanel, options);
        trigger.addEventListener('mouseleave', () => {
            hideTimer = setTimeout(() => { if (ui.activeElement !== input) closePanel(); }, 160);
        }, options);
        trigger.addEventListener('click', openPanel, options);
        trigger.addEventListener('keydown', event => {
            if (event.target === trigger && ['Enter', ' ', 'ArrowUp'].includes(event.key)) {
                event.preventDefault();
                event.stopPropagation();
                openPanel();
                input.focus();
            }
        }, options);
        trigger.addEventListener('focusout', () => {
            setTimeout(() => { if (!trigger?.contains(document.activeElement) && !trigger?.matches(':hover')) closePanel(); }, 0);
        }, options);
    }

    document.addEventListener('pointerdown', event => {
        if (!panel.hidden && !trigger.contains(event.target)) {
            input.blur();
            closePanel();
        }
    }, true);
    window.addEventListener('keydown', event => {
        if (event.isComposing || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const path = event.composedPath();
        if (event.key === 'Escape' && !panel.hidden) {
            event.preventDefault();
            event.stopImmediatePropagation();
            closePanel();
            return;
        }
        if (path.includes(panel)) {
            if (path.includes(input) && event.key === 'Enter') {
                event.preventDefault();
                if (commit()) closePanel();
            }
            if (event.key !== 'Tab') event.stopPropagation();
            return;
        }
        if (!media?.isConnected || path.some(el => el.isContentEditable ||
            el.matches?.('input,textarea,select,[role="textbox"],[role="searchbox"]'))) return;
        const delta = { BracketLeft: -STEP, BracketRight: STEP, Backslash: 0 }[event.code];
        if (delta === undefined) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        apply(delta ? clamp(current() + delta) : 1, true);
        flash('播放速度  ' + current() + '×');
    }, true);

    // 换集既可能更换元素，也可能只替换同一个元素的媒体源。
    function bind(next) {
        mediaEvents?.abort();
        media = next;
        originalDefault = null;
        if (!media) return;
        mediaEvents = new AbortController();
        const options = { signal: mediaEvents.signal };
        let starting = true;
        const restore = () => { if (remember && preferred !== null) apply(preferred); };
        media.addEventListener('loadstart', () => { starting = true; }, options);
        media.addEventListener('loadedmetadata', () => { starting = true; restore(); }, options);
        media.addEventListener('playing', () => {
            if (starting) restore();
            starting = false;
        }, options);
        media.addEventListener('ratechange', render, options);
        restore();
        render();
    }

    function scan() {
        area = document.querySelector('#bilibili-player ' + AREA) || document.querySelector(AREA);
        const wrap = area?.querySelector('.bpx-player-video-wrap') || area;
        const next = [...(wrap?.querySelectorAll('video,bwp-video') || [])]
            .filter(n => !n.closest('.bpx-player-seamless-replacement'))
            .map(n => n.shadowRoot?.querySelector('video') || n)
            .find(n => typeof n.playbackRate === 'number');
        if (next !== media) bind(next);
        const button = media ? area?.querySelector(TRIGGER) : null;
        if (button !== trigger || (button && panel.parentElement !== button)) mount(button);
    }

    let pending = false;
    new MutationObserver(() => {
        // 弹幕持续更新时不重扫页面。
        if (pending || (media?.isConnected && panel.isConnected && area?.isConnected)) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; scan(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
    scan();
})();
