import './registerServiceWorker';
import './assets/main.css';

import { CkeditorPlugin } from '@ckeditor/ckeditor5-vue';
import i18next from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import I18NextVue from 'i18next-vue';
import { createApp } from 'vue';
import VueObserveVisibility from 'vue3-observe-visibility';

import App from './App.vue';
import { initializeI18n, resolveLanguagePreference } from './i18n';
import {
  audioServiceKey,
  ipcServiceKey,
  latexExporterKey,
  lyricServiceKey,
  musicXmlExporterKey,
  neumeKeyboardKey,
  ocrImporterKey,
  pdfImporterKey,
  platformServiceKey,
  playbackServiceKey,
  textSearchServiceKey,
} from './injectionKeys';
import { initalizeBrowserIpcListeners } from './ipc/browserIpcListeners';
import { initializeIpcListeners } from './ipc/ipcListeners';
import router from './router';
import { AudioService } from './services/audio/AudioService';
import { PlaybackService } from './services/audio/PlaybackService';
import { LatexExporter } from './services/integration/LatexExporter';
import { MusicXmlExporter } from './services/integration/MusicXmlExporter';
import { OcrImporter } from './services/integration/OcrImporter';
import { PdfImporter } from './services/integration/pdf/PdfImporter';
import { BrowserIpcService } from './services/ipc/BrowserIpcService';
import { IpcService } from './services/ipc/IpcService';
import { LyricService } from './services/LyricService';
import { NeumeKeyboard } from './services/NeumeKeyboard';
import { BrowserPlatformService } from './services/platform/BrowserPlatformService';
import { PlatformService } from './services/platform/PlatformService';
import { TextSearchService } from './services/TextSearchService';
import { isElectron } from './utils/isElectron';

if (isElectron()) {
  initializeIpcListeners();
} else {
  initalizeBrowserIpcListeners();
}

// Read the user's saved language override before i18next initializes so we
// don't render a flash of auto-detected UI before swapping to the chosen one.
function readSavedLanguage(): string | undefined {
  try {
    const raw = localStorage.getItem('editorPreferences');
    if (raw == null) {
      return undefined;
    }
    const parsed = JSON.parse(raw);
    return resolveLanguagePreference(parsed?.language);
  } catch {
    return undefined;
  }
}

const savedLanguage = readSavedLanguage();

initializeI18n({
  lng: savedLanguage,
  plugins: [LanguageDetector],
  detection: {
    order: ['querystring', 'navigator'],
  },
});

const app = createApp(App);
app.use(VueObserveVisibility);
app.use(CkeditorPlugin);

if (isElectron()) {
  app.provide(ipcServiceKey, new IpcService());
  app.provide(platformServiceKey, new PlatformService());
} else {
  app.provide(ipcServiceKey, new BrowserIpcService());
  app.provide(platformServiceKey, new BrowserPlatformService());
}

app.provide(audioServiceKey, new AudioService());
app.provide(latexExporterKey, new LatexExporter());
app.provide(lyricServiceKey, new LyricService());
app.provide(musicXmlExporterKey, new MusicXmlExporter());
app.provide(neumeKeyboardKey, new NeumeKeyboard());
app.provide(ocrImporterKey, new OcrImporter());
app.provide(pdfImporterKey, new PdfImporter());
app.provide(playbackServiceKey, new PlaybackService());
app.provide(textSearchServiceKey, new TextSearchService());

app.use(router);
app.use(I18NextVue, { i18next });
app.mount('#app');

// The Android app keeps the web view's own text zoom off, because it enlarges
// text without the boxes around it. The interface is sized in rem, so a larger
// root size scales both together.
const fontScale = window.AndroidDocuments?.fontScale?.() ?? 1;
if (fontScale !== 1) {
  document.documentElement.style.fontSize = `${Math.min(Math.max(fontScale, 0.85), 1.3) * 100}%`;
}

// Browsers may clear a website's storage when space runs low. The score
// library lives there, so ask to keep it.
void navigator.storage?.persist?.();

// iPhone and iPad Safari zoom the whole page on pinch even when the page
// handles pinch itself (the score zooms on its own).
document.addEventListener('gesturestart', (event) => event.preventDefault());
