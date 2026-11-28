import en from './locales/en.json';

// UI language. Vietnamese text is the key: t('Tìm phòng') returns the English entry when the language is English,
// and the Vietnamese text itself when there is no entry (place names, bank names and values sent to the API).
const STORAGE_KEY = 'lang';

function readLang() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

export const lang = readLang();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

// Switching reloads the page, so constants built when modules load are rebuilt in the new language.
export function setLang(next) {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // storage unavailable: the language simply stays as it is
  }
  window.location.reload();
}

// Keys that need different English wording in one place keep the original Vietnamese text here.
const VI_SAME_AS = { 'Duyệt tin này': 'Duyệt tin', 'Từ chối tin này': 'Từ chối' };

export function t(text, args) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  let out = lang === 'en' ? (en[m[2]] ?? m[2]) : (VI_SAME_AS[m[2]] ?? m[2]);
  if (args) out = out.replace(/\{(\d+)\}/g, (_, i) => (args[i] ?? '') + '');
  return m[1] + out + m[3];
}
