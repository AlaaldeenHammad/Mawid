<!--
  Mawid playground: edit code on the left, see it run on the right (in a sandboxed frame, on the
  built package). Starters are the gallery demos. "Copy link" puts the code in the link itself.
  Keys: Ctrl+Enter (Cmd+Enter) runs.
  @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
-->
<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useData } from 'vitepress';
import { sources, demoNames } from './runner.js';
import { previewDoc } from './preview.js';
import { encode, decode } from './share.js';

const { isDark } = useData();
const host = ref(null);
const frame = ref(null);
const srcdoc = ref('');
const starter = ref('home');
const logs = ref([]);
const status = ref('');
let view = null;
let cm = null;
let themeSlot = null;

const code = () => (view ? view.state.doc.toString() : '');

async function run() {
  logs.value = [];
  srcdoc.value = await previewDoc(code(), { dark: isDark.value });
}

function setCode(text) {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
}

async function load(name) {
  starter.value = name;
  setCode(sources[name]);
  history.replaceState(null, '', '#demo=' + name);
  await run();
}

async function copyLink() {
  const url = location.href.split('#')[0] + '#code=' + await encode(code());
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); status.value = 'Link copied.'; } catch (e) { status.value = 'The link is in the address bar.'; }
}

/** the code a link carries: #code=… (shared) or #demo=name (a gallery demo) */
async function fromHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('code')) {
    const text = await decode(h.get('code'));
    if (text !== null) return text;
    status.value = 'That link is damaged: showing the first example instead.';
  }
  if (h.get('demo') && sources[h.get('demo')]) { starter.value = h.get('demo'); return sources[h.get('demo')]; }
  return sources.home;
}

function onMessage(e) {
  if (!frame.value || e.source !== frame.value.contentWindow || !e.data || !e.data.mawidPlayground) return;
  logs.value = [...logs.value.slice(-99), { level: String(e.data.level), text: String(e.data.text) }];
}

onMounted(async () => {
  window.addEventListener('message', onMessage);
  const [{ EditorView, basicSetup }, { javascript }, { oneDark }, { Compartment, Prec }, { keymap }] = await Promise.all([
    import('codemirror'), import('@codemirror/lang-javascript'), import('@codemirror/theme-one-dark'), import('@codemirror/state'), import('@codemirror/view')
  ]);
  cm = { oneDark };
  themeSlot = new Compartment();
  view = new EditorView({
    parent: host.value,
    doc: await fromHash(),
    extensions: [
      basicSetup, javascript(),
      themeSlot.of(isDark.value ? oneDark : []),
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { run(); return true; } }])),
      EditorView.contentAttributes.of({ 'aria-label': 'Code. Ctrl+Enter runs it.' })
    ]
  });
  // the scroll area must be reachable by keyboard on its own (long code scrolls sideways too)
  view.scrollDOM.setAttribute('tabindex', '0');
  view.scrollDOM.setAttribute('aria-label', 'Code editor, scrollable');
  await run();
});
watch(isDark, d => { if (view) { view.dispatch({ effects: themeSlot.reconfigure(d ? cm.oneDark : []) }); run(); } });
onBeforeUnmount(() => { window.removeEventListener('message', onMessage); if (view) view.destroy(); });
</script>

<template>
  <div class="vp-raw">
    <div class="mw-play-bar">
      <button class="primary" type="button" @click="run">Run</button>
      <label>Start from
        <select :value="starter" @change="load($event.target.value)">
          <option v-for="n in demoNames" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <button type="button" @click="copyLink">Copy link</button>
      <span class="note" role="status">{{ status }}</span>
    </div>
    <div class="mw-play">
      <div ref="host" class="mw-play-editor"></div>
      <div class="mw-play-preview">
        <iframe ref="frame" title="Preview" sandbox="allow-scripts" :srcdoc="srcdoc"></iframe>
        <pre class="mw-play-console" role="log" aria-label="Console"><span v-for="(l, i) in logs" :key="i" :class="l.level">{{ l.text }}
</span></pre>
      </div>
    </div>
  </div>
</template>
