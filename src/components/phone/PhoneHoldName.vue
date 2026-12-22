<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

// Pressing and holding a sign shows its name, which a mouse shows on hover.
// Letting go does not press the button.
const HOLD_MS = 400;
const bubble = ref<{ name: string; x: number; y: number } | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let start = { x: 0, y: 0 };
let skipClickUntil = 0;

function onDown(event: PointerEvent) {
  cancel();
  if (event.pointerType === 'mouse' || !event.isPrimary) {
    return;
  }
  const target =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-name]')
      : null;
  if (target === null) {
    return;
  }
  start = { x: event.clientX, y: event.clientY };
  timer = setTimeout(() => {
    const box = target.getBoundingClientRect();
    bubble.value = {
      name: target.dataset.name!,
      x: Math.min(
        Math.max(box.left + box.width / 2, 80),
        window.innerWidth - 80,
      ),
      y: box.top - 8,
    };
  }, HOLD_MS);
}

function onMove(event: PointerEvent) {
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
    cancel();
  }
}

function onUp() {
  if (bubble.value !== null) {
    skipClickUntil = performance.now() + 500;
  }
  cancel();
}

function cancel() {
  clearTimeout(timer);
  bubble.value = null;
}

// The browser still sends the events of an ordinary press afterwards.
function skipPress(event: Event) {
  if (performance.now() < skipClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function skipMenu(event: Event) {
  if (
    event.target instanceof Element &&
    event.target.closest('[data-name]') !== null
  ) {
    event.preventDefault();
  }
}

const listeners: [string, (event: never) => void][] = [
  ['pointerdown', onDown],
  ['pointermove', onMove],
  ['pointerup', onUp],
  ['pointercancel', onUp],
  ['mousedown', skipPress],
  ['click', skipPress],
  ['contextmenu', skipMenu],
];
onMounted(() =>
  listeners.forEach(([name, listener]) =>
    window.addEventListener(name, listener as EventListener, true),
  ),
);
onBeforeUnmount(() => {
  cancel();
  listeners.forEach(([name, listener]) =>
    window.removeEventListener(name, listener as EventListener, true),
  );
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="bubble"
      class="hold-name no-print"
      role="tooltip"
      :style="{ left: `${bubble.x}px`, top: `${bubble.y}px` }"
    >
      {{ bubble.name }}
    </div>
  </Teleport>
</template>

<style scoped>
.hold-name {
  position: fixed;
  z-index: 100;
  max-width: min(80vw, 280px);
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 1rem;
  font-weight: 500;
  text-align: center;
  color: var(--background);
  background: var(--foreground);
  box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
  pointer-events: none;
  transform: translate(-50%, -100%);
}
</style>
