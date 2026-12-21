import { readFileSync } from 'node:fs';

// The npm CommonJS entry references missing globals. Expose the complete
// browser build as a lazy ES module without runtime script evaluation.
export function lamejsPlugin() {
  const id = '\0virtual:lamejs';
  return {
    name: 'lamejs-browser',
    resolveId(source) {
      if (source === 'virtual:lamejs') {
        return id;
      }
    },
    load(source) {
      if (source !== id) {
        return;
      }
      const bundle = readFileSync(
        new URL('../node_modules/lamejs/lame.min.js', import.meta.url),
        'utf8',
      );
      return (
        '/*! lamejs 1.2.1 - LGPL-3.0 - https://github.com/zhuker/lamejs */\n' +
        bundle +
        '\nexport const Mp3Encoder = lamejs.Mp3Encoder;'
      );
    },
  };
}
