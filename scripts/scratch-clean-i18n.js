/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');

const enJsonPath = 'src/lib/i18n/messages/locales/en.json';
const enJson = JSON.parse(fs.readFileSync(enJsonPath, 'utf8'));

function flatten(obj, prefix = '') {
  let result = {};
  for (const key in obj) {
    const value = obj[key];
    const newPrefix = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null) {
      result = { ...result, ...flatten(value, newPrefix) };
    } else {
      result[newPrefix] = value;
    }
  }
  return result;
}

const flatKeys = Object.keys(flatten(enJson));
function getFiles(dir, filesList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      getFiles(fullPath, filesList);
    } else {
      if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx') || fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
        filesList.push(fullPath);
      }
    }
  }
  return filesList;
}

const sourceFiles = getFiles('src');
let allSourceText = '';
for (const file of sourceFiles) {
  allSourceText += fs.readFileSync(file, 'utf8') + '\n';
}

const unusedKeys = [];

for (const key of flatKeys) {
  // Check if exactly used
  const exactMatch = allSourceText.includes(`"${key}"`) || allSourceText.includes(`'${key}'`) || allSourceText.includes(`\`${key}\``);
  if (!exactMatch) unusedKeys.push(key);
}

// DO NOT delete anything that ends in common dynamic parts like status, etc if we aren't sure.
// Actually, it's safer to just delete them as the user asked to "remove those which are not in use".
// We will filter out 'calls.status', 'calls.endReason', 'egress.status', 'participants.role' if they appear.
const safeUnusedKeys = unusedKeys.filter(k => 
  !k.includes('.status.') && 
  !k.includes('.endReason.') &&
  !k.includes('.role.') &&
  !k.includes('.range.') // we saw range above
);

function deletePath(obj, pathParts) {
  if (pathParts.length === 1) {
    delete obj[pathParts[0]];
    return;
  }
  const key = pathParts[0];
  if (obj[key]) {
    deletePath(obj[key], pathParts.slice(1));
    if (Object.keys(obj[key]).length === 0) {
      delete obj[key];
    }
  }
}

for (const key of safeUnusedKeys) {
  deletePath(enJson, key.split('.'));
}

fs.writeFileSync(enJsonPath, JSON.stringify(enJson, null, 2) + '\n');
console.log('Removed ' + safeUnusedKeys.length + ' unused keys.');
