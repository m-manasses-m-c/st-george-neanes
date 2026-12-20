/** True on phones and tablets, and inside the Android app. */
export function isTouchDevice() {
  return (
    !!window.AndroidDocuments || window.matchMedia('(pointer: coarse)').matches
  );
}
