'use strict';

import { validate_references } from './moss-project.js';

/*
 * audit_package(result, approved) -> local findings for manual review
 */
export function audit_package(result, approved) {
    const findings = [];
    try {
        validate_references(result.manifest, result.files);
    } catch (error) {
        findings.push({ code: 'MISSING_ASSET', detail: error.message });
    }
    const patterns = new Set();
    for (const key of ['host_permissions', 'optional_host_permissions']) {
        for (const pattern of result.manifest[key] || []) {
            patterns.add(pattern);
        }
    }
    for (const script of result.manifest.content_scripts || []) {
        for (const pattern of script.matches || []) {
            patterns.add(pattern);
        }
    }
    for (const pattern of patterns) {
        if (approved ? !approved.includes(pattern) : /^(<all_urls>|\*:\/\/|https?:\/\/\*)/.test(pattern)) {
            findings.push({ code: 'REVIEW_HOST', detail: pattern });
        }
    }
    for (const file of result.files) {
        if (typeof file.content !== 'string') {
            continue;
        }
        if (/\.html?$/i.test(file.path) && /<script\b[^>]*\bsrc\s*=\s*["'](?:https?:)?\/\//i.test(file.content)) {
            findings.push({ code: 'REMOTE_SCRIPT', detail: file.path });
        }
        if (/\.(?:js|mjs)$/i.test(file.path) && /\b(?:importScripts|import)\s*\(\s*["']https?:\/\/|\b(?:eval|Function)\s*\(/.test(file.content)) {
            findings.push({ code: 'REVIEW_EXECUTION', detail: file.path });
        }
    }
    return findings;
}
