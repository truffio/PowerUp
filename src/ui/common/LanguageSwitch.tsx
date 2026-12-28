import { LANGUAGES, tr, type Language } from '../../contract/language';
import { useUi } from '../../contract/uiState';
import './language.css';

/** Each language is written in itself, so that anyone can find their own. */
const NAMES: Record<Language, string> = { fr: 'Français', en: 'English' };

export function LanguageSwitch() {
  const language = useUi((ui) => ui.settings.language);
  const setSetting = useUi((ui) => ui.setSetting);
  return (
    <div className="language-switch" role="group" aria-label={tr('Language', 'Langue')}>
      {LANGUAGES.map((item) => (
        <button key={item} type="button" className="button" lang={item} aria-pressed={language === item} onClick={() => setSetting('language', item)}>{NAMES[item]}</button>
      ))}
    </div>
  );
}
