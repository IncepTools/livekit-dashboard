/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');

const localesDir = path.join(__dirname, 'src', 'lib', 'i18n', 'messages', 'locales');
const enPath = path.join(localesDir, 'en.json');
const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8'));

const files = fs.readdirSync(localesDir).filter(f => f.endsWith('.json') && f !== 'en.json');

function syncObject(sourceObj, targetObj, stats) {
  const result = {};
  for (const key of Object.keys(sourceObj)) {
    if (typeof sourceObj[key] === 'object' && sourceObj[key] !== null) {
      result[key] = syncObject(
        sourceObj[key],
        (targetObj && typeof targetObj[key] === 'object') ? targetObj[key] : {},
        stats
      );
    } else {
      if (targetObj && targetObj[key] !== undefined) {
        result[key] = targetObj[key];
        stats.kept++;
      } else {
        result[key] = sourceObj[key]; // Fallback to English
        stats.added++;
      }
    }
  }
  return result;
}

for (const file of files) {
  const filePath = path.join(localesDir, file);
  const targetJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  
  const stats = { kept: 0, added: 0 };
  const syncedJson = syncObject(enJson, targetJson, stats);
  
  fs.writeFileSync(filePath, JSON.stringify(syncedJson, null, 2) + '\n');
  console.log(`Synced ${file} | Preserved: ${stats.kept} | Fallbacks added: ${stats.added}`);
}
