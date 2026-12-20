<template>
  <svg
    class="orthodox-cross"
    viewBox="0 0 40 64"
    role="img"
    :aria-label="label"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient :id="gradientId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff1b8" />
        <stop offset="0.35" stop-color="#f2c94c" />
        <stop offset="0.7" stop-color="#d4a12a" />
        <stop offset="1" stop-color="#9c6f12" />
      </linearGradient>
    </defs>
    <!-- Three-bar cross: title board, crossbar, and the footrest slanting
         up toward the viewer's left. -->
    <g
      :fill="`url(#${gradientId})`"
      stroke="#6e4a06"
      stroke-width="0.8"
      stroke-linejoin="round"
    >
      <path
        d="M17 2h6v8h6v5h-6v5h13v6H23V45.2L31 47.6V52.8L23 50.4V62h-6V48.6L9 46.2V41L17 43.4V26H4v-6h13v-5h-6v-5h6z"
      />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue';

defineProps<{ label?: string }>();

const gradientId = `orthodox-cross-gold-${useId()}`;
</script>

<style scoped>
.orthodox-cross {
  height: 100%;
  width: auto;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 35%));
}
</style>
