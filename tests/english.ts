/** The game starts in French. Most tests read the English text, so this runs before each test file. */
import { setLanguage } from '../src/contract/language';

setLanguage('en');
if (typeof localStorage !== 'undefined') localStorage.setItem('powerup.settings', JSON.stringify({ language: 'en' }));
