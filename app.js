'use strict';
(function () {
  const SB_URL = 'https://eaigqldwbjvqmzgovneb.supabase.co';
  const SB_KEY = 'sb_publishable_m4YrzMin5ABAr-l_nBR9IQ_MgSAKKo8';
  const IDLE_LIMIT_MS = 30 * 60 * 1000;

  // Session lives only in this browser tab; closing the tab logs you out.
  const sb = supabase.createClient(SB_URL, SB_KEY, {
    auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  const SALES_STAGES = ['new', 'qualified', 'demo_sent', 'quote_sent', 'deposit_paid', 'building', 'balance_paid', 'won', 'lost'];
  const REPAIR_STAGES = ['received', 'diagnosed', 'quote_approved', 'repairing', 'ready', 'collected', 'lost'];
  const LABEL = {
    new: 'New lead', qualified: 'Qualified', demo_sent: 'Demo sent', quote_sent: 'Quote sent', deposit_paid: 'Deposit paid',
    building: 'Building', balance_paid: 'Balance paid', won: 'Won', lost: 'Lost', received: 'Received', diagnosed: 'Diagnosed',
    quote_approved: 'Quote approved', repairing: 'Repairing', ready: 'Ready', collected: 'Collected',
    website: 'Website', ecommerce: 'E-commerce site', ai_automation: 'AI automation', laptop_repair: 'Laptop repair',
    console_repair: 'Console repair', pc_repair: 'PC repair', other: 'Other',
    meta_ad: 'Meta ad', whatsapp: 'WhatsApp', call: 'Phone call', referral: 'Referral', lead_finder: 'Lead finder',
    walk_in: 'Walk-in', email: 'Email', in_person: 'In person', note: 'Note',
    deposit: 'Deposit', balance: 'Balance', full: 'Full payment', repair: 'Repair',
    cash: 'Cash', bank_transfer: 'Bank transfer', card: 'Card', online: 'Online', laptop: 'Laptop', console: 'Console', pc: 'PC'
  };
  const SERVICES = ['website', 'ecommerce', 'ai_automation', 'laptop_repair', 'console_repair', 'pc_repair', 'other'];
  const SOURCES = ['meta_ad', 'whatsapp', 'call', 'referral', 'lead_finder', 'website', 'walk_in', 'other'];
  const lbl = (k) => (k == null ? '' : (LABEL[k] || k));

  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');
  let currentView = 'overview';
  let userEmail = '';

  // ---------- helpers (all text goes in via textContent, never innerHTML) ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
  const money = (n) => 'TT$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dt = (s) => (s ? new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const d = (s) => (s ? new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  const toLocalInput = (s) => { if (!s) return ''; const x = new Date(s); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  function toast(msg, bad) {
    toastEl.textContent = msg; toastEl.className = 'toast' + (bad ? ' bad' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.add('hidden'), 3500);
  }
  function check(res) { if (res.error) { console.error(res.error); toast('Something went wrong: ' + res.error.message, true); throw res.error; } return res.data; }
  function options(list, selected, withBlank) {
    const o = list.map((v) => h('option', { value: v, selected: v === selected }, lbl(v)));
    if (withBlank) o.unshift(h('option', { value: '' }, ''));
    return o;
  }
  function scorePill(score) {
    if (score == null) return null;
    const cls = score >= 70 ? 'hot' : score >= 40 ? 'warm' : 'cold';
    return h('span', { class: 'pill ' + cls }, 'Score ' + score);
  }
  function field(labelText, input, full) { return h('div', { class: full ? 'full' : null }, h('label', null, labelText), input); }

  // ---------- auto log-out when idle ----------
  let lastActive = Date.now();
  ['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach((e) => window.addEventListener(e, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(async () => {
    if (Date.now() - lastActive > IDLE_LIMIT_MS) {
      const { data } = await sb.auth.getSession();
      if (data.session) { await sb.auth.signOut(); showLogin('You were logged out after 30 minutes of no activity.'); }
    }
  }, 60 * 1000);

  // ---------- auth screens ----------
  function authCard(title, subtitle, ...content) {
    clear(appEl);
    appEl.appendChild(h('div', { class: 'center-screen' },
      h('div', { class: 'auth-card' },
        h('div', { class: 'brand' }, h('span', { class: 'dot' }), 'VG Electrons Admin'),
        h('h2', null, title), h('p', { class: 'sub' }, subtitle), ...content)));
  }

  function showLogin(msg) {
    const email = h('input', { type: 'email', autocomplete: 'username', required: true });
    const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    const err = h('div', { class: 'err' }, msg || '');
    const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Log in');
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault(); btn.disabled = true; err.textContent = '';
        const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
        pass.value = '';
        btn.disabled = false;
        if (error) { err.textContent = 'Email or password is not correct.'; return; }
        afterLogin();
      }
    }, field('Email', email), field('Password', pass), btn, err);
    authCard('Log in', 'Private area. Two-step verification is required.', form);
  }

  async function afterLogin() {
    const { data: aal, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) return showLogin('Please log in again.');
    if (aal.currentLevel === 'aal2') return checkAdmin();
    const { data: f } = await sb.auth.mfa.listFactors();
    const verified = (f && f.totp || []).filter((x) => x.status === 'verified');
    if (verified.length) return showChallenge(verified[0].id);
    return showEnroll();
  }

  function codeForm(factorId, buttonText) {
    const code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]{6}', placeholder: '6-digit code', required: true });
    const err = h('div', { class: 'err' });
    const btn = h('button', { class: 'btn primary block', type: 'submit' }, buttonText);
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault(); btn.disabled = true; err.textContent = '';
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.value.trim() });
        btn.disabled = false; code.value = '';
        if (error) { err.textContent = 'That code did not work. Check the time on your phone and try again.'; return; }
        checkAdmin();
      }
    }, field('Code from your authenticator app', code), btn, err,
      h('button', { class: 'btn block', type: 'button', onclick: async () => { await sb.auth.signOut(); showLogin(); } }, 'Cancel'));
    return form;
  }

  function showChallenge(factorId) {
    authCard('Two-step verification', 'Open your authenticator app and type the 6-digit code for VG Electrons Admin.', codeForm(factorId, 'Verify'));
  }

  async function showEnroll() {
    const { data: f } = await sb.auth.mfa.listFactors();
    for (const x of (f && f.all) || []) if (x.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'VG Electrons Admin ' + Date.now() });
    if (error) return showLogin('Could not start two-step setup: ' + error.message);
    let qr = data.totp.qr_code;
    if (!qr.startsWith('data:')) qr = 'data:image/svg+xml;utf-8,' + encodeURIComponent(qr);
    authCard('Set up two-step verification',
      'One-time setup. Scan this with Google Authenticator, Microsoft Authenticator or Authy, then type the code it shows.',
      h('img', { class: 'qr', src: qr, alt: 'QR code for your authenticator app' }),
      h('label', null, 'Can’t scan? Type this key into the app instead'),
      h('div', { class: 'secret' }, data.totp.secret),
      codeForm(data.id, 'Turn on and continue'));
  }

  async function checkAdmin() {
    const { data, error } = await sb.rpc('is_admin');
    if (error || data !== true) {
      authCard('No access', 'This account is not an admin for VG Electrons.',
        h('button', { class: 'btn block', onclick: async () => { await sb.auth.signOut(); showLogin(); } }, 'Log out'));
      return;
    }
    const { data: u } = await sb.auth.getUser();
    userEmail = (u && u.user && u.user.email) || '';
    renderShell();
  }

  // ---------- app shell ----------
  const VIEWS = [
    ['overview', 'Overview'], ['sales', 'Sales pipeline'], ['repairs', 'Repairs'], ['contacts', 'Clients'],
    ['payments', 'Payments'], ['reports', 'Reports'], ['activity', 'Activity log'], ['security', 'Security']
  ];
  let mainEl;
  function renderShell() {
    clear(appEl);
    const side = h('aside', { class: 'side' }, h('div', { class: 'brand' }, h('span', { class: 'dot' }), 'VG Electrons'));
    VIEWS.forEach(([k, t]) => side.appendChild(h('button', { class: 'nav' + (k === currentView ? ' active' : ''), 'data-k': k, onclick: () => go(k) }, t)));
    side.appendChild(h('div', { class: 'spacer' }));
    side.appendChild(h('div', { class: 'who' }, userEmail));
    side.appendChild(h('button', { class: 'nav', onclick: async () => { await sb.auth.signOut(); showLogin('You have logged out.'); } }, 'Log out'));
    mainEl = h('main', { class: 'main' });
    appEl.appendChild(h('div', { class: 'shell' }, side, mainEl));
    go(currentView);
  }
  async function go(k) {
    currentView = k;
    document.querySelectorAll('.nav[data-k]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-k') === k));
    clear(mainEl); mainEl.appendChild(h('div', { class: 'center-screen' }, h('div', { class: 'spinner' })));
    try {
      const fn = { overview: viewOverview, sales: () => viewBoard('sales'), repairs: () => viewBoard('repair'), contacts: viewContacts,
        payments: viewPayments, reports: viewReports, activity: viewActivity, security: viewSecurity }[k];
      const content = await fn();
      clear(mainEl); mainEl.appendChild(content);
    } catch (e) {
      clear(mainEl); mainEl.appendChild(h('div', { class: 'panel' }, 'Could not load this page. ', String(e.message || e)));
    }
  }
  const top = (title, ...right) => h('div', { class: 'top' }, h('h1', null, title), h('div', { class: 'actions' }, ...right));
  const newLeadBtn = () => h('button', { class: 'btn primary', onclick: openNewLead }, '+ New client');

  // ---------- overview ----------
  async function viewOverview() {
    const [k, due, recent] = await Promise.all([
      sb.from('v_kpis').select('*').single().then(check),
      sb.from('deals').select('id,title,service,stage,next_follow_up_at,contacts(name,phone)').is('closed_at', null)
        .lte('next_follow_up_at', new Date(Date.now() + 86400000).toISOString()).order('next_follow_up_at').limit(15).then(check),
      sb.from('interactions').select('id,channel,direction,summary,created_at,contacts(name)').order('created_at', { ascending: false }).limit(10).then(check)
    ]);
    const kpi = (l, v) => h('div', { class: 'kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v));
    const dueRows = due.length ? h('table', null, h('tr', null, h('th', null, 'Client'), h('th', null, 'Deal'), h('th', null, 'Due')),
      due.map((x) => h('tr', { class: 'click', onclick: () => openDeal(x.id) },
        h('td', null, (x.contacts && x.contacts.name) || (x.contacts && x.contacts.phone) || 'Unknown'),
        h('td', null, x.title || lbl(x.service), ' ', h('span', { class: 'pill' }, lbl(x.stage))),
        h('td', null, new Date(x.next_follow_up_at) < new Date() ? h('span', { class: 'pill overdue' }, 'Overdue') : dt(x.next_follow_up_at)))))
      : h('div', { class: 'empty' }, 'No follow-ups due. Nice.');
    const recentRows = recent.length ? h('div', { class: 'timeline' }, recent.map((r) => h('div', { class: 'item' },
      h('div', null, h('b', null, (r.contacts && r.contacts.name) || 'Unknown'), ' ', r.summary || ''),
      h('div', { class: 'w' }, lbl(r.channel), r.direction ? ' · ' + (r.direction === 'in' ? 'from client' : 'to client') : '', ' · ', dt(r.created_at)))))
      : h('div', { class: 'empty' }, 'Nothing yet. Messages from the WhatsApp bot and calls will show here.');
    return h('div', null, top('Overview', h('button', { class: 'btn', onclick: () => openRecordSale() }, '+ Record a sale'), newLeadBtn()),
      h('div', { class: 'kpis' },
        kpi('New leads this month', k.leads_this_month), kpi('Open deals', k.open_deals),
        kpi('Money in this month', money(k.revenue_this_month)),
        kpi('Win rate', k.win_rate == null ? '–' : Math.round(k.win_rate * 100) + '%'),
        kpi('Overdue follow-ups', k.overdue_follow_ups)),
      h('div', { class: 'grid2' }, h('div', { class: 'panel' }, h('h2', null, 'Follow up today'), dueRows),
        h('div', { class: 'panel' }, h('h2', null, 'Latest activity'), recentRows)));
  }

  // ---------- pipeline boards ----------
  async function viewBoard(pipeline) {
    const stages = pipeline === 'sales' ? SALES_STAGES : REPAIR_STAGES;
    const deals = await sb.from('deals').select('id,title,service,stage,value_ttd,score,next_follow_up_at,contacts(name,phone,business_name)')
      .eq('pipeline', pipeline).order('updated_at', { ascending: false }).then(check);
    const board = h('div', { class: 'board' });
    stages.forEach((st) => {
      const list = deals.filter((x) => x.stage === st);
      const total = list.reduce((a, x) => a + Number(x.value_ttd || 0), 0);
      const body = h('div', { class: 'col-b' });
      list.forEach((x) => {
        const overdue = x.next_follow_up_at && new Date(x.next_follow_up_at) < new Date() && !['won', 'lost', 'collected'].includes(x.stage);
        const card = h('div', { class: 'card', draggable: 'true', onclick: () => openDeal(x.id) },
          h('div', { class: 'n' }, (x.contacts && (x.contacts.name || x.contacts.phone)) || 'Unknown'),
          h('div', { class: 'm' }, x.title || lbl(x.service), x.contacts && x.contacts.business_name ? ' · ' + x.contacts.business_name : ''),
          h('div', { class: 'row' }, h('span', null, x.value_ttd ? money(x.value_ttd) : ''),
            h('span', null, overdue ? h('span', { class: 'pill overdue' }, 'Follow up') : null, ' ', scorePill(x.score))));
        card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', x.id); });
        body.appendChild(card);
      });
      const col = h('div', { class: 'col' },
        h('div', { class: 'col-h' }, h('span', { class: 't' }, lbl(st)), h('span', { class: 'c' }, list.length + (total ? ' · ' + money(total) : ''))), body);
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', async (e) => {
        e.preventDefault(); col.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain'); const deal = deals.find((x) => x.id === id);
        if (!deal || deal.stage === st) return;
        const patch = { stage: st };
        if (st === 'lost') { const why = window.prompt('Why was this lost? (optional)'); if (why === null) return; patch.lost_reason = why; }
        await sb.from('deals').update(patch).eq('id', id).then(check);
        toast('Moved to ' + lbl(st)); go(currentView);
      });
      board.appendChild(col);
    });
    return h('div', null, top(pipeline === 'sales' ? 'Sales pipeline' : 'Repairs', h('span', { class: 'muted' }, 'Drag a card to change its stage'), newLeadBtn()), board);
  }

  // ---------- clients ----------
  async function viewContacts() {
    const rows = await sb.from('contacts').select('id,name,phone,email,business_name,source,created_at,deals(id,stage,service)')
      .order('created_at', { ascending: false }).limit(500).then(check);
    const search = h('input', { class: 'search', placeholder: 'Search name, phone, business' });
    const tbody = h('tbody');
    const draw = () => {
      clear(tbody); const q = search.value.toLowerCase().trim();
      rows.filter((c) => !q || [c.name, c.phone, c.email, c.business_name].some((v) => (v || '').toLowerCase().includes(q))).forEach((c) => {
        const deal = (c.deals || [])[0];
        tbody.appendChild(h('tr', { class: 'click', onclick: () => (deal ? openDeal(deal.id) : openContact(c)) },
          h('td', null, c.name || '–'), h('td', null, c.phone || ''), h('td', null, c.business_name || ''),
          h('td', null, lbl(c.source)), h('td', null, (c.deals || []).map((x) => h('span', { class: 'pill' }, lbl(x.service) + ': ' + lbl(x.stage))), ' '),
          h('td', null, d(c.created_at))));
      });
      if (!tbody.firstChild) tbody.appendChild(h('tr', null, h('td', { colspan: '6', class: 'empty' }, 'No clients yet.')));
    };
    search.addEventListener('input', draw); draw();
    return h('div', null, top('Clients', search, newLeadBtn()), h('div', { class: 'panel' },
      h('table', null, h('thead', null, h('tr', null, ['Name', 'Phone', 'Business', 'Came from', 'Deals', 'Added'].map((t) => h('th', null, t)))), tbody)));
  }

  function openContact(c) {
    const name = h('input', { value: c.name || '' }), phone = h('input', { value: c.phone || '' }), email = h('input', { value: c.email || '' });
    const biz = h('input', { value: c.business_name || '' }), src = h('select', null, options(SOURCES, c.source));
    const notes = h('textarea', null); notes.value = c.notes || '';
    modal(h('div', null, h('h2', null, c.name || 'Client'),
      h('div', { class: 'form-grid' }, field('Name', name), field('Phone', phone), field('Email', email), field('Business', biz), field('Came from', src), field('Notes', notes, true)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: async () => {
          await sb.from('contacts').update({ name: name.value || null, phone: normPhone(phone.value), email: email.value || null, business_name: biz.value || null, source: src.value, notes: notes.value || null }).eq('id', c.id).then(check);
          closeModal(); toast('Saved'); go(currentView);
        } }, 'Save'),
        h('button', { class: 'btn', onclick: () => { closeModal(); openNewLead(c); } }, '+ Add a deal for this client'))));
  }

  function normPhone(p) {
    let s = (p || '').replace(/[^\d+]/g, '');
    if (!s) return null;
    if (/^\d{7}$/.test(s)) s = '+1868' + s;
    else if (/^868\d{7}$/.test(s)) s = '+1' + s;
    else if (/^1868\d{7}$/.test(s)) s = '+' + s;
    return s;
  }

  function openNewLead(existing) {
    const name = h('input'), phone = h('input', { placeholder: '868 123 4567' }), email = h('input', { type: 'email' }), biz = h('input');
    const src = h('select', null, options(SOURCES, 'meta_ad'));
    const svc = h('select', null, options(SERVICES, 'website'));
    const value = h('input', { type: 'number', min: '0', step: '0.01' });
    const notes = h('textarea', { placeholder: 'What do they need?' });
    const err = h('div', { class: 'err' });
    const contactFields = existing ? h('p', { class: 'muted' }, 'Client: ', existing.name || existing.phone) :
      h('div', { class: 'form-grid' }, field('Name', name), field('Phone (WhatsApp)', phone), field('Email', email), field('Business name', biz), field('Came from', src));
    modal(h('div', null, h('h2', null, existing ? 'New deal' : 'New client'), contactFields,
      h('div', { class: 'form-grid' }, field('Service', svc), field('Value (TT$)', value), field('Notes', notes, true)), err,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: async () => {
        err.textContent = '';
        let contactId = existing && existing.id;
        if (!contactId) {
          if (!name.value.trim() && !phone.value.trim()) { err.textContent = 'Add at least a name or a phone number.'; return; }
          const ph = normPhone(phone.value);
          if (ph) {
            const found = await sb.from('contacts').select('id').eq('phone', ph).maybeSingle().then(check);
            if (found) contactId = found.id;
          }
          if (!contactId) {
            const c = await sb.from('contacts').insert({ name: name.value.trim() || null, phone: ph, email: email.value.trim() || null, business_name: biz.value.trim() || null, source: src.value }).select('id').single().then(check);
            contactId = c.id;
          }
        }
        const repair = svc.value.endsWith('_repair');
        const deal = await sb.from('deals').insert({ contact_id: contactId, pipeline: repair ? 'repair' : 'sales', service: svc.value,
          stage: repair ? 'received' : 'new', value_ttd: value.value ? Number(value.value) : null, title: lbl(svc.value),
          next_follow_up_at: new Date(Date.now() + 86400000).toISOString() }).select('id').single().then(check);
        if (repair) await sb.from('repairs').insert({ deal_id: deal.id, device_type: svc.value.replace('_repair', '') }).then(check);
        if (notes.value.trim()) await sb.from('interactions').insert({ contact_id: contactId, deal_id: deal.id, channel: 'note', summary: notes.value.trim(), created_by: 'owner' }).then(check);
        closeModal(); toast('Added'); openDeal(deal.id); go(currentView);
      } }, 'Save'))));
  }

  // ---------- deal drawer ----------
  async function openDeal(id) {
    const deal = await sb.from('deals').select('*,contacts(*),repairs(*),payments(*),interactions(*)').eq('id', id).single().then(check);
    const c = deal.contacts || {};
    const stages = deal.pipeline === 'sales' ? SALES_STAGES : REPAIR_STAGES;
    const title = h('input', { value: deal.title || '' });
    const stage = h('select', null, options(stages, deal.stage));
    const value = h('input', { type: 'number', min: '0', step: '0.01', value: deal.value_ttd == null ? '' : deal.value_ttd });
    const score = h('input', { type: 'number', min: '0', max: '100', value: deal.score == null ? '' : deal.score });
    const follow = h('input', { type: 'datetime-local', value: toLocalInput(deal.next_follow_up_at) });
    const lost = h('input', { value: deal.lost_reason || '' });
    const paid = (deal.payments || []).reduce((a, p) => a + Number(p.amount_ttd), 0);

    const dealForm = h('div', { class: 'form-grid' }, field('Title', title, true), field('Stage', stage), field('Value (TT$)', value),
      field('Lead score (0-100)', score), field('Next follow-up', follow), field('Reason lost (if lost)', lost, true),
      deal.score_reason ? h('div', { class: 'full muted' }, 'Why this score: ', deal.score_reason) : null);

    let repairBox = null; let repairInputs = null;
    if (deal.pipeline === 'repair') {
      const r = (Array.isArray(deal.repairs) ? deal.repairs[0] : deal.repairs) || {};
      repairInputs = {
        device_type: h('select', null, options(['laptop', 'console', 'pc', 'other'], r.device_type, true)),
        brand_model: h('input', { value: r.brand_model || '' }), fault: h('textarea'), diagnosis: h('textarea'), parts: h('textarea'),
        parts_cost_ttd: h('input', { type: 'number', step: '0.01', value: r.parts_cost_ttd == null ? '' : r.parts_cost_ttd }),
        labour_ttd: h('input', { type: 'number', step: '0.01', value: r.labour_ttd == null ? '' : r.labour_ttd })
      };
      repairInputs.fault.value = r.fault || ''; repairInputs.diagnosis.value = r.diagnosis || ''; repairInputs.parts.value = r.parts || '';
      repairBox = h('div', { class: 'panel' }, h('h2', null, 'Repair details'), h('div', { class: 'form-grid' },
        field('Device', repairInputs.device_type), field('Brand and model', repairInputs.brand_model),
        field('Fault reported', repairInputs.fault, true), field('Diagnosis', repairInputs.diagnosis, true), field('Parts needed', repairInputs.parts, true),
        field('Parts cost (TT$)', repairInputs.parts_cost_ttd), field('Labour (TT$)', repairInputs.labour_ttd)),
        r.last_update_sent_at ? h('div', { class: 'muted' }, 'Last update sent to client: ', dt(r.last_update_sent_at)) : null);
    }

    const save = h('button', { class: 'btn primary', onclick: async () => {
      await sb.from('deals').update({ title: title.value || null, stage: stage.value, value_ttd: value.value === '' ? null : Number(value.value),
        score: score.value === '' ? null : Math.max(0, Math.min(100, parseInt(score.value, 10))),
        next_follow_up_at: follow.value ? new Date(follow.value).toISOString() : null, lost_reason: lost.value || null }).eq('id', id).then(check);
      if (repairInputs) {
        const rp = { deal_id: id };
        for (const [k, el] of Object.entries(repairInputs)) rp[k] = el.value === '' ? null : (k.endsWith('_ttd') ? Number(el.value) : el.value);
        await sb.from('repairs').upsert(rp, { onConflict: 'deal_id' }).then(check);
      }
      toast('Saved'); closeModal(); go(currentView);
    } }, 'Save changes');

    // timeline
    const ints = (deal.interactions || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const ch = h('select', null, options(['note', 'whatsapp', 'call', 'email', 'in_person'], 'note'));
    const txt = h('textarea', { placeholder: 'What happened?' });
    const addNote = h('button', { class: 'btn small', onclick: async () => {
      if (!txt.value.trim()) return;
      await sb.from('interactions').insert({ contact_id: c.id, deal_id: id, channel: ch.value, direction: ch.value === 'note' ? null : 'out', summary: txt.value.trim(), created_by: 'owner' }).then(check);
      toast('Added'); openDeal(id);
    } }, 'Add to history');

    // payments
    const amt = h('input', { type: 'number', min: '0.01', step: '0.01', placeholder: 'Amount' });
    const kind = h('select', null, options(deal.pipeline === 'repair' ? ['repair', 'deposit', 'balance', 'other'] : ['deposit', 'balance', 'full', 'other'], deal.pipeline === 'repair' ? 'repair' : 'deposit'));
    const method = h('select', null, options(['cash', 'bank_transfer', 'card', 'online', 'other'], 'bank_transfer'));
    const rcpt = h('input', { placeholder: 'Receipt link (optional)', type: 'url' });
    const addPay = h('button', { class: 'btn small', onclick: async () => {
      const n = Number(amt.value); if (!(n > 0)) { toast('Enter an amount', true); return; }
      if (rcpt.value && !/^https:\/\//i.test(rcpt.value)) { toast('Receipt link must start with https://', true); return; }
      await sb.from('payments').insert({ deal_id: id, amount_ttd: n, kind: kind.value, method: method.value, receipt_url: rcpt.value || null }).then(check);
      toast('Payment recorded. Remember to add it to the accounts sheet too.'); openDeal(id);
    } }, 'Record payment');

    const safeLink = (u) => (u && /^https:\/\//i.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, 'Receipt') : '');

    modal(h('div', null,
      h('h2', null, c.name || c.phone || 'Client'),
      h('div', { class: 'muted' }, [c.phone, c.email, c.business_name, lbl(c.source)].filter(Boolean).join(' · ')),
      h('div', { class: 'actions' },
        c.phone ? h('a', { class: 'btn small', href: 'https://wa.me/' + c.phone.replace(/\D/g, ''), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp') : null,
        c.phone ? h('a', { class: 'btn small', href: 'tel:' + c.phone }, 'Call') : null,
        h('button', { class: 'btn small', onclick: () => openContact(c) }, 'Edit client')),
      h('div', { class: 'panel', }, h('h2', null, lbl(deal.service), ' deal'), dealForm, h('div', { class: 'actions' }, save)),
      repairBox,
      h('div', { class: 'panel' }, h('h2', null, 'Payments: ', money(paid), deal.value_ttd ? ' of ' + money(deal.value_ttd) : ''),
        (deal.payments || []).length ? h('table', null, (deal.payments || []).map((p) => h('tr', null,
          h('td', null, d(p.paid_at)), h('td', null, lbl(p.kind)), h('td', null, lbl(p.method)), h('td', { class: 'num' }, money(p.amount_ttd)), h('td', null, safeLink(p.receipt_url))))) : h('div', { class: 'empty' }, 'No payments yet.'),
        h('div', { class: 'form-grid' }, field('Amount (TT$)', amt), field('Type', kind), field('Paid via', method), field('Receipt link', rcpt)),
        h('div', { class: 'actions' }, addPay)),
      h('div', { class: 'panel' }, h('h2', null, 'History'),
        h('div', { class: 'form-grid' }, field('Type', ch), field('Details', txt, true)), h('div', { class: 'actions' }, addNote),
        h('div', { class: 'timeline' }, ints.length ? ints.map((r) => h('div', { class: 'item' }, h('div', null, r.summary || r.content || ''),
          h('div', { class: 'w' }, lbl(r.channel), ' · ', r.created_by === 'ai' ? 'AI' : 'You', ' · ', dt(r.created_at)))) : h('div', { class: 'empty' }, 'No history yet.'))),
      h('div', { class: 'actions' }, h('button', { class: 'btn danger small', onclick: async () => {
        if (!window.confirm('Delete this deal and its history and payments? This cannot be undone.')) return;
        await sb.from('deals').delete().eq('id', id).then(check); closeModal(); toast('Deleted'); go(currentView);
      } }, 'Delete deal'))));
  }

  function modal(content) {
    clear(modalRoot);
    const bg = h('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) closeModal(); } },
      h('div', { class: 'drawer' }, h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: closeModal }, 'Close')), content));
    modalRoot.appendChild(bg);
  }
  function closeModal() { clear(modalRoot); }
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- record a sale (one form per receipt) ----------
  function openRecordSale(keep) {
    keep = keep || {};
    const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    const date = h('input', { type: 'date', value: keep.date || today.toISOString().slice(0, 10), max: today.toISOString().slice(0, 10) });
    const rno = h('input', { placeholder: 'e.g. 0457' });
    const name = h('input', { placeholder: 'Customer name' }), phone = h('input', { placeholder: 'Optional' });
    const svc = h('select', null, options(SERVICES, keep.service || 'laptop_repair'));
    const what = h('input', { placeholder: 'e.g. Replaced HP screen' });
    const amount = h('input', { type: 'number', min: '0.01', step: '0.01' });
    const method = h('select', null, options(['cash', 'bank_transfer', 'card', 'online', 'other'], keep.method || 'cash'));
    const src = h('select', null, options(SOURCES, keep.source || 'walk_in'));
    const err = h('div', { class: 'err' });
    const done = h('div', { class: 'muted' }, keep.count ? keep.count + ' receipt' + (keep.count === 1 ? '' : 's') + ' saved this session.' : '');
    async function save(again) {
      err.textContent = '';
      const amt = Number(amount.value);
      if (!date.value) { err.textContent = 'Enter the date on the receipt.'; return; }
      if (!(amt > 0)) { err.textContent = 'Enter the amount.'; return; }
      if (!name.value.trim() && !phone.value.trim()) { err.textContent = 'Enter the customer name (or phone).'; return; }
      const when = new Date(date.value + 'T12:00:00').toISOString();
      if (rno.value.trim()) {
        const dup = await sb.from('payments').select('id').ilike('receipt_no', rno.value.trim()).maybeSingle().then(check);
        if (dup) { err.textContent = 'Receipt ' + rno.value.trim() + ' is already entered.'; return; }
      }
      const ph = normPhone(phone.value);
      let contactId = null;
      if (ph) { const f = await sb.from('contacts').select('id').eq('phone', ph).maybeSingle().then(check); if (f) contactId = f.id; }
      if (!contactId) {
        const c = await sb.from('contacts').insert({ name: name.value.trim() || null, phone: ph, source: src.value, created_at: when }).select('id').single().then(check);
        contactId = c.id;
      }
      const repair = svc.value.endsWith('_repair');
      const deal = await sb.from('deals').insert({ contact_id: contactId, pipeline: repair ? 'repair' : 'sales', service: svc.value,
        stage: repair ? 'collected' : 'won', value_ttd: amt, title: what.value.trim() || lbl(svc.value), created_at: when, closed_at: when,
        last_activity_at: when }).select('id').single().then(check);
      if (repair) await sb.from('repairs').insert({ deal_id: deal.id, device_type: svc.value.replace('_repair', ''), fault: what.value.trim() || null }).then(check);
      await sb.from('payments').insert({ deal_id: deal.id, amount_ttd: amt, kind: repair ? 'repair' : 'full', method: method.value,
        paid_at: when, receipt_no: rno.value.trim() || null, note: 'From receipt book' }).then(check);
      const next = { date: date.value, service: svc.value, method: method.value, source: src.value, count: (keep.count || 0) + 1 };
      toast('Receipt saved');
      if (again) openRecordSale(next); else { closeModal(); go(currentView); }
    }
    modal(h('div', null, h('h2', null, 'Record a sale'),
      h('p', { class: 'muted' }, 'One receipt from the book. Saves the customer, the job and the payment together.'),
      h('div', { class: 'form-grid' }, field('Date on receipt', date), field('Receipt no.', rno), field('Customer name', name), field('Phone', phone),
        field('Service', svc), field('Amount (TT$)', amount), field('What was done', what, true), field('Paid via', method), field('How they found you', src)),
      err, h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => save(true) }, 'Save and add next'),
        h('button', { class: 'btn', onclick: () => save(false) }, 'Save and close')), done));
    setTimeout(() => (keep.count ? rno : date).focus(), 50);
  }

  // ---------- payments ----------
  async function viewPayments() {
    const rows = await sb.from('payments').select('id,amount_ttd,kind,method,paid_at,receipt_url,receipt_no,deal_id,deals(title,service,contacts(name,phone))')
      .order('paid_at', { ascending: false }).limit(300).then(check);
    const total = rows.reduce((a, p) => a + Number(p.amount_ttd), 0);
    return h('div', null, top('Payments', h('span', { class: 'muted' }, 'Showing ', rows.length, ' payments, ', money(total)),
        h('button', { class: 'btn primary', onclick: () => openRecordSale() }, '+ Record a sale')),
      h('div', { class: 'panel' }, rows.length ? h('table', null,
        h('tr', null, ['Date', 'Receipt', 'Client', 'For', 'Type', 'Paid via', 'Amount'].map((t) => h('th', { class: t === 'Amount' ? 'num' : null }, t))),
        rows.map((p) => h('tr', { class: 'click', onclick: () => openDeal(p.deal_id) },
          h('td', null, d(p.paid_at)), h('td', null, p.receipt_no || ''), h('td', null, (p.deals && p.deals.contacts && (p.deals.contacts.name || p.deals.contacts.phone)) || ''),
          h('td', null, (p.deals && (p.deals.title || lbl(p.deals.service))) || ''), h('td', null, lbl(p.kind)), h('td', null, lbl(p.method)),
          h('td', { class: 'num' }, money(p.amount_ttd))))) : h('div', { class: 'empty' }, 'No payments recorded yet.')));
  }

  // ---------- reports (replaces the WhatsApp weekly report) ----------
  async function viewReports() {
    const safe = (q) => q.then((r) => (r.error ? [] : r.data));
    const [svc, src, stageTime, monthly] = await Promise.all([
      safe(sb.from('v_service_performance').select('*')), safe(sb.from('v_source_performance').select('*')),
      safe(sb.from('v_stage_time').select('*')), safe(sb.from('v_monthly').select('*'))]);
    const barRow = (label, val, max, text) => {
      const fill = h('div'); fill.style.width = (max ? Math.round((val / max) * 100) : 0) + '%';
      return h('tr', null, h('td', null, label), h('td', null, h('div', { class: 'bar' }, fill)), h('td', { class: 'num' }, text));
    };
    const maxPaid = Math.max(0, ...svc.map((s) => Number(s.paid_ttd)));
    const maxLeads = Math.max(0, ...src.map((s) => Number(s.leads)));
    const maxDays = Math.max(0, ...stageTime.map((s) => Number(s.avg_days)));
    const maxMonth = Math.max(0, ...monthly.map((m) => Number(m.paid_ttd)));
    const slowest = stageTime.slice().sort((a, b) => b.avg_days - a.avg_days)[0];
    const bestSvc = svc.slice().sort((a, b) => b.paid_ttd - a.paid_ttd)[0];
    const insights = [];
    if (bestSvc && Number(bestSvc.paid_ttd) > 0) insights.push(lbl(bestSvc.service) + ' has brought in the most money so far (' + money(bestSvc.paid_ttd) + ').');
    if (slowest) insights.push('Deals wait longest at "' + lbl(slowest.stage) + '" (about ' + slowest.avg_days + ' days). Following up faster there should close more deals.');
    src.forEach((s) => { if (s.leads >= 5 && s.won === 0) insights.push(lbl(s.source) + ' has sent ' + s.leads + ' leads but none have paid yet.'); });
    const empty = (m) => h('div', { class: 'empty' }, m);
    return h('div', null, top('Reports'),
      h('div', { class: 'panel' }, h('h2', null, 'What the numbers say'), insights.length ? h('ul', null, insights.map((t) => h('li', null, t))) : empty('Reports fill in as clients and payments are added.')),
      h('div', { class: 'grid2' },
        h('div', { class: 'panel' }, h('h2', null, 'Money in by month'), monthly.length ? h('table', null, monthly.map((m) => barRow(m.month, Number(m.paid_ttd), maxMonth, money(m.paid_ttd)))) : empty('No payments yet.')),
        h('div', { class: 'panel' }, h('h2', null, 'Money in by service'), svc.length ? h('table', null, svc.map((s) => barRow(lbl(s.service), Number(s.paid_ttd), maxPaid, money(s.paid_ttd) + ' · ' + s.won + '/' + s.deals + ' won'))) : empty('No deals yet.')),
        h('div', { class: 'panel' }, h('h2', null, 'Where leads come from'), src.length ? h('table', null, src.map((s) => barRow(lbl(s.source), Number(s.leads), maxLeads, s.leads + ' leads · ' + s.won + ' paid'))) : empty('No leads yet.')),
        h('div', { class: 'panel' }, h('h2', null, 'Where deals get stuck (average days in stage)'), stageTime.length ? h('table', null, stageTime.map((s) => barRow((s.pipeline === 'repair' ? 'Repair: ' : '') + lbl(s.stage), Number(s.avg_days), maxDays, s.avg_days + ' days'))) : empty('Fills in as deals move through stages.'))));
  }

  // ---------- activity log ----------
  async function viewActivity() {
    const rows = await sb.from('audit_log').select('id,table_name,action,actor_role,at,new_data,old_data').order('at', { ascending: false }).limit(150).then(check);
    const what = (r) => { const x = r.new_data || r.old_data || {}; return x.name || x.summary || x.title || x.stage || (x.amount_ttd ? money(x.amount_ttd) : '') || ''; };
    const who = (r) => (r.actor_role === 'authenticated' ? 'You (dashboard)' : r.actor_role === 'service_role' ? 'AI agents / n8n' : r.actor_role || 'System');
    return h('div', null, top('Activity log', h('span', { class: 'muted' }, 'Every change is recorded and cannot be edited')),
      h('div', { class: 'panel' }, rows.length ? h('table', null, h('tr', null, ['When', 'Who', 'Action', 'Record', 'Detail'].map((t) => h('th', null, t))),
        rows.map((r) => h('tr', null, h('td', null, dt(r.at)), h('td', null, who(r)), h('td', null, r.action.toLowerCase()), h('td', null, r.table_name), h('td', null, String(what(r)).slice(0, 80)))))
        : h('div', { class: 'empty' }, 'No changes yet.')));
  }

  // ---------- security ----------
  async function viewSecurity() {
    const { data: f } = await sb.auth.mfa.listFactors();
    const factors = (f && f.totp || []).filter((x) => x.status === 'verified');
    return h('div', null, top('Security'),
      h('div', { class: 'panel' }, h('h2', null, 'How your data is protected'), h('ul', { class: 'sec-list' },
        h('li', null, 'Password plus a 6-digit code from your phone is needed to see anything.'),
        h('li', null, 'The database itself refuses to show data unless you passed both steps. Hiding the page is not what protects it.'),
        h('li', null, 'All traffic is encrypted (HTTPS). Data is stored encrypted by Supabase.'),
        h('li', null, 'You are logged out after 30 minutes of no activity, or when you close the tab.'),
        h('li', null, 'Every change is saved in the activity log, which cannot be edited.'),
        h('li', null, 'The page is hidden from Google and cannot be shown inside other websites.'))),
      h('div', { class: 'panel' }, h('h2', null, 'Two-step verification'),
        h('p', null, factors.length + ' authenticator app' + (factors.length === 1 ? '' : 's') + ' connected.'),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: async () => {
          if (!window.confirm('Log out on every device and browser?')) return;
          await sb.auth.signOut({ scope: 'global' }); showLogin('Logged out everywhere.');
        } }, 'Log out on all devices'))));
  }

  // ---------- start ----------
  sb.auth.getSession().then(({ data }) => (data.session ? afterLogin() : showLogin()));
})();
