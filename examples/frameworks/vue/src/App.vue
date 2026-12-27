<!-- Mawid Vue example: the page around the calendar. @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0 -->
<script setup>
import { ref } from 'vue';
import Calendar from './Calendar.vue';
import { resources, provider } from '../../clinic.js';

const theme = ref('light');
const shown = ref(true);
</script>

<template>
  <main :class="theme">
    <header>
      <h1>Mawid in Vue</h1>
      <button type="button" @click="theme = theme === 'light' ? 'dark' : 'light'">{{ theme === 'light' ? 'Dark' : 'Light' }}</button>
      <button type="button" @click="shown = !shown">{{ shown ? 'Remove the calendar' : 'Show the calendar' }}</button>
    </header>
    <Calendar v-if="shown" :resources="resources" :provider="provider" :theme="theme" />
  </main>
</template>
