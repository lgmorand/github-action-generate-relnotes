"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toList = toList;
function toList(text) {
    return text
        .split('\n')
        .map(line => (line ? `- ${line}` : ''))
        .join('\n');
}
