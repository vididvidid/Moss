/*
 * Host feature: panel — GM_sidePanel: a script shows part of its page UI in Chrome's
 * side panel, next to the page instead of on top of it (and outside any device
 * emulation of the tab). The script's runtime sends the HTML of that UI whenever it
 * changes; the side panel (src/sidepanel/) shows the active tab's panel in a sandboxed
 * frame and sends clicks and edits back, which the runtime replays on the real elements.
 *
 * struct conn.panel { title: string; html: string }
 * struct side_port (a runtime port from the side panel page) {
 *     tab_id: number | null;   the tab it follows (its window's active tab)
 *     key: string | null;      the conn whose panel it shows
 * }
 */
moss_host_features.panel = function (host) {
    'use strict';
    const ports = new Set();

    /*
     * own_tab(conn) -> the script's tab id, or throws for background scripts
     */
    function own_tab(conn) {
        if (conn.tab_id === null || conn.tab_id === undefined) {
            throw new Error('Moss: GM_sidePanel only works in a script that runs in a tab');
        }
        return conn.tab_id;
    }

    /*
     * tell(port, msg) — message a side panel; a closed one is ignored
     */
    function tell(port, msg) {
        try {
            port.postMessage(msg);
        } catch (e) {
            // closed
        }
    }

    /*
     * panels_of(tab_id) -> [{ key, title }] of the scripts in that tab that have a panel
     */
    function panels_of(tab_id) {
        const out = [];
        for (const conn of host.conns.values()) {
            if (conn.panel !== undefined && conn.tab_id === tab_id) {
                out.push({ key: conn.key, title: conn.panel.title });
            }
        }
        return out;
    }

    /*
     * is_shown(key) -> true if some side panel shows that conn's panel
     */
    function is_shown(key) {
        for (const port of ports) {
            if (port.key === key) {
                return true;
            }
        }
        return false;
    }

    /*
     * tell_script(key, shown) — tell a script whether its panel is in the side panel now
     */
    function tell_script(key, shown) {
        const conn = host.conns.get(key);
        if (conn !== undefined && conn.panel !== undefined && (shown || !is_shown(key))) {
            conn.send({ push: 'panel', shown: shown });
        }
    }

    /*
     * show(port, key) — let the side panel show that conn's panel (null: none)
     */
    function show(port, key) {
        const old = port.key;
        port.key = key;
        if (old !== null && old !== key) {
            tell_script(old, false);
        }
        const conn = key === null ? undefined : host.conns.get(key);
        tell(port, { panels: panels_of(port.tab_id), showing: key });
        if (conn !== undefined && conn.panel !== undefined) {
            if (old !== key) {
                tell_script(key, true);
            }
            if (conn.panel.html !== '') {
                tell(port, { render: { key: key, html: conn.panel.html } });
            }
        }
    }

    /*
     * pick(port) — keep the panel shown if it is still in the tab, else show the first one
     */
    function pick(port) {
        const list = panels_of(port.tab_id);
        let key = null;
        for (const item of list) {
            if (item.key === port.key) {
                key = item.key;
            }
        }
        if (key === null && list.length > 0) {
            key = list[0].key;
        }
        show(port, key);
    }

    /*
     * refresh_tab(tab_id) — a panel came or went in that tab: update the side panels on it
     */
    function refresh_tab(tab_id) {
        for (const port of ports) {
            if (port.tab_id === tab_id) {
                pick(port);
            }
        }
    }

    if (chrome.runtime && chrome.runtime.onConnect) {
        chrome.runtime.onConnect.addListener(function (port) {
            const sender = port.sender || {};
            if (port.name !== 'moss-sidepanel' || sender.tab !== undefined || !String(sender.url).startsWith(chrome.runtime.getURL(''))) {
                return;
            }
            port.tab_id = null;
            port.key = null;
            ports.add(port);
            port.onMessage.addListener(function (msg) {
                if (!msg) {
                    return;
                }
                if (msg.watch !== undefined) {
                    port.tab_id = msg.watch;
                    pick(port);
                } else if (msg.show !== undefined) {
                    show(port, msg.show);
                } else if (msg.event !== undefined && port.key !== null) {
                    const conn = host.conns.get(port.key);
                    if (conn !== undefined && conn.tab_id === port.tab_id) {
                        conn.send({ push: 'panel_event', event: msg.event });
                    }
                } else if (typeof msg.open_url === 'string' && /^https?:\/\//i.test(msg.open_url)) {
                    chrome.tabs.create({ url: msg.open_url });
                }
            });
            port.onDisconnect.addListener(function () {
                void chrome.runtime.lastError;
                ports.delete(port);
                if (port.key !== null) {
                    tell_script(port.key, false);
                }
            });
        });
    }

    host.handlers['panel.register'] = function (conn, script, args) {
        const tab_id = own_tab(conn);
        conn.panel = { title: String(args[0] || script.name), html: '' };
        conn.subs.set('panel', function () {
            conn.panel = undefined;
            refresh_tab(tab_id);
        });
        refresh_tab(tab_id);
        return is_shown(conn.key);
    };

    host.handlers['panel.unregister'] = function (conn) {
        const unsubscribe = conn.subs.get('panel');
        if (unsubscribe !== undefined) {
            conn.subs.delete('panel');
            unsubscribe();
        }
        return true;
    };

    host.handlers['panel.render'] = function (conn, script, args) {
        if (conn.panel === undefined) {
            return false;
        }
        conn.panel.html = String(args[0]);
        for (const port of ports) {
            if (port.key === conn.key) {
                tell(port, { render: { key: conn.key, html: conn.panel.html } });
            }
        }
        return true;
    };

    host.handlers['panel.open'] = async function (conn) {
        const tab_id = own_tab(conn);
        if (!chrome.sidePanel || !chrome.sidePanel.open) {
            throw new Error('Moss: this Chrome has no side panel (Chrome 116+)');
        }
        try {
            await chrome.sidePanel.open({ tabId: tab_id });
        } catch (e) {
            throw new Error('Chrome opens the side panel only from a click on the browser itself: click the Moss toolbar button → "Side panel", or right-click the page → "Moss side panel".');
        }
        return true;
    };

    host.handlers['panel.close'] = async function (conn) {
        const tab_id = own_tab(conn);
        if (chrome.sidePanel && typeof chrome.sidePanel.close === 'function') {
            try {
                await chrome.sidePanel.close({ tabId: tab_id });
                return true;
            } catch (e) {
                return false;
            }
        }
        return false;
    };
};
