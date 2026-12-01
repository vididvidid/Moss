/*
 * Host feature: device — GM_device: show the script's tab as a phone or tablet with
 * Chrome's own device emulation (the DevTools protocol over chrome.debugger): screen
 * size, pixel ratio, touch input, and a mobile user agent that the server sees too.
 * While a tab is emulated Chrome shows its "started debugging this browser" bar;
 * GM_device.clear() (or "Cancel" on that bar) ends it.
 *
 * device_data in chrome.storage.session: { [tab id]: struct emulation }
 *
 * struct emulation {
 *     mode: 'mobile' | 'tablet' | 'custom';
 *     width, height: number;     CSS pixels of the emulated screen
 *     scale: number;             device pixel ratio
 *     mobile, touch: boolean;
 *     ua: string;                user agent; '' keeps Chrome's own
 *     fit: number;               zoom so the screen fits in the tab (1 = none)
 *     real_w, real_h: number;    the tab's own size before emulating it
 * }
 */
moss_host_features.device = function (host) {
    'use strict';
    const KEY = 'device_data';
    const PROTOCOL = '1.3';

    // Screens in portrait; 'landscape' swaps width and height.
    const PRESETS = {
        mobile: { width: 412, height: 915, scale: 2.625, mobile: true, touch: true, model: 'Pixel 7' },
        tablet: { width: 800, height: 1280, scale: 2, mobile: true, touch: true, model: 'Pixel Tablet' },
    };

    /*
     * own_tab(conn) -> the script's tab id, or throws for background scripts
     */
    function own_tab(conn) {
        if (conn.tab_id === null || conn.tab_id === undefined) {
            throw new Error('Moss: GM_device only works in a script that runs in a tab');
        }
        return conn.tab_id;
    }

    /*
     * chrome_version() -> "130.0.0.0", the reduced version Chrome itself sends
     */
    function chrome_version() {
        const m = /Chrome\/(\d+)/.exec(navigator.userAgent);
        return `${m === null ? '130' : m[1]}.0.0.0`;
    }

    /*
     * user_agent(mode) -> an Android Chrome user agent; a tablet's has no "Mobile"
     */
    function user_agent(mode) {
        const tail = mode === 'tablet' ? 'Safari/537.36' : 'Mobile Safari/537.36';
        return `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome_version()} ${tail}`;
    }

    /*
     * ua_metadata(em, model) -> client hints matching the user agent (Sec-CH-UA-*)
     */
    function ua_metadata(em, model) {
        const brands = [];
        const data = navigator.userAgentData;
        if (data && data.brands) {
            for (const b of data.brands) {
                brands.push({ brand: b.brand, version: b.version });
            }
        }
        return {
            brands: brands, fullVersion: chrome_version(), platform: 'Android', platformVersion: '10.0.0',
            architecture: '', model: model, mobile: em.mode === 'mobile',
        };
    }

    /*
     * emulation_of(spec, opts, view) -> struct emulation; spec: 'mobile' | 'tablet' |
     *   { width, height, scale, mobile, touch, ua }; opts: { orientation };
     *   view: { w, h } the tab's own size, for the fit
     */
    function emulation_of(spec, opts, view) {
        let em = null;
        if (typeof spec === 'string') {
            const preset = PRESETS[spec];
            if (preset === undefined) {
                throw new Error(`Moss: unknown device "${spec}" (use "mobile", "tablet", "desktop" or { width, height })`);
            }
            em = { mode: spec, width: preset.width, height: preset.height, scale: preset.scale, mobile: preset.mobile, touch: preset.touch, ua: user_agent(spec) };
        } else if (spec && spec.width > 0 && spec.height > 0) {
            em = {
                mode: 'custom', width: Math.round(spec.width), height: Math.round(spec.height), scale: Number(spec.scale) || 1,
                mobile: !!spec.mobile, touch: !!spec.touch, ua: typeof spec.ua === 'string' ? spec.ua : '',
            };
        } else {
            throw new Error('Moss: GM_device.set needs "mobile", "tablet", "desktop" or { width, height }');
        }
        if (opts.orientation === 'landscape' && em.height > em.width) {
            const w = em.width;
            em.width = em.height;
            em.height = w;
        }
        em.real_w = view.w;
        em.real_h = view.h;
        em.fit = 1;
        if (view.w > 0 && view.h > 0) {
            em.fit = Math.min(1, view.w / em.width, view.h / em.height);
            em.fit = Math.floor(em.fit * 100) / 100;
        }
        return em;
    }

    /*
     * send(tab_id, method, params) -> Promise of the DevTools command's result
     */
    function send(tab_id, method, params) {
        return chrome.debugger.sendCommand({ tabId: tab_id }, method, params || {});
    }

    /*
     * is_attached(tab_id) -> Promise<boolean>, true if Moss is debugging that tab
     */
    async function is_attached(tab_id) {
        const targets = await chrome.debugger.getTargets();
        for (const t of targets) {
            if (t.tabId === tab_id && t.attached) {
                return true;
            }
        }
        return false;
    }

    /*
     * attach(tab_id) -> Promise; starts debugging the tab unless Moss already does
     */
    async function attach(tab_id) {
        try {
            await chrome.debugger.attach({ tabId: tab_id }, PROTOCOL);
        } catch (e) {
            if (!/already attached/i.test(String(e.message || e))) {
                throw new Error(`Moss: cannot emulate a device in this tab (${e.message || e})`);
            }
        }
    }

    /*
     * apply(tab_id, em) -> Promise; switches the tab to that screen, touch and user agent
     */
    async function apply(tab_id, em) {
        await attach(tab_id);
        await send(tab_id, 'Emulation.setDeviceMetricsOverride', {
            width: em.width, height: em.height, deviceScaleFactor: em.scale, mobile: em.mobile,
            scale: em.fit, screenWidth: em.width, screenHeight: em.height,
        });
        await send(tab_id, 'Emulation.setTouchEmulationEnabled', { enabled: em.touch, maxTouchPoints: em.touch ? 5 : 0 });
        await send(tab_id, 'Emulation.setEmitTouchEventsForMouse', { enabled: em.touch, configuration: em.mobile ? 'mobile' : 'desktop' });
        if (em.ua !== '') {
            const model = PRESETS[em.mode] === undefined ? '' : PRESETS[em.mode].model;
            await send(tab_id, 'Emulation.setUserAgentOverride', { userAgent: em.ua, platform: 'Linux armv8l', userAgentMetadata: ua_metadata(em, model) });
        }
    }

    /*
     * stored(tab_id) -> Promise<struct emulation | null>
     */
    async function stored(tab_id) {
        const got = await chrome.storage.session.get(KEY);
        const data = got[KEY] || {};
        return data[String(tab_id)] || null;
    }

    /*
     * store(tab_id, em) -> Promise; em null forgets the tab
     */
    async function store(tab_id, em) {
        const got = await chrome.storage.session.get(KEY);
        const data = got[KEY] || {};
        if (em === null) {
            delete data[String(tab_id)];
        } else {
            data[String(tab_id)] = em;
        }
        const patch = {};
        patch[KEY] = data;
        await chrome.storage.session.set(patch);
    }

    if (chrome.tabs && chrome.tabs.onRemoved) {
        chrome.tabs.onRemoved.addListener(function (tab_id) {
            store(tab_id, null).catch(function () {});
        });
    }
    if (chrome.debugger && chrome.debugger.onDetach) {
        // "Cancel" on Chrome's debugging bar, or DevTools taking over the tab.
        chrome.debugger.onDetach.addListener(function (source) {
            if (source.tabId !== undefined) {
                store(source.tabId, null).catch(function () {});
            }
        });
    }

    host.handlers['device.set'] = async function (conn, script, args) {
        host.require_grant(script, ['GM_device', 'GM.device'], 'GM_device');
        const tab_id = own_tab(conn);
        if (!chrome.debugger) {
            throw new Error('Moss: device emulation needs the "debugger" permission');
        }
        const opts = args[1] || {};
        if (args[0] === 'desktop' || args[0] === null) {
            return host.handlers['device.clear'](conn, script, [opts]);
        }
        const old = await stored(tab_id);
        // Once emulated, the page only knows the emulated size: keep the real one.
        const view = old === null ? { w: Number(opts.view_w) || 0, h: Number(opts.view_h) || 0 } : { w: old.real_w, h: old.real_h };
        const em = emulation_of(args[0], opts, view);
        await apply(tab_id, em);
        await store(tab_id, em);
        if (opts.reload !== false) {
            await chrome.tabs.reload(tab_id);
        }
        return em;
    };

    host.handlers['device.get'] = async function (conn) {
        const tab_id = own_tab(conn);
        const em = await stored(tab_id);
        if (em === null || !chrome.debugger || !(await is_attached(tab_id))) {
            return null;
        }
        return em;
    };

    host.handlers['device.clear'] = async function (conn, script, args) {
        host.require_grant(script, ['GM_device', 'GM.device'], 'GM_device');
        const tab_id = own_tab(conn);
        const opts = args[0] || {};
        const was = await stored(tab_id);
        await store(tab_id, null);
        if (!chrome.debugger || !(await is_attached(tab_id))) {
            return false;
        }
        try {
            await chrome.debugger.detach({ tabId: tab_id });
        } catch (e) {
            // already detached
        }
        if (was !== null && opts.reload !== false) {
            await chrome.tabs.reload(tab_id);
        }
        return true;
    };
};
