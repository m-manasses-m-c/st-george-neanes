import { readonly, ref } from 'vue';

import { isTouchDevice } from '@/utils/isTouchDevice';

// The phone interface suits touch windows too narrow for the desktop's side
// panes: phones, and tablets held upright or sharing the screen.
const narrowQuery = '(max-width: 899px)';
const phone = ref(false);
let watching = false;

// A phone held sideways. The screen is measured, not the window, because the
// on-screen keyboard can shrink the window and must not change the layout.
function isPhoneScreen() {
  return Math.min(window.screen.width, window.screen.height) < 600;
}

export function usePhoneLayout() {
  if (!watching) {
    watching = true;
    const media = window.matchMedia(narrowQuery);
    const update = () => {
      phone.value = isTouchDevice() && (media.matches || isPhoneScreen());
      // Lets app.css hand the bottom safe area to the phone's bottom bars.
      document.documentElement.classList.toggle('phone-layout', phone.value);
    };
    update();
    media.addEventListener('change', update);
  }
  return readonly(phone);
}
