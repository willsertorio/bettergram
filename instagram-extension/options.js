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
const AVATAR_COLORS = ['#ff7a59', '#8a6cff', '#21b38a', '#f2a93b', '#2f7ff0'];

const $ = (id) => document.getElementById(id);
const msg = (key) => chrome.i18n.getMessage(key) || key;

// Textos da tela no idioma do Chrome (inglês por padrão, português para pt-BR e pt-PT).
document.documentElement.lang = chrome.i18n.getUILanguage();
document.querySelectorAll('[data-i18n]').forEach((el) => {
  el.textContent = msg(el.dataset.i18n);
});
for (const attr of ['title', 'placeholder', 'aria-label']) {
  document.querySelectorAll(`[data-i18n-${attr}]`).forEach((el) => {
    el.setAttribute(attr, msg(el.getAttribute(`data-i18n-${attr}`)));
  });
}
const pop = $('pop');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// No popup a janela tem a largura do cartão; aberto como aba, ele vai para o centro da página.
function isPopup() {
  try {
    return chrome.extension.getViews({ type: 'popup' }).includes(window);
  } catch (e) {
    return window.innerWidth <= 420;
  }
}
if (!isPopup()) document.documentElement.classList.add('page');

$('foot').textContent = 'v' + chrome.runtime.getManifest().version + ' · ' + msg('footTagline');

// ---------- conversas ocultas ----------

let threads = [];

function render() {
  const ul = $('threads');
  ul.textContent = '';
  $('empty').hidden = threads.length > 0;
  threads.forEach((t, i) => {
    const name = (t.name || '').trim() || msg('noName');
    const li = document.createElement('li');
    const av = document.createElement('div');
    av.className = 'av';
    av.style.background = AVATAR_COLORS[i % AVATAR_COLORS.length];
    av.textContent = (t.name || '').trim() ? [...name][0].toUpperCase() : '?';
    const label = document.createElement('span');
    label.textContent = name;
    label.title = name;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'un';
    btn.textContent = msg('show');
    btn.addEventListener('click', () => {
      threads.splice(i, 1);
      chrome.storage.local.set({ hiddenThreads: threads });
    });
    li.append(av, label, btn);
    ul.appendChild(li);
  });
}

// ---------- tempo de uso de hoje ----------

const pad2 = (n) => String(n).padStart(2, '0');
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

function renderClock(usage) {
  const seconds = usage && usage.date === todayKey() ? usage.seconds || 0 : 0;
  const mins = Math.floor(seconds / 60);
  const text = mins >= 60 ? `${Math.floor(mins / 60)} h ${pad2(mins % 60)} min` : `${mins} min`;
  $('clock').textContent = msg('today') + ' · ' + text;
}

// ---------- abertura (só na primeira vez) ----------

const brand = $('brand');
brand.textContent = '';
const letters = [...'bettergram'].map((c) => {
  const span = document.createElement('span');
  span.className = 'l';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = c;
  brand.appendChild(span);
  return span;
});

function skipIntro() {
  pop.classList.remove('intro');
}

function playIntro() {
  const late = [...pop.querySelectorAll('.clock, .card, .foot')];
  const at = (ms, fn) => setTimeout(fn, ms);
  const scale = 2.3;
  const step = 120;
  const start = 600;

  const pr = pop.getBoundingClientRect();
  const br = brand.getBoundingClientRect();
  const dx = pr.left + pr.width / 2 - (br.left + (br.width * scale) / 2);
  const dy = pr.top + pr.height / 2 - (br.top + br.height / 2);
  brand.style.transition = 'none';
  brand.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;

  // Stop motion: cada letra entra de uma vez, já um pouco torta, e fica parada.
  letters.forEach((l, i) =>
    at(start + i * step, () => {
      const y = (Math.random() * 4 - 2).toFixed(1);
      const rot = (Math.random() * 12 - 6).toFixed(1);
      l.style.transform = `translateY(${y}px) rotate(${rot}deg)`;
      l.classList.add('on');
    })
  );
  const done = start + letters.length * step;

  // Ao subir para o topo, as letras se alinham junto com o movimento.
  at(done + 650, () => {
    const ease = 'transform .9s cubic-bezier(.75, 0, .2, 1)';
    brand.style.transition = ease;
    brand.style.transform = 'none';
    letters.forEach((l) => {
      l.style.transition = ease;
      l.style.transform = '';
    });
  });

  at(done + 1250, () => {
    late.forEach((el, i) => el.style.setProperty('--d', i * 0.09 + 's'));
    pop.classList.add('reveal');
    pop.classList.remove('intro');
    const total = 700 + (late.length - 1) * 90;
    at(total, () => {
      pop.classList.remove('reveal');
      chrome.storage.local.set({ introSeen: true });
    });
  });
}

// ---------- configurações ----------

function load() {
  chrome.storage.local.get({ ...DEFAULTS, usage: null }, (cfg) => {
    TOGGLES.forEach((key) => {
      $(key).checked = !!cfg[key];
    });
    $('clock').style.visibility = cfg.showTimer ? 'visible' : 'hidden';
    renderClock(cfg.usage);
    threads = Array.isArray(cfg.hiddenThreads) ? cfg.hiddenThreads.slice() : [];
    render();
  });
}

TOGGLES.forEach((key) => {
  $(key).addEventListener('change', (ev) => {
    chrome.storage.local.set({ [key]: ev.target.checked });
  });
});

$('add').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const input = $('name');
  const name = input.value.trim();
  if (!name) return;
  if (!threads.some((t) => !t.id && (t.name || '').toLowerCase() === name.toLowerCase())) {
    threads.push({ id: '', name });
    chrome.storage.local.set({ hiddenThreads: threads });
  }
  input.value = '';
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.usage) renderClock(changes.usage.newValue);
  // O relógio salva a cada poucos segundos, e a abertura só marca que já foi vista:
  // nenhum dos dois muda o resto desta tela.
  if (Object.keys(changes).every((k) => k === 'usage' || k === 'introSeen')) return;
  load();
});

load();

chrome.storage.local.get({ introSeen: false }, ({ introSeen }) => {
  // ?abertura=1 mostra a abertura de novo.
  const replay = new URLSearchParams(location.search).has('abertura');
  if (reducedMotion || (introSeen && !replay)) skipIntro();
  else requestAnimationFrame(playIntro);
});
