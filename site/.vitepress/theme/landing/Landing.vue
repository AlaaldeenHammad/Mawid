<!--
  Mawid home page. The page follows the library's own rules: the accent chosen in the themes section
  colours the page as well as its calendars. The code sample comes from docs/index.md (the slot).
  @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
-->
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useData, withBase } from 'vitepress';
import { data as facts } from '../../../facts.data.js';
import BrandWord from '../BrandWord.vue';
import LiveCalendar from './LiveCalendar.vue';
import { ACCENTS, tokensFor } from './accents.js';
import { DESKS, desk as deskScene, capacity as capacityScene, arabic as arabicScene, themed as themedScene, verdicts } from './scenes.js';

const REPO = 'https://github.com/AlaaldeenHammad/Mawid';
const INSTALL = 'npm install @alaaldeen.hammad/mawid';
const { isDark } = useData();

/* the accent: on the page's own custom properties, and on every calendar */
const accent = ref(0);
const look = computed(() => ({ theme: isDark.value ? 'dark' : 'light', tokens: tokensFor(accent.value, isDark.value) }));
const VARS = ['--vp-c-brand-1', '--vp-c-brand-2', '--vp-c-brand-3', '--on-accent'];
function paint() {
  const root = document.documentElement.style, a = ACCENTS[accent.value];
  VARS.forEach(v => root.removeProperty(v));
  if (accent.value === 0) return;
  const c = isDark.value ? a.dark : a.light;
  ['--vp-c-brand-1', '--vp-c-brand-2', '--vp-c-brand-3'].forEach(v => root.setProperty(v, c));
  root.setProperty('--on-accent', isDark.value ? a.onDark : '#FFFFFF');
}
watch([accent, isDark], paint);
onBeforeUnmount(() => VARS.forEach(v => document.documentElement.style.removeProperty(v)));

/* the first screen */
const deskId = ref(DESKS[0].id);
const desk = computed(() => DESKS.find(d => d.id === deskId.value));
const buildDesk = computed(() => { const d = desk.value; return (M, el, narrow) => deskScene(M, el, d, look.value, narrow); });

/* capacity: the dots set the places, the rules answer */
const places = ref(2);
const answers = shallowRef([]);
let capCal = null;
const buildCapacity = (M, el) => capacityScene(M, el, look.value, places.value);
function askAgain() { if (capCal && !capCal.isDestroyed) answers.value = verdicts(capCal); }
function capacityMade(cal) { capCal = cal; cal.on('dataChange', askAgain); cal.on('resourcesChange', askAgain); askAgain(); }
watch(places, n => { capCal?.resources.update('derm', { capacity: { perSlot: n, overbookPerDay: 2, allowOverbook: true } }); askAgain(); });

/* Arabic */
const lang = ref('ar');
const arabDigits = ref(true);
const hijri = ref(true);
const buildArabic = computed(() => { const l = lang.value; return (M, el, narrow) => arabicScene(M, el, look.value, { lang: l, digits: arabDigits.value ? 'arab' : 'latn', hijri: hijri.value }, narrow); });
let arCal = null;
watch([arabDigits, hijri], () => arCal && !arCal.isDestroyed && arCal.set({ digits: arabDigits.value ? 'arab' : 'latn', hijri: hijri.value ? 'secondary' : false }));

/* themes */
const STYLES = [['ticket-stub', 'Ticket'], ['classic-card', 'Card'], ['transit-line', 'Line'], ['patient-coin', 'Coin']];
const style = ref('ticket-stub');
let themeCal = null;
const buildThemed = (M, el, narrow) => themedScene(M, el, look.value, style.value, narrow);
watch(style, s => themeCal && !themeCal.isDestroyed && themeCal.set({ capsuleTheme: s }));

/* copy the install command */
const copied = ref('');
let timer = 0;
async function copy() {
  try { await navigator.clipboard.writeText(INSTALL); copied.value = 'Copied'; } catch { copied.value = 'Select the text to copy it'; }
  clearTimeout(timer); timer = setTimeout(() => { copied.value = ''; }, 2500);
}
const touch = ref(false);
onMounted(() => { touch.value = matchMedia('(pointer: coarse)').matches; });
</script>

