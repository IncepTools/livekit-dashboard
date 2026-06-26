/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');
const https = require('https');

function translateText(text, targetLang) {
  return new Promise((resolve, reject) => {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          let translated = '';
          if (json && json[0]) {
            json[0].forEach(part => { if (part[0]) translated += part[0]; });
          }
          resolve(translated);
        } catch(e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

const localesDir = path.join(__dirname, 'src', 'lib', 'i18n', 'messages', 'locales');
const enPath = path.join(localesDir, 'en.json');
const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8'));

const files = fs.readdirSync(localesDir).filter(f => f.endsWith('.json') && f !== 'en.json');

async function processTranslations() {
  for (const file of files) {
    const lang = file.replace('.json', '');
    const filePath = path.join(localesDir, file);
    const targetJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    
    let translatedCount = 0;
    
    async function traverseAndTranslate(enObj, targetObj) {
      for (const key of Object.keys(enObj)) {
        if (typeof enObj[key] === 'object' && enObj[key] !== null) {
          if (!targetObj[key]) targetObj[key] = {};
          await traverseAndTranslate(enObj[key], targetObj[key]);
        } else {
          // If the target value EXACTLY matches the english value, and it's not a short code, translate it.
          if (targetObj[key] === enObj[key] && /[a-zA-Z]/.test(enObj[key])) {
            try {
              let text = enObj[key];
              // Hack to preserve placeholders like {name}
              let tempText = text.replace(/\{([^}]+)\}/g, '000$1000');
              
              let translated = await translateText(tempText, lang);
              
              // Restore placeholders
              translated = translated.replace(/000([^0]+)000/g, '{$1}');
              
              // Optional cleanup for broken quotes
              translated = translated.replace(/&#39;/g, "'");
              
              targetObj[key] = translated;
              translatedCount++;
              
              // Prevent rate-limiting
              await new Promise(r => setTimeout(r, 100));
            } catch(e) {
              console.error(`Failed to translate "${enObj[key]}" to ${lang}`);
            }
          }
        }
      }
    }

    console.log(`Translating missing keys for ${lang}...`);
    await traverseAndTranslate(enJson, targetJson);
    fs.writeFileSync(filePath, JSON.stringify(targetJson, null, 2) + '\n');
    console.log(`Finished ${lang}. Translated ${translatedCount} keys.`);
  }
}

processTranslations().then(() => console.log('All translations generated successfully!'));
