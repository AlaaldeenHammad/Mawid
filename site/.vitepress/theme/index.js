/**
 * Mawid site theme: VitePress's default theme with Mawid's fonts and colours, plus <MawidDemo>,
 * <Playground> and the home page's <Landing>.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import DefaultTheme from 'vitepress/theme-without-fonts';
import Landing from './landing/Landing.vue';
import MawidDemo from './MawidDemo.vue';
import Playground from './Playground.vue';
import './fonts.css';
import './style.css';
import './landing/landing.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('MawidDemo', MawidDemo);
    app.component('Playground', Playground);
    app.component('Landing', Landing);
  }
};
