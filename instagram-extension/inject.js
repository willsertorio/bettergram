// Roda no contexto da própria página (world: MAIN), antes do código do Instagram.
// Remove os itens marcados como anúncio das respostas de rede, antes de a página desenhá-los.
// Não faz nenhuma requisição própria: só filtra o que o Instagram já pediu.
(() => {
  'use strict';

  const hasValue = (v) => v !== null && v !== undefined && v !== false && v !== '';

  // Um item de lista é anúncio quando carrega algum dos marcadores conhecidos.
  function isAd(item) {
    if (!item || typeof item !== 'object') return false;
    const node = item.node && typeof item.node === 'object' ? item.node : null;
    const media = item.media && typeof item.media === 'object' ? item.media : null;
    const mediaOrAd = item.media_or_ad && typeof item.media_or_ad === 'object' ? item.media_or_ad : null;

    if (item.is_ad === true || hasValue(item.ad_id)) return true;
    if (node) {
      if (node.ad && typeof node.ad === 'object') return true;
      if (node.is_ad === true || hasValue(node.ad_id)) return true;
      if (node.media && typeof node.media === 'object' && hasValue(node.media.ad_id)) return true;
    }
    if (media && (media.is_ad === true || hasValue(media.ad_id))) return true;
    if (mediaOrAd && (hasValue(mediaOrAd.ad_id) || hasValue(mediaOrAd.injected) || hasValue(mediaOrAd.dr_ad_type))) return true;
    return false;
  }

  // Percorre o JSON e tira os anúncios de qualquer lista. Devolve quantos removeu.
  function stripAds(root) {
    let removed = 0;
    const stack = [root];
    while (stack.length) {
      const cur = stack.pop();
      if (Array.isArray(cur)) {
        for (let i = cur.length - 1; i >= 0; i--) {
          if (isAd(cur[i])) {
            cur.splice(i, 1);
            removed++;
          } else if (cur[i] && typeof cur[i] === 'object') {
            stack.push(cur[i]);
          }
        }
      } else if (cur && typeof cur === 'object') {
        for (const k in cur) {
          const v = cur[k];
          if (v && typeof v === 'object') stack.push(v);
        }
      }
    }
    return removed;
  }

  // Recebe o texto de uma resposta e devolve o texto filtrado (ou o mesmo texto, se nada mudou).
  // Algumas respostas trazem vários JSONs, um por linha.
  function filterText(text) {
    if (typeof text !== 'string' || text.length < 2) return text;
    const first = text.charCodeAt(0);
    if (first !== 123 /* { */ && first !== 91 /* [ */) return text;
    // Atalho: sem nenhuma menção a anúncio, não vale a pena interpretar o JSON.
    if (!/"(ad|ad_id|is_ad|media_or_ad|injected|dr_ad_type)"/.test(text)) return text;

    let changed = false;
    const lines = text.split('\n').map((line) => {
      const t = line.trim();
      if (!t || (t[0] !== '{' && t[0] !== '[')) return line;
      try {
        const data = JSON.parse(t);
        if (stripAds(data) > 0) {
          changed = true;
          return JSON.stringify(data);
        }
      } catch (e) {
        // Não era JSON válido: deixa como está.
      }
      return line;
    });
    return changed ? lines.join('\n') : text;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { isAd, stripAds, filterText };
    return;
  }
  if (typeof window === 'undefined') return;

  const enabled = () => document.documentElement.dataset.igxAds !== '0';
  const shouldFilter = (url) =>
    typeof url === 'string' && /\/graphql|\/api\/v1\//.test(url);

  // --- fetch ---
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (input, init) {
      const res = await origFetch.apply(this, arguments);
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (!enabled() || !shouldFilter(url)) return res;
        const text = await res.clone().text();
        const filtered = filterText(text);
        if (filtered === text) return res;
        return new Response(filtered, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      } catch (e) {
        return res;
      }
    };
  }

  // --- XMLHttpRequest ---
  const XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const urls = new WeakMap();
    const cache = new WeakMap();
    const origOpen = XHR.prototype.open;
    XHR.prototype.open = function (method, url) {
      urls.set(this, String(url));
      cache.delete(this);
      return origOpen.apply(this, arguments);
    };

    const patchGetter = (prop) => {
      const desc = Object.getOwnPropertyDescriptor(XHR.prototype, prop);
      if (!desc || !desc.get) return;
      Object.defineProperty(XHR.prototype, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          const value = desc.get.call(this);
          try {
            if (typeof value !== 'string' || this.readyState !== 4) return value;
            if (!enabled() || !shouldFilter(urls.get(this))) return value;
            const hit = cache.get(this);
            if (hit && hit.raw === value) return hit.out;
            const out = filterText(value);
            cache.set(this, { raw: value, out });
            return out;
          } catch (e) {
            return value;
          }
        },
      });
    };
    patchGetter('responseText');
    patchGetter('response');
  }
})();
