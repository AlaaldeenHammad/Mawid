/**
 * Mawid site theme: VitePress's default theme, plus <MawidDemo> and <Playground>.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import DefaultTheme from 'vitepress/theme';
import MawidDemo from './MawidDemo.vue';
import Playground from './Playground.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('MawidDemo', MawidDemo);
    app.component('Playground', Playground);
  }
};
