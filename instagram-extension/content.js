// Roda isolado da página. Cuida de: feed "Seguindo", filtro visual de anúncios e conversas ocultas.
(() => {
  'use strict';

  const DEFAULTS = {
    followingFeed: true,
    blockAds: true,
    hideDms: true,
    hideReels: true,
    hideMsgButton: true,
    storiesSidebar: true,
    showTimer: true,
    hiddenThreads: [], // [{ id, name }]
  };
  let cfg = { ...DEFAULTS };

  const AD_LABELS = new Set([
    'sponsored', 'patrocinado', 'publicidad', 'gesponsert', 'sponsorisé', 'sponsorizzato', 'anúncio',
  ]);
  const HIDDEN_CLASS = 'igx-hidden';

  // ---------- utilidades ----------

  function hide(el, reason) {
    if (!el || el.classList.contains(HIDDEN_CLASS)) return;
    el.classList.add(HIDDEN_CLASS);
    el.dataset.igxReason = reason;
  }

  function unhideAll(reason) {
    document.querySelectorAll(`.${HIDDEN_CLASS}[data-igx-reason="${reason}"]`).forEach((el) => {
      el.classList.remove(HIDDEN_CLASS);
      delete el.dataset.igxReason;
    });
  }

  const t = (key) => {
    try {
      return chrome.i18n.getMessage(key) || key;
    } catch (e) {
      return key; // a extensão foi recarregada e esta aba ainda não
    }
  };

  const leafText = (el) => (el.childElementCount === 0 ? (el.textContent || '').trim() : '');

  // ---------- 1. feed cronológico ("Seguindo") ----------

  const FOLLOWING_URL = '/?variant=following';
  const K_LAST = 'igx-last-redirect';
  const K_BROKEN = 'igx-following-broken';

  function onAlgorithmicHome() {
    return location.pathname === '/' && !new URLSearchParams(location.search).has('variant');
  }

  function checkFollowingRedirect() {
    if (!cfg.followingFeed || !onAlgorithmicHome()) return;
    try {
      if (sessionStorage.getItem(K_BROKEN)) return;
      const last = Number(sessionStorage.getItem(K_LAST) || 0);
      // Se acabamos de redirecionar e voltamos para "/", o Instagram descartou o parâmetro:
      // desiste nesta aba para não entrar em loop.
      if (Date.now() - last < 4000) {
        sessionStorage.setItem(K_BROKEN, '1');
        console.warn('[Bettergram] O feed "Seguindo" não ficou ativo; redirecionamento desligado nesta aba.');
        return;
      }
      sessionStorage.setItem(K_LAST, String(Date.now()));
    } catch (e) {
      return;
    }
    location.replace(FOLLOWING_URL);
  }

  // Clique no logo / "Página inicial": vai direto para o feed "Seguindo".
  document.addEventListener(
    'click',
    (ev) => {
      if (!cfg.followingFeed) return;
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const a = ev.target instanceof Element ? ev.target.closest('a[href="/"]') : null;
      if (!a) return;
      try {
        if (sessionStorage.getItem(K_BROKEN)) return;
        sessionStorage.removeItem(K_LAST);
      } catch (e) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      location.assign(FOLLOWING_URL);
    },
    true
  );

  // ---------- 2. anúncios (reserva visual) ----------

  function applyAds() {
    if (!cfg.blockAds) return;
    document.querySelectorAll(`article:not(.${HIDDEN_CLASS})`).forEach((article) => {
      const labels = article.querySelectorAll('span, a');
      for (const el of labels) {
        const text = leafText(el);
        if (text && text.length < 20 && AD_LABELS.has(text.toLowerCase())) {
          hide(article, 'ad');
          return;
        }
      }
    });
  }

  // ---------- 3. conversas ocultas ----------

  const threadIdFromPath = () => {
    const m = location.pathname.match(/^\/direct\/t\/([^/]+)/);
    return m ? m[1] : null;
  };

  function rowFor(el) {
    const row =
      el.closest('[role="listitem"], a[href*="/direct/t/"]') || el.closest('[role="button"]');
    if (!row) return null;
    // Segurança: nunca esconder um bloco grande (a área da conversa, a página inteira).
    if (row.querySelector('[contenteditable="true"], textarea')) return null;
    const rect = row.getBoundingClientRect();
    if (rect.height > 160) return null;
    return row;
  }

  // Botão flutuante "Mensagens" no canto inferior direito (fora da página de mensagens).
  const MSG_LABELS = ['Messages', 'Mensagens', 'Mensajes'];
  const MSG_XPATH = '//*[' + MSG_LABELS.map((l) => `text()="${l}"`).join(' or ') + ']';

  function applyMsgButton() {
    if (!cfg.hideMsgButton || location.pathname.startsWith('/direct')) return;
    const found = document.evaluate(MSG_XPATH, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < found.snapshotLength; i++) {
      const label = found.snapshotItem(i);
      const rect = label.getBoundingClientRect();
      // Só o que está no canto inferior direito: o item "Mensagens" do menu lateral fica de fora.
      if (!rect.width || rect.left < innerWidth / 2 || rect.top < innerHeight / 2) continue;
      let box = label.closest('[role="button"]') || label;
      if (box.getBoundingClientRect().height > 120) continue;
      // Sobe pelos invólucros do mesmo tamanho, para levar junto o fundo e a sombra do botão.
      for (;;) {
        const parent = box.parentElement;
        if (!parent || parent === document.body) break;
        const b = box.getBoundingClientRect();
        const p = parent.getBoundingClientRect();
        if (p.width > b.width + 40 || p.height > b.height + 40) break;
        box = parent;
      }
      hide(box, 'msgbtn');
    }
  }

  function applyDms() {
    const onDirect = location.pathname.startsWith('/direct');
    if (onDirect && cfg.hideDms && cfg.hiddenThreads.length) {
      const names = new Set();
      for (const t of cfg.hiddenThreads) {
        if (t.id) {
          document
            .querySelectorAll(`a[href*="/direct/t/${CSS.escape(t.id)}"]`)
            .forEach((a) => hide(a.closest('[role="listitem"]') || a, 'dm'));
        }
        if (t.name) names.add(t.name.toLowerCase());
      }
      if (names.size) {
        document.querySelectorAll('span').forEach((span) => {
          const text = leafText(span);
          if (!text || !names.has(text.toLowerCase())) return;
          hide(rowFor(span), 'dm');
        });
      }
    }
    if (onDirect) updateDmButton();
    else removeDmButton();
  }

  function guessThreadName() {
    const selectors = [
      'div[role="main"] header h2',
      'div[role="main"] h2',
      'section main header h2',
      'header h2',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const text = el && (el.textContent || '').trim();
      if (text && text.length < 80) return text;
    }
    return '';
  }

  let dmButton = null;

  function removeDmButton() {
    if (dmButton) {
      dmButton.remove();
      dmButton = null;
    }
  }

  function updateDmButton() {
    const id = threadIdFromPath();
    if (!cfg.hideDms || !id) {
      removeDmButton();
      return;
    }
    if (!dmButton) {
      dmButton = document.createElement('button');
      dmButton.type = 'button';
      dmButton.className = 'igx-dm-button';
      dmButton.addEventListener('click', onDmButtonClick);
    }
    if (!dmButton.isConnected && document.body) document.body.appendChild(dmButton);
    const isHidden = cfg.hiddenThreads.some((t) => t.id === id);
    dmButton.textContent = isHidden ? t('unhideThread') : t('hideThread');
    dmButton.dataset.hidden = isHidden ? '1' : '0';
  }

  function onDmButtonClick() {
    const id = threadIdFromPath();
    if (!id) return;
    const list = cfg.hiddenThreads.slice();
    const idx = list.findIndex((t) => t.id === id);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      const name = window.prompt(
        t('threadPrompt'),
        guessThreadName()
      );
      if (name === null) return;
      list.push({ id, name: name.trim() });
    }
    chrome.storage.local.set({ hiddenThreads: list });
  }

  // ---------- 4. relógio de tempo de uso no dia ----------

  const pad2 = (n) => String(n).padStart(2, '0');
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  let usage = { date: todayKey(), seconds: 0 }; // o que está salvo
  let pending = 0; // segundos contados nesta aba e ainda não salvos
  let timerEl = null;

  function formatTime(total) {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}h ${pad2(m)}m` : `${m}m ${pad2(s)}s`;
  }

  function renderTimer() {
    if (!cfg.showTimer) {
      if (timerEl) {
        timerEl.remove();
        timerEl = null;
      }
      return;
    }
    if (!timerEl) {
      timerEl = document.createElement('div');
      timerEl.className = 'igx-timer';
      timerEl.title = t('timerTitle');
    }
    if (!timerEl.isConnected && document.body) document.body.appendChild(timerEl);
    const text = formatTime(usage.seconds + pending);
    if (timerEl.textContent !== text) timerEl.textContent = text;
  }

  function flushUsage() {
    if (!pending) return;
    const add = pending;
    pending = 0;
    usage = { date: usage.date, seconds: usage.seconds + add };
    try {
      // Lê de novo antes de somar, porque outra aba pode ter salvado nesse meio-tempo.
      chrome.storage.local.get({ usage: null }, (stored) => {
        const today = todayKey();
        let u = stored.usage;
        if (!u || u.date !== today) u = { date: today, seconds: 0 };
        u = { date: today, seconds: u.seconds + add };
        usage = u;
        chrome.storage.local.set({ usage: u });
      });
    } catch (e) {
      // A extensão foi recarregada; esta aba para de salvar até ser atualizada.
    }
  }

  function tickTimer() {
    const today = todayKey();
    if (usage.date !== today) {
      // Virou meia-noite: zera.
      usage = { date: today, seconds: 0 };
      pending = 0;
    }
    // Só conta com a aba visível e a janela em foco, então duas abas não contam em dobro.
    if (document.visibilityState === 'visible' && document.hasFocus()) pending++;
    if (pending >= 5) flushUsage();
    renderTimer();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') flushUsage();
  });
  window.addEventListener('pagehide', flushUsage);

  // ---------- 5. aba de Reels ----------

  function applyReels() {
    if (!cfg.hideReels) return;
    // Só o link de navegação "/reels/"; posts de reels (/reel/<id>/) e perfis não são afetados.
    document
      .querySelectorAll(`a[href="/reels/"]:not(.${HIDDEN_CLASS})`)
      .forEach((a) => hide(a, 'reels'));
  }

  // ---------- utilidades de busca por texto ----------

  const xpathForLabels = (labels) =>
    '//*[' + labels.map((l) => `text()="${l}"`).join(' or ') + ']';

  function findByText(xpath) {
    const snap = document.evaluate(xpath, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    const out = [];
    for (let i = 0; i < snap.snapshotLength; i++) {
      const node = snap.snapshotItem(i);
      if (node instanceof Element) out.push(node);
    }
    return out;
  }

  // Sobe pelos invólucros de tamanho parecido, para levar junto fundo, borda e espaçamento.
  function growToWrapper(box, tolerance) {
    for (;;) {
      const parent = box.parentElement;
      if (!parent || parent === document.body) return box;
      const b = box.getBoundingClientRect();
      const p = parent.getBoundingClientRect();
      if (p.width > b.width + tolerance || p.height > b.height + tolerance) return box;
      box = parent;
    }
  }

  // ---------- 6. cabeçalho "← Following" ----------

  const FOLLOWING_XPATH = xpathForLabels(['Following', 'Seguindo', 'Siguiendo']);

  function applyFollowingHeader() {
    if (!cfg.followingFeed || location.pathname !== '/' || window.scrollY > 50) return;
    if (new URLSearchParams(location.search).get('variant') !== 'following') return;
    for (const label of findByText(FOLLOWING_XPATH)) {
      const rect = label.getBoundingClientRect();
      if (!rect.width || rect.top > 160) continue;
      // O cabeçalho é o bloco pequeno que junta o texto com a seta (um svg).
      let box = label;
      for (let i = 0; i < 5 && box.parentElement && !box.querySelector('svg'); i++) {
        box = box.parentElement;
      }
      if (!box.querySelector('svg') || box.getBoundingClientRect().height > 100) continue;
      hide(growToWrapper(box, 24), 'followhdr');
    }
  }

  // ---------- 7. stories no lugar da barra lateral ----------

  const SUGGEST_XPATH = xpathForLabels(['Suggested for you', 'Sugestões para você', 'Sugerencias para ti']);
  const TRAY_URL = '/api/v1/feed/reels_tray/';
  const TRAY_KEY = 'igx-tray';
  const TRAY_TTL = 3 * 60 * 1000;
  const INVISIBLE_CLASS = 'igx-invisible';

  let tray = null; // { at, items: [{ username, name, pic, seen, close }], error }
  let trayLoading = false;
  let storiesEl = null;
  let sidebarCol = null;
  let renderedAt = 0;

  // Uma única leitura da lista de stories (a mesma que a home oficial faz), guardada por 3 minutos.
  function loadTray() {
    if (trayLoading) return;
    if (tray && Date.now() - tray.at < TRAY_TTL) return;
    try {
      const cached = JSON.parse(sessionStorage.getItem(TRAY_KEY) || 'null');
      if (cached && Array.isArray(cached.items) && Date.now() - cached.at < TRAY_TTL) {
        tray = cached;
        return;
      }
    } catch (e) {
      // cache ilegível: busca de novo
    }
    trayLoading = true;
    fetch(TRAY_URL, {
      credentials: 'include',
      headers: { 'X-IG-App-ID': '936619743392459', 'X-Requested-With': 'XMLHttpRequest' },
    })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data && data.tray) ? data.tray : [];
        const items = list
          .filter((t) => t && t.user && typeof t.user.username === 'string')
          .map((t) => ({
            username: t.user.username,
            name: typeof t.user.full_name === 'string' ? t.user.full_name : '',
            pic: typeof t.user.profile_pic_url === 'string' ? t.user.profile_pic_url : '',
            seen: !!(t.seen && t.latest_reel_media && t.seen >= t.latest_reel_media),
            close: !!t.has_besties_media,
          }));
        tray = { at: Date.now(), items };
        try {
          sessionStorage.setItem(TRAY_KEY, JSON.stringify(tray));
        } catch (e) {
          // sem cache, tudo bem
        }
      })
      .catch((err) => {
        tray = { at: Date.now(), items: [], error: String((err && err.message) || err) };
        console.warn('[Bettergram] Não consegui carregar os stories:', tray.error);
      })
      .finally(() => {
        trayLoading = false;
        schedule();
      });
  }

  function findSidebar() {
    if (sidebarCol && sidebarCol.isConnected) return sidebarCol;
    sidebarCol = null;
    for (const label of findByText(SUGGEST_XPATH)) {
      const rect = label.getBoundingClientRect();
      if (!rect.width || rect.left < innerWidth / 2) continue;
      // Sobe até o maior bloco que ainda cabe só na coluna da direita.
      let col = label;
      while (col.parentElement && col.parentElement !== document.body) {
        const p = col.parentElement.getBoundingClientRect();
        if (p.left < innerWidth / 2 || p.width > 480) break;
        col = col.parentElement;
      }
      if (col === label || col.getBoundingClientRect().height < 200) continue;
      sidebarCol = col;
      return col;
    }
    return null;
  }

  function removeStories() {
    if (storiesEl) {
      storiesEl.remove();
      storiesEl = null;
    }
    renderedAt = 0;
    sidebarCol = null;
    document.querySelectorAll('.' + INVISIBLE_CLASS).forEach((el) => el.classList.remove(INVISIBLE_CLASS));
  }

  function renderStories() {
    storiesEl.textContent = '';
    const title = document.createElement('div');
    title.className = 'igx-stories-title';
    title.textContent = t('storiesTitle');
    storiesEl.appendChild(title);

    if (tray.error || !tray.items.length) {
      const msg = document.createElement('div');
      msg.className = 'igx-stories-empty';
      msg.textContent = tray.error ? t('storiesError') : t('storiesEmpty');
      storiesEl.appendChild(msg);
      return;
    }

    for (const item of tray.items) {
      const a = document.createElement('a');
      a.className = 'igx-story';
      a.href = '/stories/' + encodeURIComponent(item.username) + '/';
      if (item.seen) a.dataset.seen = '1';
      if (item.close) a.dataset.close = '1';
      // Depois de assistir, a lista é lida de novo para atualizar quem já foi visto.
      a.addEventListener('click', () => {
        try {
          sessionStorage.removeItem(TRAY_KEY);
        } catch (e) {
          // ignora
        }
      });

      const ring = document.createElement('span');
      ring.className = 'igx-story-ring';
      if (item.pic.startsWith('https://')) {
        const img = document.createElement('img');
        img.src = item.pic;
        img.alt = '';
        img.loading = 'lazy';
        ring.appendChild(img);
      }

      const text = document.createElement('span');
      text.className = 'igx-story-text';
      const user = document.createElement('span');
      user.className = 'igx-story-user';
      user.textContent = item.username;
      text.appendChild(user);
      if (item.name) {
        const name = document.createElement('span');
        name.className = 'igx-story-name';
        name.textContent = item.name;
        text.appendChild(name);
      }

      a.append(ring, text);
      storiesEl.appendChild(a);
    }
  }

  function applyStories() {
    const col = cfg.storiesSidebar && location.pathname === '/' ? findSidebar() : null;
    if (!col) {
      removeStories();
      return;
    }
    // A coluna original fica invisível mas mantém o espaço; a lista de stories vai por cima dela.
    col.classList.add(INVISIBLE_CLASS);
    loadTray();
    if (!storiesEl) {
      storiesEl = document.createElement('div');
      storiesEl.className = 'igx-stories';
      renderedAt = 0;
    }
    if (!storiesEl.isConnected && document.body) document.body.appendChild(storiesEl);
    const rect = col.getBoundingClientRect();
    storiesEl.style.left = Math.round(rect.left) + 'px';
    storiesEl.style.width = Math.round(rect.width) + 'px';
    if (tray && renderedAt !== tray.at) {
      renderStories();
      renderedAt = tray.at;
    }
  }

  // ---------- ciclo ----------

  function applyAll() {
    document.documentElement.dataset.igxAds = cfg.blockAds ? '1' : '0';
    checkFollowingRedirect();
    applyAds();
    applyDms();
    applyMsgButton();
    applyReels();
    applyFollowingHeader();
    applyStories();
    renderTimer();
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      applyAll();
    }, 200);
  }

  function loadConfig(then) {
    chrome.storage.local.get({ ...DEFAULTS, usage: null }, (stored) => {
      const { usage: storedUsage, ...rest } = stored;
      cfg = { ...DEFAULTS, ...rest };
      if (!Array.isArray(cfg.hiddenThreads)) cfg.hiddenThreads = [];
      if (storedUsage && storedUsage.date === todayKey()) usage = storedUsage;
      then();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.usage) {
      const u = changes.usage.newValue;
      if (u && u.date === todayKey()) usage = u;
    }
    // Só o relógio mudou (outra aba salvou): não precisa refazer o resto.
    if (Object.keys(changes).every((k) => k === 'usage')) return;
    loadConfig(() => {
      unhideAll('ad');
      unhideAll('dm');
      unhideAll('reels');
      unhideAll('msgbtn');
      unhideAll('followhdr');
      applyAll();
    });
  });

  loadConfig(() => {
    applyAll();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    // O Instagram troca de página sem recarregar; isto pega mudanças de endereço sem mudança de DOM.
    setInterval(schedule, 1000);
    setInterval(tickTimer, 1000);
  });
})();
