const DEFAULTS = {
  followingFeed: true,
  blockAds: true,
  hideDms: true,
  hideReels: true,
  hideMsgButton: true,
  storiesSidebar: true,
  showTimer: true,
  hiddenThreads: [],
};
const TOGGLES = ['followingFeed', 'blockAds', 'hideDms', 'hideReels', 'hideMsgButton', 'storiesSidebar', 'showTimer'];

let threads = [];

function render() {
  const ul = document.getElementById('threads');
  ul.textContent = '';
  document.getElementById('empty').hidden = threads.length > 0;
  threads.forEach((t, i) => {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = t.name || '(sem nome)';
    if (t.id) {
      const small = document.createElement('small');
      small.textContent = ' · ' + t.id;
      label.appendChild(small);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Desocultar';
    btn.addEventListener('click', () => {
      threads.splice(i, 1);
      chrome.storage.local.set({ hiddenThreads: threads });
    });
    li.append(label, btn);
    ul.appendChild(li);
  });
}

function load() {
  chrome.storage.local.get(DEFAULTS, (cfg) => {
    TOGGLES.forEach((key) => {
      document.getElementById(key).checked = !!cfg[key];
    });
    threads = Array.isArray(cfg.hiddenThreads) ? cfg.hiddenThreads.slice() : [];
    render();
  });
}

TOGGLES.forEach((key) => {
  document.getElementById(key).addEventListener('change', (ev) => {
    chrome.storage.local.set({ [key]: ev.target.checked });
  });
});

document.getElementById('add').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const input = document.getElementById('name');
  const name = input.value.trim();
  if (!name) return;
  if (!threads.some((t) => !t.id && t.name.toLowerCase() === name.toLowerCase())) {
    threads.push({ id: '', name });
    chrome.storage.local.set({ hiddenThreads: threads });
  }
  input.value = '';
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  // O relógio salva a cada poucos segundos; isso não muda nada nesta tela.
  if (Object.keys(changes).every((k) => k === 'usage')) return;
  load();
});

load();
