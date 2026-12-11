import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './app.css'
import { watchSystemTheme } from './lib/theme';
import { mount } from 'svelte';
import App from './App.svelte'

watchSystemTheme();

const target = document.getElementById("app");
if (!target) throw new Error("Element with id 'app' not found");

const app = mount(App, {
  target
});

export default app;
