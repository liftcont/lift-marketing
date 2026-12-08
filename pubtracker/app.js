/* ============================================
   PubTracker — Vanilla JS Application
   ============================================ */

const STORAGE_KEY = 'lift_marketing_posts_v2';
const THEME_KEY = 'lift_marketing_theme_v2';
const SUPABASE_URL = 'https://fumnwzxfniqegboctnlf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_PoQRySaHyHPEG_bcu-kxug_2Q9gbCRP';

function toDbRow(post) {
  return {
    id: post.id,
    title: post.title,
    platform: post.platform,
    status: post.status || 'ideia',
    description: post.description || '',
    scheduled_date: post.scheduledDate || '',
    published_date: post.publishedDate || '',
    category: post.category || '',
    tags: Array.isArray(post.tags) ? post.tags : [],
    link: post.link || '',
    notes: post.notes || '',
    metrics: post.metrics || {
      alcance: 0,
      engajamento: 0,
      cliques: 0,
      curtidas: 0,
      comentarios: 0,
      compartilhamentos: 0,
    },
    meta_media_id: post.metaMediaId || null,
    created_at: post.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function fromDbRow(row) {
  return {
    id: row.id,
    title: row.title,
    platform: row.platform,
    status: row.status || 'ideia',
    description: row.description || '',
    scheduledDate: row.scheduled_date || '',
    publishedDate: row.published_date || '',
    category: row.category || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    link: row.link || '',
    notes: row.notes || '',
    metrics: row.metrics || {
      alcance: 0,
      engajamento: 0,
      cliques: 0,
      curtidas: 0,
      comentarios: 0,
      compartilhamentos: 0,
    },
    metaMediaId: row.meta_media_id || null,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

async function supabaseRequest(path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase ${res.status}: ${text}`);
  }
  if (res.status === 204) return null;
  const contentType = res.headers.get('content-type') || '';
  return contentType.includes('application/json') ? res.json() : null;
}

const PLATFORMS = {
  instagram: { label: 'Instagram', color: '#d62976' },
  youtube: { label: 'YouTube', color: '#dc2626' },
  site: { label: 'Site', color: '#0d9488' },
  'google-meu-negocio': { label: 'Google Meu Negócio', color: '#1e3a8a' },
  meta: { label: 'Meta (Facebook)', color: '#1877f2' },
};

const STATUSES = {
  ideia: { label: 'Ideia', color: '#64748b' },
  rascunho: { label: 'Rascunho', color: '#d97706' },
  'em-revisao': { label: 'Em Revisão', color: '#ea580c' },
  agendado: { label: 'Agendado', color: '#1e3a8a' },
  publicado: { label: 'Publicado', color: '#16a34a' },
};

const VIEW_META = {
  dashboard: { title: 'Dashboard', subtitle: 'Visão geral das suas publicações' },
  calendar: { title: 'Calendário Editorial', subtitle: 'Clique em um dia para agendar uma publicação' },
  publications: { title: 'Publicações', subtitle: 'Organize, filtre e gerencie todos os conteúdos' },
  metrics: { title: 'Métricas', subtitle: 'Desempenho por plataforma, status e período' },
};

const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatNumber(n) {
  return new Intl.NumberFormat('pt-BR').format(Number(n) || 0);
}

function formatDateShort(iso) {
  if (!iso) return 'Sem data';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sem data';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

class PubTrackerApp {
  constructor() {
    this.posts = this.loadPosts();
    this.currentView = 'dashboard';
    this.listView = 'cards';
    this.searchQuery = '';
    this.calDate = new Date();
    this.editingId = null;
    this.deletingId = null;

    this.initTheme();
    this.bindEvents();
    this.initBookmarklet();
    this.renderAll();
    this.syncFromSupabase();
  }

  buildBookmarkletCode() {
    const fn = function () {
      function parseNum(txt) {
        if (!txt) return 0;
        var s = String(txt).trim().toLowerCase();
        if (!s || s === '-' || s === '--' || s === '—') return 0;
        var mult = 1;
        if (s.indexOf('milh') !== -1 || /\bmi\b/.test(s) || /m$/.test(s)) mult = 1000000;
        else if (s.indexOf('mil') !== -1 || /k$/.test(s)) mult = 1000;
        var clean = s.replace(/[^\d.,]/g, '');
        if (!clean) return 0;
        if (mult > 1) {
          clean = clean.replace(',', '.');
          return Math.round((parseFloat(clean) || 0) * mult);
        }
        clean = clean.replace(/\./g, '').replace(',', '.');
        return Math.round(parseFloat(clean) || 0);
      }

      var headers = Array.prototype.slice.call(document.querySelectorAll('[role="columnheader"], th')).map(function (h) {
        return (h.innerText || '').trim().toLowerCase();
      });

      var rows = Array.prototype.slice.call(document.querySelectorAll('[role="row"], tbody tr'));
      var posts = [];
      var seen = {};

      rows.forEach(function (row, idx) {
        if (row.querySelector('[role="columnheader"], th')) return;
        var cells = Array.prototype.slice.call(row.querySelectorAll('[role="gridcell"], [role="cell"], td'));
        if (cells.length < 2) return;

        var rowText = (row.innerText || '').trim();
        if (!rowText) return;

        var links = Array.prototype.slice.call(row.querySelectorAll('a[href]')).map(function (a) { return a.href; });
        var postLink = links.find(function (u) {
          return /instagram\.com\/(p|reel|tv)\//i.test(u) || /facebook\.com\/.*(posts|videos|reel|permalink|photo)/i.test(u) || /fb\.watch/i.test(u);
        }) || '';

        var htmlHint = (row.innerHTML || '').toLowerCase();
        var isIg = /instagram\.com/i.test(postLink) || /instagram/.test(htmlHint) || /instagram/i.test(rowText);
        var platform = isIg ? 'instagram' : 'meta';

        var lines = (cells[0].innerText || rowText)
          .split(/\r?\n/)
          .map(function (l) { return l.trim(); })
          .filter(function (l) {
            return l &&
              !/^\d{1,2}:\d{2}$/.test(l) &&
              !/^(criativo de alta qualidade|publicado|published|ver insights|view insights|impulsionar|turbinar|boost|abrir|open|reel|reels|post|foto|v[ií]deo|video|carrossel|carousel|story|stories|liftcontabilidade)$/i.test(l);
          });
        var rawCaption = lines
          .join(' ')
          .replace(/^(?:\d{1,2}:\d{2}\s+)+/, '')
          .replace(/(?:criativo de alta qualidade\s*)+/gi, '')
          .replace(/\s+(?:reel|post)\s+[a-z0-9._]+\s+(?:turbinar|impulsionar|abrir).*$/i, '')
          .replace(/\s+(?:turbinar|impulsionar|abrir(?:\s+publica[çc][ãa]o)?)$/i, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        if (!rawCaption || rawCaption.length < 2) return;

        var title = rawCaption.length > 90 ? rawCaption.slice(0, 87) + '…' : rawCaption;
        var metrics = { alcance: 0, engajamento: 0, cliques: 0, curtidas: 0, comentarios: 0, compartilhamentos: 0 };
        var numericVals = [];

        cells.forEach(function (cell, cIdx) {
          var h = headers[cIdx] || '';
          var txt = (cell.innerText || '').trim();
          var val = parseNum(txt);
          if (cIdx > 0 && /^[\d.,\s]+(mil|mi|k|m)?$/i.test(txt)) numericVals.push(val);
          if (/alcance|reach/.test(h)) metrics.alcance = Math.max(metrics.alcance, val);
          else if (/engaj|interac|engage/.test(h)) metrics.engajamento = Math.max(metrics.engajamento, val);
          else if (/rea[cç]|curtid|like/.test(h)) metrics.curtidas = Math.max(metrics.curtidas, val);
          else if (/coment|comment/.test(h)) metrics.comentarios = Math.max(metrics.comentarios, val);
          else if (/compart|share/.test(h)) metrics.compartilhamentos = Math.max(metrics.compartilhamentos, val);
          else if (/cliqu|click/.test(h)) metrics.cliques = Math.max(metrics.cliques, val);
        });

        if (!metrics.alcance && !metrics.curtidas && numericVals.length) {
          metrics.alcance = numericVals[0] || 0;
          metrics.engajamento = numericVals[1] || 0;
          metrics.curtidas = numericVals[2] || 0;
          metrics.comentarios = numericVals[3] || 0;
          metrics.compartilhamentos = numericVals[4] || 0;
        }
        if (!metrics.engajamento) {
          metrics.engajamento = metrics.curtidas + metrics.comentarios + metrics.compartilhamentos;
        }

        var key = postLink || (platform + ':' + title);
        if (seen[key]) return;
        seen[key] = true;

        posts.push({
          id: 'meta_' + Date.now() + '_' + idx,
          title: title,
          platform: platform,
          status: 'publicado',
          description: rawCaption,
          scheduledDate: '',
          publishedDate: '',
          category: '',
          tags: [],
          link: postLink,
          notes: 'Capturado do Meta Business Suite',
          metrics: metrics,
          createdAt: new Date().toISOString(),
        });
      });

      var json = JSON.stringify(posts, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).catch(function () {});
      }

      var old = document.getElementById('lm-meta-box');
      if (old) old.remove();

      var box = document.createElement('div');
      box.id = 'lm-meta-box';
      box.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:999999;background:#181a1f;color:#f2f2ef;padding:16px;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.45);font-family:system-ui,sans-serif;max-width:340px;border:1px solid #353945;';

      var h = document.createElement('div');
      h.style.cssText = 'font-weight:700;font-size:14px;margin-bottom:6px;';
      h.textContent = 'Lift Marketing: ' + posts.length + ' posts capturados';
      box.appendChild(h);

      var p = document.createElement('div');
      p.style.cssText = 'font-size:12px;color:#9fa3ad;margin-bottom:12px;';
      p.textContent = posts.length
        ? 'JSON copiado! Cole no Lift Marketing ou baixe o arquivo.'
        : 'Nenhum post encontrado na tabela visível. Role a lista e tente novamente.';
      box.appendChild(p);

      var rowBtns = document.createElement('div');
      rowBtns.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

      var btnCopy = document.createElement('button');
      btnCopy.textContent = 'Copiar JSON';
      btnCopy.style.cssText = 'background:#1e3a8a;color:#fff;border:none;border-radius:6px;padding:7px 11px;font-size:12px;cursor:pointer;font-weight:600;';
      btnCopy.onclick = function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(json);
          btnCopy.textContent = 'Copiado!';
        }
      };

      var btnDl = document.createElement('button');
      btnDl.textContent = 'Baixar .json';
      btnDl.style.cssText = 'background:#262932;color:#fff;border:1px solid #353945;border-radius:6px;padding:7px 11px;font-size:12px;cursor:pointer;';
      btnDl.onclick = function () {
        var b = new Blob([json], { type: 'application/json' });
        var u = URL.createObjectURL(b);
        var a = document.createElement('a');
        a.href = u;
        a.download = 'lift-marketing-meta.json';
        a.click();
        URL.revokeObjectURL(u);
      };

      var btnClose = document.createElement('button');
      btnClose.textContent = 'Fechar';
      btnClose.style.cssText = 'background:transparent;color:#9fa3ad;border:none;padding:7px 8px;font-size:12px;cursor:pointer;';
      btnClose.onclick = function () { box.remove(); };

      rowBtns.appendChild(btnCopy);
      rowBtns.appendChild(btnDl);
      rowBtns.appendChild(btnClose);
      box.appendChild(rowBtns);
      document.body.appendChild(box);
    };

    return `javascript:(${fn.toString()})();`;
  }

  initBookmarklet() {
    const code = this.buildBookmarkletCode();
    const link = document.getElementById('bookmarklet-link');
    if (link) link.setAttribute('href', code);
  }

  openMetaImportModal() {
    document.getElementById('meta-json-input').value = '';
    const overlay = document.getElementById('meta-import-overlay');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  }

  closeMetaImportModal() {
    const overlay = document.getElementById('meta-import-overlay');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  async importMetaJson(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawText || '').trim());
      if (!Array.isArray(parsed)) throw new Error('O JSON precisa ser uma lista de publicações.');
    } catch {
      this.toast('JSON inválido. Cole exatamente o conteúdo gerado pelo bookmarklet.');
      return;
    }

    if (!parsed.length) {
      this.toast('Nenhuma publicação encontrada no JSON.');
      return;
    }

    const byKey = new Map();
    for (const p of this.posts) {
      const k = p.link || `${p.platform}:${p.title}`;
      byKey.set(k, p);
    }

    const upserted = [];
    for (const item of parsed) {
      if (!item || !item.title) continue;
      const key = item.link || `${item.platform || 'instagram'}:${item.title}`;
      const existing = byKey.get(key);
      const merged = existing
        ? {
            ...existing,
            metrics: item.metrics || existing.metrics,
            link: item.link || existing.link,
            description: item.description || existing.description,
          }
        : {
            id: item.id || `meta_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            title: item.title,
            platform: item.platform || 'instagram',
            status: item.status || 'publicado',
            description: item.description || '',
            scheduledDate: item.scheduledDate || '',
            publishedDate: item.publishedDate || '',
            category: item.category || '',
            tags: Array.isArray(item.tags) ? item.tags : [],
            link: item.link || '',
            notes: item.notes || '',
            metrics: item.metrics || { alcance: 0, engajamento: 0, cliques: 0, curtidas: 0, comentarios: 0, compartilhamentos: 0 },
            metaMediaId: item.metaMediaId || null,
            createdAt: item.createdAt || new Date().toISOString(),
          };

      byKey.set(key, merged);
      upserted.push(merged);
    }

    this.posts = Array.from(byKey.values());
    this.savePosts();
    this.renderAll();
    this.closeMetaImportModal();
    this.toast(`${upserted.length} publicações importadas da Meta!`);

    if (upserted.length > 0) {
      this.upsertPostsToSupabase(upserted).catch((err) => {
        console.error('Erro ao salvar importação da Meta no Supabase:', err);
        this.toast('Importado localmente, mas falhou ao enviar para o Supabase.');
      });
    }
  }

  async syncFromSupabase() {
    try {
      const rows = await supabaseRequest('posts?select=*&order=created_at.desc');
      if (Array.isArray(rows)) {
        this.posts = rows.map(fromDbRow);
        this.savePosts();
        this.renderAll();
      }
    } catch (err) {
      console.error('Erro ao carregar do Supabase:', err);
      this.toast('Não foi possível sincronizar com o Supabase.');
    }
  }

  async upsertPostsToSupabase(posts) {
    const payload = posts.map(toDbRow);
    return supabaseRequest('posts?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(payload),
    });
  }

  async deletePostFromSupabase(postId) {
    return supabaseRequest(`posts?id=eq.${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
  }

  loadPosts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  savePosts() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.posts));
  }

  initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    const icon = document.getElementById('theme-icon');
    if (icon) icon.textContent = saved === 'dark' ? 'light_mode' : 'dark_mode';
  }

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
    document.getElementById('theme-icon').textContent = next === 'dark' ? 'light_mode' : 'dark_mode';
  }

  bindEvents() {
    // Navigation
    document.querySelectorAll('[data-view]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.switchView(el.dataset.view);
        this.closeSidebar();
      });
    });

    // Mobile sidebar
    document.getElementById('btn-sidebar-toggle').addEventListener('click', () => this.openSidebar());
    document.getElementById('btn-sidebar-close').addEventListener('click', () => this.closeSidebar());
    document.getElementById('sidebar-backdrop').addEventListener('click', () => this.closeSidebar());

    // New post buttons
    document.getElementById('btn-new-post').addEventListener('click', () => this.openModal());
    document.getElementById('btn-new-post-sidebar').addEventListener('click', () => {
      this.closeSidebar();
      this.openModal();
    });

    // Search
    document.getElementById('search-input').addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      if (this.currentView !== 'publications' && this.searchQuery) {
        this.switchView('publications');
      } else {
        this.renderPublications();
      }
    });

    // Calendar controls
    document.getElementById('cal-prev').addEventListener('click', () => {
      this.calDate = new Date(this.calDate.getFullYear(), this.calDate.getMonth() - 1, 1);
      this.renderCalendar();
    });
    document.getElementById('cal-next').addEventListener('click', () => {
      this.calDate = new Date(this.calDate.getFullYear(), this.calDate.getMonth() + 1, 1);
      this.renderCalendar();
    });
    document.getElementById('cal-today').addEventListener('click', () => {
      this.calDate = new Date();
      this.renderCalendar();
    });

    // Filters
    ['filter-platform', 'filter-status', 'filter-category', 'filter-sort'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => this.renderPublications());
    });
    document.getElementById('btn-clear-filters').addEventListener('click', () => {
      document.getElementById('filter-platform').value = 'all';
      document.getElementById('filter-status').value = 'all';
      document.getElementById('filter-category').value = 'all';
      document.getElementById('filter-sort').value = 'newest';
      document.getElementById('search-input').value = '';
      this.searchQuery = '';
      this.renderPublications();
    });

    // Cards / Table toggle
    document.querySelectorAll('[data-list-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.listView = btn.dataset.listView;
        document.querySelectorAll('[data-list-view]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderPublications();
      });
    });

    // Metrics period
    document.getElementById('metrics-period').addEventListener('change', () => this.renderMetrics());

    // Post modal
    document.getElementById('modal-close').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-cancel').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'modal-overlay') this.closeModal();
    });
    document.getElementById('post-status').addEventListener('change', (e) => {
      document.getElementById('metrics-fieldset').hidden = e.target.value !== 'publicado';
    });
    document.getElementById('post-form').addEventListener('submit', (e) => this.handleFormSubmit(e));

    // Summary modal
    document.getElementById('summary-close').addEventListener('click', () => this.closeSummaryModal());
    document.getElementById('summary-footer-close').addEventListener('click', () => this.closeSummaryModal());
    document.getElementById('summary-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'summary-overlay') this.closeSummaryModal();
    });

    // Delete modal
    document.getElementById('delete-close').addEventListener('click', () => this.closeDeleteModal());
    document.getElementById('delete-cancel').addEventListener('click', () => this.closeDeleteModal());
    document.getElementById('delete-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'delete-overlay') this.closeDeleteModal();
    });
    document.getElementById('delete-confirm').addEventListener('click', () => this.confirmDelete());

    // Theme / Export / Import
    document.getElementById('btn-theme').addEventListener('click', () => this.toggleTheme());
    document.getElementById('btn-export').addEventListener('click', () => this.exportData());
    document.getElementById('btn-import').addEventListener('click', () => document.getElementById('file-import').click());
    document.getElementById('file-import').addEventListener('change', (e) => this.importData(e));
    // Meta Bookmarklet Import
    document.getElementById('btn-meta-action').addEventListener('click', () => this.openMetaImportModal());
    document.getElementById('meta-import-close').addEventListener('click', () => this.closeMetaImportModal());
    document.getElementById('meta-import-cancel').addEventListener('click', () => this.closeMetaImportModal());
    document.getElementById('meta-import-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'meta-import-overlay') this.closeMetaImportModal();
    });
    document.getElementById('btn-copy-bookmarklet').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.buildBookmarkletCode());
        this.toast('Código do bookmarklet copiado!');
      } catch {
        this.toast('Arraste o botão "Capturar Meta" para a barra de favoritos.');
      }
    });
    document.getElementById('btn-meta-import-submit').addEventListener('click', () => {
      this.importMetaJson(document.getElementById('meta-json-input').value);
    });
    document.getElementById('btn-meta-file').addEventListener('click', () => {
      document.getElementById('meta-file-input').click();
    });
    document.getElementById('meta-file-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        this.importMetaJson(String(reader.result || ''));
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // Escape closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeModal();
        this.closeSummaryModal();
        this.closeDeleteModal();
        this.closeMetaImportModal();
        this.closeSidebar();
      }
    });
  }

  openSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.add('open');
  }

  closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');
  }

  switchView(view) {
    if (!VIEW_META[view]) return;
    this.currentView = view;
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach((section) => {
      section.classList.toggle('active', section.id === `view-${view}`);
    });
    document.getElementById('page-title').textContent = VIEW_META[view].title;
    document.getElementById('page-subtitle').textContent = VIEW_META[view].subtitle;
    this.renderCurrentView();
  }

  renderAll() {
    this.updateSidebarBadges();
    this.updateCategoryOptions();
    this.renderCurrentView();
  }

  renderCurrentView() {
    if (this.currentView === 'dashboard') this.renderDashboard();
    if (this.currentView === 'calendar') this.renderCalendar();
    if (this.currentView === 'publications') this.renderPublications();
    if (this.currentView === 'metrics') this.renderMetrics();
  }

  updateSidebarBadges() {
    const scheduled = this.posts.filter((p) => p.status === 'agendado').length;
    document.getElementById('badge-scheduled').textContent = scheduled;
    document.getElementById('badge-total').textContent = this.posts.length;
  }

  updateCategoryOptions() {
    const categories = [...new Set(this.posts.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const select = document.getElementById('filter-category');
    const currentVal = select.value;
    select.innerHTML = '<option value="all">Todas</option>' +
      categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    select.value = categories.includes(currentVal) ? currentVal : 'all';

    document.getElementById('category-list').innerHTML =
      categories.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('');
  }

  /* ===== DASHBOARD ===== */
  renderDashboard() {
    const total = this.posts.length;
    const published = this.posts.filter((p) => p.status === 'publicado').length;
    const scheduled = this.posts.filter((p) => p.status === 'agendado').length;
    const totalReach = this.posts.reduce((sum, p) => sum + (Number(p.metrics?.alcance) || 0), 0);

    document.getElementById('stats-grid').innerHTML = [
      { label: 'Total de Publicações', value: formatNumber(total), sub: `${total - published} em andamento`, icon: 'article', color: '#1e3a8a' },
      { label: 'Publicadas', value: formatNumber(published), sub: total ? `${Math.round((published / total) * 100)}% do total` : '0% do total', icon: 'check_circle', color: '#16a34a' },
      { label: 'Agendadas', value: formatNumber(scheduled), sub: 'Prontas para sair', icon: 'schedule', color: '#d97706' },
      { label: 'Alcance Acumulado', value: formatNumber(totalReach), sub: 'Soma das publicadas', icon: 'visibility', color: '#0d9488' },
    ].map((s) => `
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${s.label}</span>
          <span class="stat-icon" style="background:${s.color}">
            <span class="material-symbols-outlined">${s.icon}</span>
          </span>
        </div>
        <div class="stat-value">${s.value}</div>
        <div class="stat-sub">${s.sub}</div>
      </div>
    `).join('');

    // Upcoming
    const now = new Date();
    const upcoming = this.posts
      .filter((p) => p.scheduledDate && p.status !== 'publicado' && new Date(p.scheduledDate) >= now)
      .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate))
      .slice(0, 5);

    document.getElementById('upcoming-posts').innerHTML = upcoming.length
      ? upcoming.map((p) => this.renderPostRow(p, p.scheduledDate)).join('')
      : this.renderEmpty('calendar_today', 'Nenhuma publicação agendada', 'Agende conteúdos para vê-los aqui.');

    // Recent
    const recent = [...this.posts]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    document.getElementById('recent-posts').innerHTML = recent.length
      ? recent.map((p) => this.renderPostRow(p, p.publishedDate || p.scheduledDate || p.createdAt)).join('')
      : this.renderEmpty('inbox', 'Sem publicações ainda', 'Crie sua primeira publicação para começar.');

    document.querySelectorAll('#view-dashboard .post-row').forEach((row) => {
      row.addEventListener('click', () => this.openModal(row.dataset.id));
    });

    this.renderActivityChart();
  }

  renderPostRow(post, dateStr) {
    const platform = PLATFORMS[post.platform] || { label: post.platform, color: '#64748b' };
    const status = STATUSES[post.status] || { label: post.status, color: '#64748b' };
    return `
      <div class="post-row" data-id="${escapeHtml(post.id)}">
        <span class="platform-dot" style="background:${platform.color}" title="${escapeHtml(platform.label)}"></span>
        <div class="post-row-info">
          <div class="post-row-title">${escapeHtml(post.title)}</div>
          <div class="post-row-meta">${escapeHtml(platform.label)} · ${escapeHtml(formatDateShort(dateStr))}</div>
        </div>
        <span class="badge badge-solid" style="background:${status.color}">${escapeHtml(status.label)}</span>
      </div>
    `;
  }

  renderActivityChart() {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const count = this.posts.filter((p) => {
        const ref = p.publishedDate || p.scheduledDate || p.createdAt;
        return ref && ref.slice(0, 10) === key;
      }).length;
      days.push({ label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), count });
    }

    const max = Math.max(1, ...days.map((d) => d.count));
    const sum = days.reduce((acc, d) => acc + d.count, 0);
    document.getElementById('activity-total').textContent = `${sum} ${sum === 1 ? 'item' : 'itens'} no período`;

    document.getElementById('activity-chart').innerHTML = days.map((d) => {
      const pct = d.count ? Math.max(14, Math.round((d.count / max) * 100)) : 4;
      return `
        <div class="bar-col">
          <div class="bar-fill ${d.count === 0 ? 'empty' : ''}" style="height:${pct}%"></div>
          <span class="bar-tooltip">${d.label}: ${d.count}</span>
        </div>
      `;
    }).join('');
  }

  /* ===== CALENDAR ===== */
  renderCalendar() {
    const year = this.calDate.getFullYear();
    const month = this.calDate.getMonth();
    document.getElementById('cal-month-year').textContent = `${MONTHS_PT[month]} ${year}`;

    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const startDate = new Date(year, month, 1 - startOffset);
    const todayKey = new Date().toISOString().slice(0, 10);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayPosts = this.posts.filter((p) => {
        const ref = p.scheduledDate || p.publishedDate;
        return ref && ref.slice(0, 10) === key;
      });

      const eventsHtml = dayPosts.map((p) => {
        const color = PLATFORMS[p.platform]?.color || '#1e3a8a';
        return `<div class="cal-event" data-post-id="${escapeHtml(p.id)}" style="background:${color}" title="${escapeHtml(p.title)}">${escapeHtml(p.title)}</div>`;
      }).join('');

      cells.push(`
        <div class="cal-day ${d.getMonth() !== month ? 'other-month' : ''} ${key === todayKey ? 'today' : ''}" data-date="${key}">
          <div class="cal-day-head">
            <span class="cal-day-num">${d.getDate()}</span>
          </div>
          <div class="cal-events">${eventsHtml}</div>
        </div>
      `);
    }

    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = cells.join('');

    grid.querySelectorAll('.cal-event').forEach((ev) => {
      ev.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openModal(ev.dataset.postId);
      });
    });

    grid.querySelectorAll('.cal-day').forEach((cell) => {
      cell.addEventListener('click', () => {
        this.openModal(null, `${cell.dataset.date}T10:00`);
      });
    });
  }

  /* ===== PUBLICATIONS ===== */
  getFilteredPosts() {
    const platform = document.getElementById('filter-platform').value;
    const status = document.getElementById('filter-status').value;
    const category = document.getElementById('filter-category').value;
    const sort = document.getElementById('filter-sort').value;

    const hasActiveFilter = platform !== 'all' || status !== 'all' || category !== 'all' || Boolean(this.searchQuery);
    document.getElementById('btn-clear-filters').hidden = !hasActiveFilter;

    const filtered = this.posts.filter((p) => {
      if (platform !== 'all' && p.platform !== platform) return false;
      if (status !== 'all' && p.status !== status) return false;
      if (category !== 'all' && p.category !== category) return false;
      if (this.searchQuery) {
        const haystack = [p.title, p.description, p.category, ...(p.tags || [])].join(' ').toLowerCase();
        if (!haystack.includes(this.searchQuery)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === 'scheduled') return new Date(a.scheduledDate || '9999') - new Date(b.scheduledDate || '9999');
      if (sort === 'title') return a.title.localeCompare(b.title, 'pt-BR');
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  renderPublications() {
    const list = this.getFilteredPosts();
    const container = document.getElementById('publications-container');
    document.getElementById('publications-meta').textContent =
      `${list.length} ${list.length === 1 ? 'publicação encontrada' : 'publicações encontradas'}`;

    if (!list.length) {
      container.innerHTML = this.renderEmpty('search_off', 'Nenhuma publicação encontrada', 'Ajuste os filtros ou crie uma nova publicação.');
      return;
    }

    if (this.listView === 'cards') {
      container.innerHTML = `<div class="publications-cards">${list.map((p) => this.renderPubCard(p)).join('')}</div>`;
    } else {
      container.innerHTML = `
        <div class="table-wrap">
          <table class="publications-table">
            <thead>
              <tr>
                <th>Título</th>
                <th>Plataforma</th>
                <th>Status</th>
                <th>Categoria</th>
                <th>Data</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>${list.map((p) => this.renderPubTableRow(p)).join('')}</tbody>
          </table>
        </div>
      `;
    }

    container.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openModal(btn.dataset.edit);
      });
    });
    container.querySelectorAll('[data-delete]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openDeleteModal(btn.dataset.delete);
      });
    });
    container.querySelectorAll('.pub-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button, a, .badge')) return;
        this.openSummaryModal(card.dataset.id);
      });
    });
    container.querySelectorAll('.publications-table tbody tr[data-id]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button, a, .badge')) return;
        this.openSummaryModal(row.dataset.id);
      });
    });
  }

  renderPubCard(p) {
    const plat = PLATFORMS[p.platform] || { label: p.platform, color: '#64748b' };
    const stat = STATUSES[p.status] || { label: p.status, color: '#64748b' };
    const dateLabel = p.status === 'publicado' ? 'Publicado' : 'Agendado';
    return `
      <article class="pub-card" data-id="${escapeHtml(p.id)}">
        <div class="pub-card-stripe" style="background:${plat.color}"></div>
        <div class="pub-card-body">
          <div class="pub-card-main">
            <div class="pub-card-top">
              <h3 class="pub-card-title">${escapeHtml(p.title)}</h3>
              <div class="pub-card-meta">
                <span class="badge badge-solid" style="background:${plat.color}">${escapeHtml(plat.label)}</span>
                <span class="badge badge-solid" style="background:${stat.color}">${escapeHtml(stat.label)}</span>
                ${p.category ? `<span class="badge badge-outline">${escapeHtml(p.category)}</span>` : ''}
              </div>
            </div>
            ${p.description ? `<p class="pub-card-desc">${escapeHtml(p.description)}</p>` : ''}
          </div>
          <div class="pub-card-side">
            <div class="pub-card-info">
              <span class="pub-card-date" title="${dateLabel}">
                <span class="material-symbols-outlined">schedule</span>
                ${escapeHtml(formatDateShort(p.publishedDate || p.scheduledDate))}
              </span>
              ${p.status === 'publicado' ? `
                <span class="pub-card-reach" title="Alcance total">
                  <span class="material-symbols-outlined">visibility</span>
                  ${formatNumber(p.metrics?.alcance)}
                </span>` : ''}
            </div>
            <div class="pub-card-actions">
              <button type="button" class="btn-icon" data-edit="${escapeHtml(p.id)}" title="Editar" aria-label="Editar">
                <span class="material-symbols-outlined">edit</span>
              </button>
              <button type="button" class="btn-icon" data-delete="${escapeHtml(p.id)}" title="Excluir" aria-label="Excluir">
                <span class="material-symbols-outlined">delete</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  renderPubTableRow(p) {
    const plat = PLATFORMS[p.platform] || { label: p.platform, color: '#64748b' };
    const stat = STATUSES[p.status] || { label: p.status, color: '#64748b' };
    return `
      <tr data-id="${escapeHtml(p.id)}">
        <td><strong>${escapeHtml(p.title)}</strong></td>
        <td><span class="badge badge-solid" style="background:${plat.color}">${escapeHtml(plat.label)}</span></td>
        <td><span class="badge badge-solid" style="background:${stat.color}">${escapeHtml(stat.label)}</span></td>
        <td>${escapeHtml(p.category || '—')}</td>
        <td>${escapeHtml(formatDateShort(p.publishedDate || p.scheduledDate))}</td>
        <td>
          <button type="button" class="btn-icon" data-edit="${escapeHtml(p.id)}" title="Editar" aria-label="Editar">
            <span class="material-symbols-outlined">edit</span>
          </button>
          <button type="button" class="btn-icon" data-delete="${escapeHtml(p.id)}" title="Excluir" aria-label="Excluir">
            <span class="material-symbols-outlined">delete</span>
          </button>
        </td>
      </tr>
    `;
  }

  /* ===== METRICS ===== */
  renderMetrics() {
    const period = document.getElementById('metrics-period').value;
    const now = Date.now();
    const filtered = period === 'all'
      ? this.posts
      : this.posts.filter((p) => {
          const ref = new Date(p.publishedDate || p.scheduledDate || p.createdAt).getTime();
          return !Number.isNaN(ref) && (now - ref) <= Number(period) * 86400000;
        });

    const reach = filtered.reduce((s, p) => s + (Number(p.metrics?.alcance) || 0), 0);
    const engagement = filtered.reduce((s, p) => s + (Number(p.metrics?.engajamento) || 0), 0);
    const clicks = filtered.reduce((s, p) => s + (Number(p.metrics?.cliques) || 0), 0);
    const rate = reach > 0 ? ((engagement / reach) * 100).toFixed(1) : '0.0';

    document.getElementById('metrics-stats').innerHTML = [
      { label: 'Alcance Total', value: formatNumber(reach), sub: `${filtered.length} publicações no período`, icon: 'visibility', color: '#1e3a8a' },
      { label: 'Engajamento', value: formatNumber(engagement), sub: 'Interações registradas', icon: 'favorite', color: '#d62976' },
      { label: 'Taxa de Engajamento', value: `${rate}%`, sub: 'Engajamento / alcance', icon: 'trending_up', color: '#16a34a' },
      { label: 'Cliques', value: formatNumber(clicks), sub: 'Acessos em links', icon: 'ads_click', color: '#d97706' },
    ].map((s) => `
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${s.label}</span>
          <span class="stat-icon" style="background:${s.color}">
            <span class="material-symbols-outlined">${s.icon}</span>
          </span>
        </div>
        <div class="stat-value">${s.value}</div>
        <div class="stat-sub">${s.sub}</div>
      </div>
    `).join('');

    this.renderDonut(
      'chart-platform',
      Object.entries(PLATFORMS).map(([key, cfg]) => ({
        label: cfg.label,
        color: cfg.color,
        value: filtered.filter((p) => p.platform === key).length,
      }))
    );

    this.renderDonut(
      'chart-status',
      Object.entries(STATUSES).map(([key, cfg]) => ({
        label: cfg.label,
        color: cfg.color,
        value: filtered.filter((p) => p.status === key).length,
      }))
    );

    // Monthly counts (last 6 months)
    const monthly = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const count = filtered.filter((p) => {
        const ref = p.publishedDate || p.scheduledDate || p.createdAt;
        return ref && ref.slice(0, 7) === key;
      }).length;
      monthly.push({ label: `${MONTHS_PT[d.getMonth()].slice(0, 3)}/${String(d.getFullYear()).slice(2)}`, value: count, color: '#1e3a8a' });
    }
    this.renderHorizontalBars('chart-monthly', monthly);

    // Engagement by platform
    this.renderHorizontalBars(
      'chart-engagement',
      Object.entries(PLATFORMS).map(([key, cfg]) => ({
        label: cfg.label,
        color: cfg.color,
        value: filtered.filter((p) => p.platform === key).reduce((s, p) => s + (Number(p.metrics?.engajamento) || 0), 0),
      }))
    );
  }

  renderDonut(containerId, items) {
    const el = document.getElementById(containerId);
    const total = items.reduce((s, i) => s + i.value, 0);
    if (!total) {
      el.innerHTML = this.renderEmpty('donut_large', 'Sem dados no período', 'Adicione publicações para ver a distribuição.');
      return;
    }

    const r = 46;
    const c = 2 * Math.PI * r;
    let offset = 0;
    const segments = items.filter((i) => i.value > 0).map((item) => {
      const dash = (item.value / total) * c;
      const seg = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${item.color}" stroke-width="16" stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)" />`;
      offset += dash;
      return seg;
    }).join('');

    const legend = items.map((i) => `
      <div class="donut-legend-item">
        <span class="donut-swatch" style="background:${i.color}"></span>
        <span class="donut-label">${escapeHtml(i.label)}</span>
        <span class="donut-val">${i.value}</span>
      </div>
    `).join('');

    el.innerHTML = `
      <div class="donut-chart">
        <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
          ${segments}
          <text x="60" y="64" text-anchor="middle" fill="currentColor" font-size="18" font-weight="700">${total}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  renderHorizontalBars(containerId, items) {
    const el = document.getElementById(containerId);
    const max = Math.max(0, ...items.map((i) => i.value));
    if (!max) {
      el.innerHTML = this.renderEmpty('bar_chart', 'Sem dados no período', 'Os números aparecerão conforme você registrar publicações.');
      return;
    }

    el.innerHTML = `
      <div class="h-bar-chart">
        ${items.map((i) => `
          <div class="h-bar-row">
            <span class="h-bar-label" title="${escapeHtml(i.label)}">${escapeHtml(i.label)}</span>
            <div class="h-bar-track">
              <div class="h-bar-fill" style="width:${Math.round((i.value / max) * 100)}%;background:${i.color}"></div>
            </div>
            <span class="h-bar-value">${formatNumber(i.value)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ===== MODAL SUMMARY (READ-ONLY) ===== */
  openSummaryModal(postId) {
    const post = this.posts.find((p) => p.id === postId);
    if (!post) return;

    const plat = PLATFORMS[post.platform] || { label: post.platform, color: '#64748b' };
    const stat = STATUSES[post.status] || { label: post.status, color: '#64748b' };
    const metrics = post.metrics || {};
    const hasMetrics = post.status === 'publicado' || Object.values(metrics).some((v) => Number(v) > 0);
    const safeLink = /^https?:\/\//i.test(post.link || '') ? post.link : '';

    document.getElementById('summary-title').textContent = post.title || 'Resumo da Publicação';
    document.getElementById('summary-body').innerHTML = `
      <div class="summary-badges">
        <span class="badge badge-solid" style="background:${plat.color}">${escapeHtml(plat.label)}</span>
        <span class="badge badge-solid" style="background:${stat.color}">${escapeHtml(stat.label)}</span>
        ${post.category ? `<span class="badge badge-outline">${escapeHtml(post.category)}</span>` : ''}
      </div>

      <div class="summary-section">
        <span class="summary-label">Descrição / Conteúdo</span>
        <p class="summary-text ${post.description ? '' : 'summary-muted'}">${post.description ? escapeHtml(post.description) : 'Sem descrição cadastrada.'}</p>
      </div>

      <div class="summary-grid">
        <div class="summary-section">
          <span class="summary-label">Data Agendada</span>
          <span class="summary-value">${escapeHtml(formatDateShort(post.scheduledDate))}</span>
        </div>
        <div class="summary-section">
          <span class="summary-label">Data de Publicação</span>
          <span class="summary-value">${escapeHtml(formatDateShort(post.publishedDate))}</span>
        </div>
      </div>

      ${(post.tags && post.tags.length) ? `
        <div class="summary-section">
          <span class="summary-label">Tags</span>
          <div class="summary-tags">
            ${post.tags.map((t) => `<span class="badge badge-outline">#${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      ${safeLink ? `
        <div class="summary-section">
          <span class="summary-label">Link da Publicação</span>
          <a class="summary-link" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">
            <span>${escapeHtml(safeLink)}</span>
            <span class="material-symbols-outlined">open_in_new</span>
          </a>
        </div>
      ` : ''}

      ${hasMetrics ? `
        <div class="summary-section">
          <span class="summary-label">Métricas de Desempenho</span>
          <div class="summary-metrics">
            <div class="summary-metric"><span>Alcance</span><strong>${formatNumber(metrics.alcance)}</strong></div>
            <div class="summary-metric"><span>Engajamento</span><strong>${formatNumber(metrics.engajamento)}</strong></div>
            <div class="summary-metric"><span>Cliques</span><strong>${formatNumber(metrics.cliques)}</strong></div>
            <div class="summary-metric"><span>Curtidas</span><strong>${formatNumber(metrics.curtidas)}</strong></div>
            <div class="summary-metric"><span>Comentários</span><strong>${formatNumber(metrics.comentarios)}</strong></div>
            <div class="summary-metric"><span>Compartilhamentos</span><strong>${formatNumber(metrics.compartilhamentos)}</strong></div>
          </div>
        </div>
      ` : ''}

      ${post.notes ? `
        <div class="summary-section">
          <span class="summary-label">Observações Internas</span>
          <p class="summary-text">${escapeHtml(post.notes)}</p>
        </div>
      ` : ''}
    `;

    const overlay = document.getElementById('summary-overlay');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  }

  closeSummaryModal() {
    const overlay = document.getElementById('summary-overlay');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  /* ===== MODAL CREATE / EDIT ===== */
  openModal(postId = null, presetDate = '') {
    this.editingId = postId;
    const form = document.getElementById('post-form');
    form.reset();
    document.getElementById('form-error').hidden = true;

    if (postId) {
      const post = this.posts.find((p) => p.id === postId);
      if (!post) return;
      document.getElementById('modal-title').textContent = 'Editar Publicação';
      document.getElementById('post-title').value = post.title || '';
      document.getElementById('post-platform').value = post.platform || '';
      document.getElementById('post-status').value = post.status || 'ideia';
      document.getElementById('post-description').value = post.description || '';
      document.getElementById('post-scheduled-date').value = post.scheduledDate || '';
      document.getElementById('post-published-date').value = post.publishedDate || '';
      document.getElementById('post-category').value = post.category || '';
      document.getElementById('post-tags').value = (post.tags || []).join(', ');
      document.getElementById('post-link').value = post.link || '';
      document.getElementById('post-notes').value = post.notes || '';
      document.getElementById('metric-alcance').value = post.metrics?.alcance || 0;
      document.getElementById('metric-engajamento').value = post.metrics?.engajamento || 0;
      document.getElementById('metric-cliques').value = post.metrics?.cliques || 0;
      document.getElementById('metric-curtidas').value = post.metrics?.curtidas || 0;
      document.getElementById('metric-comentarios').value = post.metrics?.comentarios || 0;
      document.getElementById('metric-compartilhamentos').value = post.metrics?.compartilhamentos || 0;
      document.getElementById('metrics-fieldset').hidden = post.status !== 'publicado';
    } else {
      document.getElementById('modal-title').textContent = 'Nova Publicação';
      if (presetDate) {
        document.getElementById('post-scheduled-date').value = presetDate;
        document.getElementById('post-status').value = 'agendado';
      }
      document.getElementById('metrics-fieldset').hidden = true;
    }

    const overlay = document.getElementById('modal-overlay');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.getElementById('post-title').focus();
  }

  closeModal() {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    this.editingId = null;
  }

  handleFormSubmit(e) {
    e.preventDefault();
    const title = document.getElementById('post-title').value.trim();
    const platform = document.getElementById('post-platform').value;
    const status = document.getElementById('post-status').value;
    const errorBox = document.getElementById('form-error');

    if (!title || !platform) {
      errorBox.textContent = 'Preencha o título e selecione uma plataforma.';
      errorBox.hidden = false;
      return;
    }

    const readMetric = (id) => Math.max(0, Number(document.getElementById(id).value) || 0);
    const data = {
      title,
      platform,
      status,
      description: document.getElementById('post-description').value.trim(),
      scheduledDate: document.getElementById('post-scheduled-date').value,
      publishedDate: document.getElementById('post-published-date').value,
      category: document.getElementById('post-category').value.trim(),
      tags: document.getElementById('post-tags').value.split(',').map((t) => t.trim()).filter(Boolean),
      link: document.getElementById('post-link').value.trim(),
      notes: document.getElementById('post-notes').value.trim(),
      metrics: {
        alcance: readMetric('metric-alcance'),
        engajamento: readMetric('metric-engajamento'),
        cliques: readMetric('metric-cliques'),
        curtidas: readMetric('metric-curtidas'),
        comentarios: readMetric('metric-comentarios'),
        compartilhamentos: readMetric('metric-compartilhamentos'),
      },
    };

    let savedPost;
    if (this.editingId) {
      this.posts = this.posts.map((p) => {
        if (p.id !== this.editingId) return p;
        savedPost = { ...p, ...data };
        return savedPost;
      });
      this.toast('Publicação atualizada.');
    } else {
      const id = (crypto.randomUUID && crypto.randomUUID()) || `post-${Date.now()}`;
      savedPost = { id, ...data, createdAt: new Date().toISOString() };
      this.posts.unshift(savedPost);
      this.toast('Publicação criada.');
    }

    this.savePosts();
    this.closeModal();
    this.renderAll();

    if (savedPost) {
      this.upsertPostsToSupabase([savedPost]).catch((err) => {
        console.error('Erro ao salvar no Supabase:', err);
        this.toast('Salvo localmente, mas falhou ao enviar para o Supabase.');
      });
    }
  }

  /* ===== DELETE ===== */
  openDeleteModal(postId) {
    const post = this.posts.find((p) => p.id === postId);
    if (!post) return;
    this.deletingId = postId;
    document.getElementById('delete-message').textContent =
      `Tem certeza que deseja excluir "${post.title}"? Esta ação não pode ser desfeita.`;
    const overlay = document.getElementById('delete-overlay');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  }

  closeDeleteModal() {
    const overlay = document.getElementById('delete-overlay');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    this.deletingId = null;
  }

  confirmDelete() {
    if (!this.deletingId) return;
    const targetId = this.deletingId;
    this.posts = this.posts.filter((p) => p.id !== targetId);
    this.savePosts();
    this.closeDeleteModal();
    this.renderAll();
    this.toast('Publicação excluída.');

    this.deletePostFromSupabase(targetId).catch((err) => {
      console.error('Erro ao excluir no Supabase:', err);
      this.toast('Excluído localmente, mas falhou ao remover do Supabase.');
    });
  }

  /* ===== EXPORT / IMPORT ===== */
  exportData() {
    const blob = new Blob([JSON.stringify(this.posts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lift-marketing-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast('Backup exportado em JSON.');
  }

  importData(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error('Formato inválido');
        this.posts = parsed;
        this.savePosts();
        this.renderAll();
        this.toast(`${parsed.length} publicações importadas.`);
        if (parsed.length > 0) {
          this.upsertPostsToSupabase(parsed).catch((err) => {
            console.error('Erro ao importar para o Supabase:', err);
            this.toast('Importado localmente, mas falhou ao enviar para o Supabase.');
          });
        }
      } catch {
        this.toast('Não foi possível importar o arquivo JSON.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  renderEmpty(icon, title, text) {
    return `
      <div class="empty-state">
        <span class="material-symbols-outlined">${icon}</span>
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(text)}</p>
      </div>
    `;
  }

  toast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.pubTracker = new PubTrackerApp();
});