<template>
  <div class="land">
    <section class="hero wrap" aria-labelledby="land-h1">
      <div class="hero-head">
        <h1 id="land-h1">JavaScript scheduler for appointments and bookings</h1>
        <div class="hero-side">
          <p>Mawid shows doctors, rooms or courts side by side and knows how many bookings each slot can take. Open source, {{ facts.js }} KB, no dependencies.</p>
          <div class="actions">
            <a class="btn btn-main" :href="withBase('/guide/getting-started.html')">Get started</a>
            <a class="btn" :href="withBase('/playground.html')">Open the playground</a>
          </div>
        </div>
      </div>
      <div class="hero-bar">
        <fieldset class="seg">
          <legend class="sr">What the calendar books</legend>
          <label v-for="d in DESKS" :key="d.id"><input v-model="deskId" type="radio" name="desk" :value="d.id"><span>{{ d.name }}</span></label>
        </fieldset>
        <p class="hint">{{ touch ? 'Press and hold an appointment, then drag it.' : 'Drag an appointment, or stretch over free time to book it.' }}</p>
      </div>
      <LiveCalendar name="desk" eager :build="buildDesk" :look="look" />
      <div class="hero-foot">
        <button type="button" class="install" @click="copy"><code>{{ INSTALL }}</code><span class="install-do">Copy</span></button>
        <span class="copied" role="status">{{ copied }}</span>
        <a :href="withBase('/gallery/' + desk.demo + '.html')">See the {{ desk.one }} example and its code</a>
      </div>
    </section>

    <section class="band">
      <div class="wrap split">
        <div class="split-text">
          <h2>Capacity in every slot</h2>
          <p>Set how many bookings a slot takes, how many overbooks a day allows, and which time is blocked. Clicks, drags and keys all get the same answer.</p>
          <fieldset class="dots">
            <legend>Places per slot</legend>
            <label v-for="n in 4" :key="n" :class="{ on: n <= places }"><input v-model="places" type="radio" name="places" :value="n"><i aria-hidden="true"></i><span class="sr">{{ n }}</span></label>
            <output aria-hidden="true">{{ places }}</output>
          </fieldset>
          <table class="asks">
            <caption class="sr">What the rules answer for one more booking</caption>
            <thead class="sr"><tr><th scope="col">Time</th><th scope="col">Answer</th></tr></thead>
            <tbody aria-live="polite"><tr v-for="a in answers" :key="a.time" :class="{ no: !a.ok }"><th scope="row">{{ a.time }}</th><td>{{ a.says }}</td></tr></tbody>
          </table>
          <p class="more"><a :href="withBase('/gallery/capacity.html')">See the capacity example and its code</a></p>
        </div>
        <LiveCalendar name="capacity" :build="buildCapacity" :look="look" @made="capacityMade" />
      </div>
    </section>

    <section class="wrap arabic">
      <div class="arabic-head">
        <div>
          <h2>Arabic, right to left, with Hijri dates</h2>
          <p>Mawid is the Arabic word for appointment. The layout, the menus and the arrow keys all mirror, and you can add your own language.</p>
        </div>
        <BrandWord part="word" />
      </div>
      <div class="controls">
        <fieldset class="seg">
          <legend class="sr">Language of the calendar</legend>
          <label><input v-model="lang" type="radio" name="lang" value="ar"><span lang="ar">العربية</span></label>
          <label><input v-model="lang" type="radio" name="lang" value="en"><span>English</span></label>
        </fieldset>
        <label class="opt"><input v-model="arabDigits" type="checkbox"><span>Arabic-Indic digits</span></label>
        <label class="opt"><input v-model="hijri" type="checkbox"><span>Hijri dates</span></label>
      </div>
      <LiveCalendar name="arabic" :build="buildArabic" :look="look" @made="c => { arCal = c; }" />
      <p class="more"><a :href="withBase('/guide/localisation.html')">Read the localisation guide</a></p>
    </section>

    <section class="tint">
      <div class="wrap split split-wide">
        <div class="split-text">
          <h2>One accent colour, light and dark</h2>
          <p>Pick a colour. This page and every calendar on it follow, because one accent sets all the tints.</p>
          <fieldset class="swatches">
            <legend>Accent</legend>
            <label v-for="(a, i) in ACCENTS" :key="a.name" :style="{ '--sw': isDark ? a.dark : a.light }"><input v-model="accent" type="radio" name="accent" :value="i"><i aria-hidden="true"></i><span>{{ a.name }}</span></label>
          </fieldset>
          <fieldset class="seg">
            <legend>Appointment style</legend>
            <label v-for="[id, text] in STYLES" :key="id"><input v-model="style" type="radio" name="style" :value="id"><span>{{ text }}</span></label>
          </fieldset>
          <label class="opt"><input v-model="isDark" type="checkbox"><span>Dark mode</span></label>
          <p class="more"><a :href="withBase('/guide/theming.html')">Read the theming guide</a></p>
        </div>
        <LiveCalendar name="themes" :build="buildThemed" :look="look" @made="c => { themeCal = c; }" />
      </div>
    </section>

    <section class="wrap code">
      <div class="code-text">
        <h2>Works with your own server</h2>
        <p>Mawid asks for the days on screen, caches them, and cancels requests for days you have left. A change shows at once and goes back if your server refuses it, with your server’s message.</p>
        <p>It is plain JavaScript with types included. Working apps show it in
          <a :href="REPO + '/tree/main/examples/frameworks/react'">React</a>, <a :href="REPO + '/tree/main/examples/frameworks/vue'">Vue</a> and <a :href="REPO + '/tree/main/examples/frameworks/angular'">Angular</a>.</p>
        <p class="more"><a :href="withBase('/guide/providers.html')">Read the provider guide</a></p>
      </div>
      <div class="vp-doc code-block"><slot /></div>
    </section>

    <section class="band">
      <div class="wrap facts">
        <h2>Facts before you choose</h2>
        <div class="facts-cols">
          <dl>
            <div><dt>Size</dt><dd>{{ facts.js }} KB of JavaScript and {{ facts.css }} KB of CSS after gzip</dd></div>
            <div><dt>Dependencies</dt><dd>None at run time</dd></div>
            <div><dt>Licence</dt><dd>Apache-2.0, also for commercial use</dd></div>
            <div><dt>Views</dt><dd>Day, work week and week, and up to 50 resources side by side for one day</dd></div>
            <div><dt>Browsers</dt><dd>Chrome and Edge 111, Firefox 114, Safari 16.4, and later</dd></div>
            <div><dt>Accessibility</dt><dd>A key for every action except dragging, and axe checks in three browsers</dd></div>
          </dl>
          <div class="missing">
            <h3>Not in version {{ facts.version }}</h3>
            <ul>
              <li>Month and agenda views, planned for 1.1</li>
              <li>Recurring events</li>
              <li>A timeline with resources as rows</li>
              <li>Conversion between time zones</li>
            </ul>
            <p>Mawid is a public beta. Version 1.0 comes after its first production pilot, and until then a minor version can break things. The <a :href="REPO + '/blob/main/CHANGELOG.md'">changelog</a> lists every break.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="wrap next">
      <h2>Next steps with Mawid</h2>
      <ul>
        <li><a :href="withBase('/guide/getting-started.html')"><strong>Getting started</strong><span>From an empty page to a calendar that books</span></a></li>
        <li><a :href="withBase('/playground.html')"><strong>Playground</strong><span>Edit the code and share it as a link</span></a></li>
        <li><a :href="withBase('/gallery/')"><strong>Gallery</strong><span>Every feature, live, with its code</span></a></li>
        <li><a :href="withBase('/guide/migration.html')"><strong>Moving from dhtmlxScheduler</strong><span>An API map, a worked port and a checklist</span></a></li>
        <li><a href="https://www.npmjs.com/package/@alaaldeen.hammad/mawid"><strong>npm</strong><span>The package, published with provenance</span></a></li>
        <li><a :href="REPO"><strong>GitHub</strong><span>The source, the roadmap and the issues</span></a></li>
      </ul>
    </section>
  </div>
</template>
