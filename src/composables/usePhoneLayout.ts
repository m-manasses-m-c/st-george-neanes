import { readonly, ref } from 'vue';

import { isTouchDevice } from '@/utils/isTouchDevice';

// A phone is a touch device whose narrow side is under 600 CSS pixels, in
// either orientation. Tablets keep the regular touch layout.
const phoneQuery = '(max-width: 599px), (max-height: 599px)';
const phone = ref(false);
let watching = false;

export function usePhoneLayout() {
  if (!watching) {
    watching = true;
    const media = window.matchMedia(phoneQuery);
    const update = () => {
      phone.value = isTouchDevice() && media.matches;
      // Lets app.css hand the bottom safe area to the phone's bottom bars.
      document.documentElement.classList.toggle('phone-layout', phone.value);
    };
    update();
    media.addEventListener('change', update);
  }
  return readonly(phone);
}
