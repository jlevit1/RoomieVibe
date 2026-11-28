import { lang, setLang } from '../i18n';

// VI / EN switch in the navigation bar. Choosing a language reloads the page in that language.
export default function LanguageSwitch({ className = '' }) {
  const option = (code, label) => (
    <button
      type="button"
      onClick={() => code !== lang && setLang(code)}
      aria-pressed={lang === code}
      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
        lang === code ? 'bg-blue-700 text-white' : 'text-gray-600 hover:text-gray-900'
      }`}
    >
      {label}
    </button>
  );
  return (
    <div
      role="group"
      aria-label={lang === 'en' ? 'Language' : 'Ngôn ngữ'}
      className={`flex items-center rounded-full border border-gray-200 bg-white p-0.5 ${className}`}
    >
      {option('vi', 'VI')}
      {option('en', 'EN')}
    </div>
  );
}
