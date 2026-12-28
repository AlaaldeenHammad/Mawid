<!--
  Mawid home page: one live calendar. It keeps its space from the start, and builds its calendar only
  when it comes near the screen (the first one at once). A change of "build" makes it again.
  @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
-->
<script setup>
import { ref, shallowRef, onMounted, onBeforeUnmount, watch } from 'vue';
import { loadMawid } from '../runner.js';

const props = defineProps({
  name: { type: String, required: true },
  /** (package, element, narrow) => calendar */
  build: { type: Function, required: true },
  /** { theme, tokens }, set in place when it changes */
  look: { type: Object, required: true },
  eager: { type: Boolean, default: false }
});
const emit = defineEmits(['made']);
const frame = ref(null);
const stage = ref(null);
const failed = ref(false);
const cal = shallowRef(null);
let near = null, gone = false;

async function make() {
  try {
    const M = await loadMawid();
    if (gone || !stage.value) return;
    cal.value?.destroy();
    cal.value = props.build(M, stage.value, stage.value.clientWidth < 620);
    emit('made', cal.value);
  } catch (e) { failed.value = true; console.error(e); }
}
onMounted(() => {
  if (props.eager) { make(); return; }
  near = new IntersectionObserver(seen => { if (seen.some(s => s.isIntersecting)) { near.disconnect(); near = null; make(); } }, { rootMargin: '500px 0px' });
  near.observe(frame.value);
});
watch(() => props.build, () => { if (!near) make(); });
watch(() => props.look, look => cal.value && !cal.value.isDestroyed && cal.value.set(look));
onBeforeUnmount(() => { gone = true; near?.disconnect(); cal.value?.destroy(); });
</script>

<template>
  <div ref="frame" class="live vp-raw" :data-live="name">
    <div ref="stage" class="live-stage"></div>
    <p v-if="failed" class="live-failed" role="alert">This example could not start. Reload the page, or open the gallery.</p>
  </div>
</template>
