/**
 * Mawid site theme: VitePress's default theme with Mawid's fonts, colours and mark, plus <MawidDemo>,
 * <Playground> and the home page's <Landing>.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { h } from 'vue';
import DefaultTheme from 'vitepress/theme-without-fonts';
import BrandWord from './BrandWord.vue';
import Landing from './landing/Landing.vue';
import MawidDemo from './MawidDemo.vue';
import Playground from './Playground.vue';
import './fonts.css';
import './style.css';
import './landing/landing.css';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'nav-bar-title-before': () => h(BrandWord, { part: 'mark' }),
    'nav-bar-title-after': () => h(BrandWord, { part: 'word' })
  }),
  enhanceApp({ app }) {
    app.component('MawidDemo', MawidDemo);
    app.component('Playground', Playground);
    app.component('Landing', Landing);
  }
};
