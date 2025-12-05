const axios = require('axios');

async function obfuscateWithExternalAPI(code, options = {}) {
  try {
    // List of free obfuscation APIs
    const apis = [
      // API 1: Free obfuscator API
      {
        name: 'free-obfuscator',
        url: 'https://obfuscator.io/obfuscate',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        data: {
          source: code,
          options: {
            compact: options.compact !== false,
            controlFlowFlattening: options.controlFlowFlattening || false,
            deadCodeInjection: options.deadCodeInjection || false,
            debugProtection: options.debugProtection || false,
            identifierNamesGenerator: options.identifierNamesGenerator || 'hexadecimal',
            renameGlobals: options.renameGlobals || false,
            selfDefending: options.selfDefending || false,
            stringArray: options.stringArray !== false,
            stringArrayEncoding: options.stringArrayEncoding || ['none'],
            unicodeEscapeSequence: options.unicodeEscapeSequence || false
          }
        },
        extractor: (res) => {
          if (res.data && res.data.code) return res.data.code;
          if (res.data && res.data.obfuscated) return res.data.obfuscated;
          return null;
        },
        timeout: 15000
      },
      
      // API 2: Alternative service
      {
        name: 'js-obfuscator-proxy',
        url: 'https://obfuscator-proxy.vercel.app/api/obfuscate',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        data: {
          code: code,
          config: options
        },
        extractor: (res) => res.data?.result,
        timeout: 10000
      },
      
      // API 3: Simple base64 "obfuscation" as fallback
      {
        name: 'base64-fallback',
        method: 'LOCAL',
        processor: (code, opts) => {
          // Simple "obfuscation" for fallback
          const lines = code.split('\n');
          let result = '// Obfuscated with base64 fallback\n';
          result += `eval(atob("${Buffer.from(code).toString('base64')}"));\n`;
          result += '// Original code encoded in base64\n';
          return result;
        }
      }
    ];
    
    // Try each API
    for (const api of apis) {
      try {
        console.log(`Trying ${api.name}...`);
        
        if (api.method === 'LOCAL') {
          const obfuscated = api.processor(code, options);
          if (obfuscated) {
            return {
              success: true,
              code: obfuscated,
              service: api.name
            };
          }
        } else {
          const response = await axios({
            method: api.method,
            url: api.url,
            headers: api.headers,
            data: api.data,
            timeout: api.timeout || 10000
          });
          
          const obfuscated = api.extractor(response);
          if (obfuscated) {
            console.log(`Success with ${api.name}`);
            return {
              success: true,
              code: obfuscated,
              service: api.name
            };
          }
        }
      } catch (error) {
        console.log(`${api.name} failed:`, error.message);
        continue;
      }
    }
    
    throw new Error("All obfuscation services unavailable");
    
  } catch (error) {
    console.error("Obfuscation process error:", error.message);
    throw error;
  }
}

// Helper untuk generate simple obfuscation
function simpleLocalObfuscation(code) {
  // Minimal obfuscation sebagai last resort
  const base64 = Buffer.from(code).toString('base64');
  return `(function(){var _0x${Math.random().toString(16).substr(2,4)}=atob("${base64}");eval(_0x${Math.random().toString(16).substr(2,4)});})();`;
}

module.exports = { obfuscateWithExternalAPI, simpleLocalObfuscation };