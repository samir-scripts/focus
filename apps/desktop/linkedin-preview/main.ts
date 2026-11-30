import '@focus/ui/tokens.css';
import { mount } from 'svelte';
import Fixture from './Fixture.svelte';

const query = new URLSearchParams(location.search);
const root = document.documentElement;
root.dataset.paletteLight = 'cobalt';
root.dataset.paletteDark = 'plum';
root.dataset.theme = query.get('mode') === 'dark' ? 'dark' : 'light';
mount(Fixture, { target: document.getElementById('app')! });
