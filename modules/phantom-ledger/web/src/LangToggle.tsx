import { LANG_NAMES, LANGS } from './i18n';
import { useLang, useT } from './i18nContext';

export function LangToggle() {
  const t = useT();
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label={t.language} className="phantom-ledger__languages">
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          className="phantom-ledger__lang"
          lang={code}
          aria-label={`${code.toUpperCase()}: ${LANG_NAMES[code]}`}
          aria-pressed={code === lang}
          onClick={() => setLang(code)}
        >
          <span>{code.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}
