import './style.css';
import { SlowBloomApp } from './app';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('The greenhouse root is missing.');
const app = new SlowBloomApp(root);
if (import.meta.hot) import.meta.hot.dispose(() => app.dispose());
