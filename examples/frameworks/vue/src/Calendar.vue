<!--
  Mawid Vue example: the calendar component (docs/guide/lifecycle.md, Vue).
    - create() in onMounted, destroy() in onBeforeUnmount;
    - the instance in a plain variable: a ref() would wrap it in a proxy;
    - later changes through cal.set(); the host books on createRequest.
  @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
-->
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

const props = defineProps(['resources', 'provider', 'theme']);
const el = ref(null);
let cal = null;                               // a plain variable: don't make the instance reactive

onMounted(() => {
  cal = create(el.value, { resources: props.resources, provider: props.provider, theme: props.theme, label: 'Appointments', enableMultiMode: true });
  // the host's booking form; here it books "New patient" for the slot at once
  cal.on('createRequest', ctx => {
    ctx.close();
    cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New patient' }).catch(() => {});   // a refusal is shown by Mawid
  });
  cal.on('warning', w => console.warn(`[mawid] ${w.code}: ${w.message}`));
});
onBeforeUnmount(() => { cal?.destroy(); cal = null; });
watch(() => props.theme, theme => cal?.set({ theme }));
</script>

<template><div ref="el" class="calendar"></div></template>
