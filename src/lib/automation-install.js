'use strict';

import { attach_device } from './automation-device.js';
import { attach_split } from './automation-split.js';

globalThis.moss_host_features.device = attach_device;
globalThis.moss_host_features.split = attach_split;
