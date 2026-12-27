<!--
  Mawid site: one live demo. Runs docs/gallery/demos/<name>.js on the built package; the page shows
  the same file as its code. Follows the site's light/dark switch.
  @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
-->
<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useData, withBase } from 'vitepress';
import { runDemo, sources } from './runner.js';

const props = defineProps({ name: { type: String, required: true }, height: { type: Number, default: 540 } });
const stage = ref(null);
const error = ref('');
const { isDark } = useData();
let handle = null;

onMounted(async () => {
  try {
    if (!sources[props.name]) throw new Error(`No demo called "${props.name}"`);
    handle = await runDemo(sources[props.name], stage.value, { dark: isDark.value });
  } catch (e) {
    error.value = e && e.message ? e.message : String(e);
    console.error(e);
  }
});
watch(isDark, d => handle && handle.setDark(d));
onBeforeUnmount(() => handle && handle.destroy());
</script>

<template>
  <figure class="mw-demo vp-raw" :data-demo="name">
    <div ref="stage" class="mw-demo-stage" :style="{ height: height + 'px' }"></div>
    <p v-if="error" class="mw-demo-error" role="alert">The demo stopped: {{ error }}</p>
    <figcaption class="mw-demo-links"><a :href="withBase('/playground.html') + '#demo=' + name">Open in the playground</a></figcaption>
  </figure>
</template>
