import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './settings.css';

const $ = (id) => document.getElementById(id);
const isTauri = '__TAURI_INTERNALS__' in window;
const FIELDS = ['size', 'language', 'model', 'api_key', 'gemini_key', 'wander', 'chatter', 'perch', 'chase', 'music_dance', 'outfits', 'care', 'health', 'screen_enabled', 'autostart', 'island', 'lyrics', 'seconds', 'companion', 'watch_screen', 'summary', 'speak', 'city', 'prayer', 'prayer_remind', 'weather', 'calendar_url', 'focus_minutes'];

let current = {};

function fill(s) {
  setTimeout(() => providerUi?.(), 0);
  current = s;
  for (const r of document.querySelectorAll('input[name=character]')) r.checked = r.value === s.character;
  for (const f of FIELDS) {
    const el = $(f);
    if (el.type === 'checkbox') el.checked = !!s[f];
    else el.value = s[f] ?? '';
  }
  $('size-out').textContent = `${Math.round(s.size * 100)}%`;
}

function read() {
  const s = { ...current };
  s.character = document.querySelector('input[name=character]:checked')?.value || 'blob';
  for (const f of FIELDS) {
    const el = $(f);
    s[f] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? parseFloat(el.value) : el.type === 'number' ? Math.round(+el.value || 25) : el.value.trim();
  }
  return s;
}

$('size').addEventListener('input', () => { $('size-out').textContent = `${Math.round($('size').value * 100)}%`; });
$('show-key').addEventListener('click', () => {
  const k = $('api_key');
  k.type = k.type === 'password' ? 'text' : 'password';
  $('show-key').textContent = k.type === 'password' ? 'Ko‘rsatish' : 'Yashirish';
});
$('show-gkey').addEventListener('click', () => {
  const k = $('gemini_key');
  k.type = k.type === 'password' ? 'text' : 'password';
  $('show-gkey').textContent = k.type === 'password' ? 'Ko‘rsatish' : 'Yashirish';
});
// show only the key field of the chosen provider
function providerUi() {
  const g = $('model').value.startsWith('gemini');
  $('gemini-box').hidden = !g;
  $('claude-box').hidden = g;
}
$('model').addEventListener('change', providerUi);
setTimeout(providerUi, 0);
setTimeout(providerUi, 400);

$('save').addEventListener('click', async () => {
  try {
    if (isTauri) await invoke('save_settings', { settings: read() });
    $('status').textContent = 'Saqlandi ✓';
    setTimeout(() => { $('status').textContent = ''; }, 2000);
  } catch (e) {
    $('status').textContent = 'Xato: ' + e;
  }
});
$('close').addEventListener('click', () => { if (isTauri) getCurrentWindow().close(); });

fill(isTauri ? await invoke('get_settings') : {
  character: 'blob', size: 1, language: 'uz', model: 'gemini-flash-latest', api_key: '', gemini_key: '',
  wander: true, chatter: true, screen_enabled: true, autostart: false,
  island: true, lyrics: true, seconds: false, companion: true, watch_screen: false, summary: true, speak: false, city: 'Toshkent', prayer: true, prayer_remind: true, weather: true, calendar_url: '', focus_minutes: 25,
});
