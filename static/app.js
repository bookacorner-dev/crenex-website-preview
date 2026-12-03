/* Crenex — v21 proposal. Interactions for every page.
   Listeners are delegated once at document level; CX.init(root) renders the dynamic parts,
   so the same script works for the separate pages and for the portable review file. */
(function(){
  'use strict';
  const CX = window.CX = window.CX || {};
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ICON = {
    next:'<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/></svg>',
    spark:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/></svg>'
  };
  const whoTag = k => k === 'ai' ? `<span class="who who--ai">${ICON.spark}Crenex AI</span>` : `<span class="who who--team">${ICON.user}Your team</span>`;
  const focusEl = el => { if (!el) return; if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('tabindex','-1'); el.focus({preventScroll:true}); };

  /* ---------- Hero: example deals ---------- */
  function toggleDeal(btn){
    const row = btn.closest('.dr'), list = row.parentElement;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    list.querySelectorAll('.dr-btn[aria-expanded="true"]').forEach(b => { if (b !== btn){ b.setAttribute('aria-expanded','false'); document.getElementById(b.getAttribute('aria-controls')).hidden = true; b.closest('.dr').classList.remove('is-open'); } });
    btn.setAttribute('aria-expanded', open);
    document.getElementById(btn.getAttribute('aria-controls')).hidden = !open;
    row.classList.toggle('is-open', open);
  }
  function choose(btn){
    const i = +btn.dataset.choice, label = btn.textContent;
    const row = btn.closest('.dr');
    if (row){ // overview row (Marinas exception)
      const now = row.querySelector('.mo--team');
      if (now){ now.classList.add('is-done'); now.querySelector('span:last-child').textContent = `Decided: ${label}. Crenex AI takes it from here.`; }
      row.classList.remove('is-ex'); row.classList.add('is-resolved');
      row.querySelector('.dr-status').textContent = 'Decision recorded. Crenex AI continues';
      const tag = row.querySelector('.dr-btn .who'); if (tag) tag.outerHTML = whoTag('ai');
      btn.parentElement.remove();
      focusEl(now && now.querySelector('span:last-child'));
      return;
    }
    const ex = btn.closest('[data-ex]');
    if (ex){
      ex.classList.add('is-resolved');
      ex.querySelector('.ex-text').innerHTML = `<b>Decision recorded:</b> ${esc(label)}. Crenex AI continues from here.`;
      btn.parentElement.remove();
      focusEl(ex.querySelector('.ex-text'));
    }
  }

  /* ---------- Capabilities: Platform / AI ---------- */
  function setCapMode(cap, mode){
    cap.dataset.mode = mode;
    cap.querySelectorAll('.seg [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const fig = cap.querySelector('.cap-figure');
    if (fig){ fig.querySelector('strong').textContent = mode === 'ai' ? '75%' : '40%'; fig.querySelector('span').textContent = mode === 'ai' ? 'team time freed in total, with Crenex AI added' : 'team time freed with Crenex Platform'; }
  }

  /* ---------- Listing: the operator's own website and the team's view ---------- */
  const L = () => CX.LISTINGS || {};
  const listingState = new WeakMap();
  const fmtDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v||''); if(!m) return v; const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2]-1]; return `${+m[3]} ${mo} ${m[1]}`; };
  function formFields(cfg, item){
    const base = (item.fields || cfg.fields).slice();
    if (!base.some(f => f.type === 'textarea')) base.push({id:'requirements', label:'Your requirements', type:'textarea', value: cfg.reqDefault || ''});
    return base;
  }
  function defaults(cfg, item){
    const v = {};
    formFields(cfg, item).forEach(f => { v[f.id] = String(f.value == null ? '' : f.value); });
    const c = CX.CONTACT || {name:'', email:''};
    v['contact-name'] = c.name; v['contact-email'] = c.email;
    return v;
  }
  function display(f, raw){
    let v = raw;
    if (f.type === 'select'){ const o = f.options.find(o => String(o.value) === String(raw)); v = o ? o.label : raw; }
    if (f.type === 'date') v = fmtDate(raw);
    return v;
  }
  function leadHTML(cfg, item, values, contact, opts){
    const fields = formFields(cfg, item);
    const rows = fields.filter(f => f.type !== 'textarea').map(f => `<dt>${esc(f.label)}</dt><dd>${esc(display(f, values[f.id]))}</dd>`).join('');
    const req = fields.filter(f => f.type === 'textarea').map(f => values[f.id]).filter(Boolean).join(' ');
    return `<article class="lead${opts.fresh ? ' is-new' : ''}"${opts.fresh ? ' tabindex="-1"' : ''}>
      <div class="lead-top"><div><b>${esc(item.name)}</b><small>${esc(item.meta)}</small></div><span class="badge">${opts.fresh ? 'New' : esc(opts.label)}</span></div>
      <p class="lead-from">${esc(opts.when)} from your website · <span>${esc(contact.name)}</span> · <span class="lead-mail">${esc(contact.email)}</span></p>
      <dl>${rows}</dl>
      ${req ? `<blockquote class="lead-req"><small>Requirements, in the customer&rsquo;s words</small>${esc(req)}</blockquote>` : ''}
      <p class="lead-next">${ICON.next}<span><b>Next step:</b> ${esc(cfg.team.next)}</span></p>
    </article>`;
  }
  function leadLine(cfg, item, contact, when){
    return `<article class="lead lead--line"><b>${esc(item.name)}</b><small>${esc(when)} · ${esc(contact.name)}</small></article>`;
  }
  function filtered(cfg, st){
    const q = st.q.trim().toLowerCase();
    return cfg.items.filter(it => {
      const cat = st.cat === 'all' || (cfg.filterBy === 'min' && it.min ? it.min <= +st.cat : it.category === st.cat);
      return cat && (!q || [it.name, it.meta, it.category, ...it.tags].join(' ').toLowerCase().includes(q));
    });
  }
  function resultsHTML(cfg, root, st){
    const items = filtered(cfg, st);
    const art = (it,i) => `<div class="art" aria-hidden="true">${window.listingArt ? window.listingArt(it.kind, cfg.items.indexOf(it), root.dataset.variant+'-'+it.id+'-'+i) : ''}</div>`;
    return `<div class="site-results-head"><b>${esc(cfg.resultsTitle)}</b><span role="status">${items.length} ${items.length===1?'option':'options'}</span></div>
      ${items.length ? `<div class="offers">${items.map((it,i)=>`<button type="button" class="offer" data-l-open="${esc(it.id)}">${art(it,i)}<span class="offer-txt"><b>${esc(it.name)}</b><span>${esc(it.meta)}</span><em>${esc(it.rateLabel)}</em></span></button>`).join('')}</div>` : `<p class="site-empty">No options match. <button type="button" class="site-back" data-l-reset>Show all options</button></p>`}`;
  }
  function fieldHTML(f, value, uid){
    const id = uid + '-' + f.id;
    const req = f.optional ? '' : ' required';
    let input;
    if (f.type === 'select') input = `<select id="${id}" name="${esc(f.id)}"${req}>${f.options.map(o=>`<option value="${esc(o.value)}"${String(o.value)===String(value)?' selected':''}>${esc(o.label)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') input = `<textarea id="${id}" name="${esc(f.id)}" rows="2" maxlength="300"${req}>${esc(value)}</textarea>`;
    else { const b = ['min','max','step'].filter(a => f[a] != null).map(a => ` ${a}="${esc(f[a])}"`).join(''); input = `<input id="${id}" name="${esc(f.id)}" type="${esc(f.type)}" value="${esc(value)}"${b}${req}${f.auto?` autocomplete="${f.auto}"`:''}>`; }
    return `<label class="${f.type==='textarea'?'full':''}" for="${id}">${esc(f.label)}${input}</label>`;
  }
  function renderSite(root, focusTarget){
    const cfg = L()[root.dataset.variant], st = listingState.get(root);
    const site = root.querySelector('.site');
    const uid = 'l-' + root.dataset.variant;
    const art = (it,i) => `<div class="art" aria-hidden="true">${window.listingArt ? window.listingArt(it.kind, cfg.items.indexOf(it), root.dataset.variant+'-'+it.id+'-'+i) : ''}</div>`;
    const top = `<div class="site-top"><div class="site-logo">YOUR LOGO<small>${esc(cfg.brandSubtitle)}</small></div><nav class="site-nav" aria-label="Example website"><span>${esc(cfg.navLabel)}</span><b>Contact</b></nav></div>`;
    let body = '';
    if (st.view === 'list'){
      body = `<div class="site-hero${cfg.photo?' has-photo':''}"><small>${esc(cfg.heroEyebrow)}</small><h4 tabindex="-1">${esc(cfg.heroTitle)}</h4><p>${esc(cfg.heroDescription)}</p></div>
      <form class="site-search" data-l-search role="search" aria-label="Search the example website"><label for="${uid}-q">Search<input id="${uid}-q" type="search" data-l-q value="${esc(st.q)}" placeholder="${esc(cfg.searchPlaceholder)}" autocomplete="off"></label>
      <label for="${uid}-cat">${esc(cfg.filterLabel)}<select id="${uid}-cat" data-l-cat>${cfg.filterOptions.map(o=>`<option value="${esc(o.value)}"${o.value===st.cat?' selected':''}>${esc(o.label)}</option>`).join('')}</select></label><button class="site-btn" type="submit" data-l-submit>Search</button></form>
      <div class="site-body site-results">${resultsHTML(cfg, root, st)}</div>`;
    } else if (st.view === 'detail'){
      const it = st.item;
      body = `<div class="site-body"><button type="button" class="site-back" data-l-back>${esc(cfg.backLabel)}</button>
        <div class="detail">${art(it,'d')}<div><h5 tabindex="-1">${esc(it.name)}</h5><p class="meta">${esc(it.meta)}</p><p>${esc(it.description)}</p>
        <ul class="chips">${it.tags.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><button type="button" class="site-btn" data-l-enquire>${esc(cfg.detailCta)}</button></div></div></div>`;
    } else if (st.view === 'form'){
      const it = st.item, vals = st.drafts[it.id] || (st.drafts[it.id] = defaults(cfg, it));
      const fields = formFields(cfg, it).map(f => fieldHTML(f, vals[f.id], uid)).join('');
      const contact = fieldHTML({id:'contact-name', label:'Your name', type:'text', auto:'name'}, vals['contact-name'], uid) + fieldHTML({id:'contact-email', label:'Work email', type:'email', auto:'email'}, vals['contact-email'], uid);
      body = `<div class="site-body"><button type="button" class="site-back" data-l-detail>Back to ${esc(it.name)}</button>
        <div class="selected">${art(it,'s')}<div><b>${esc(it.name)}</b><span>${esc(it.meta)}</span></div></div>
        <form data-l-form novalidate><h5 tabindex="-1" class="form-h">${esc(cfg.formTitle)}</h5><div class="form-grid">${fields}${contact}</div>
        <p class="form-error" role="alert" hidden></p>
        <div class="actions" style="margin-top:16px"><button class="site-btn" type="submit">Send enquiry</button></div></form></div>`;
    } else {
      body = `<div class="site-body"><div class="sent"><h5 tabindex="-1">${esc(cfg.successTitle)}</h5><p>${esc(cfg.successDescription)}</p>
        <div class="sent-actions"><button type="button" class="site-btn lst-see" data-l-see>See it in your team&rsquo;s view</button><button type="button" class="site-back" data-l-restart>${esc(cfg.restartLabel)}</button></div></div></div>`;
    }
    site.innerHTML = top + body + `<p class="site-power">Powered by Crenex</p>`;
    const stepIndex = {list:0, detail:1, form:2, sent:3}[st.view];
    root.querySelectorAll('.lst-steps li').forEach((li,i) => li.classList.toggle('is-on', i <= stepIndex));
    if (focusTarget) focusEl(site.querySelector(focusTarget));
  }
  function renderTeam(root){
    const cfg = L()[root.dataset.variant], st = listingState.get(root);
    const ex = cfg.example, exItem = cfg.items.find(i => i.id === ex.item);
    const exVals = Object.assign(defaults(cfg, exItem), ex.values);
    const team = root.querySelector('.team-list');
    let html = `<div class="team-h">New enquiries <em>${st.sent.length + 1}</em></div>`;
    st.sent.slice().reverse().forEach((s, i) => {
      html += i === 0 ? leadHTML(cfg, s.item, s.values, {name:s.values['contact-name'], email:s.values['contact-email']}, {fresh:true, when:'Just now'})
                      : leadLine(cfg, s.item, {name:s.values['contact-name']}, 'Earlier today');
    });
    html += st.sent.length ? leadLine(cfg, exItem, ex.contact, ex.when) : leadHTML(cfg, exItem, exVals, ex.contact, {label:'Example', when:ex.when});
    team.innerHTML = html;
  }
  function validate(root, form){
    const err = form.querySelector('.form-error');
    form.querySelectorAll('input,select,textarea').forEach(i => i.setCustomValidity(''));
    const from = form.querySelector('[name="from"]'), to = form.querySelector('[name="to"]');
    if (from && to && from.value && to.value && to.value < from.value){
      const lbl = to.closest('label').firstChild.textContent.trim();
      to.setCustomValidity(/departure/i.test(lbl) ? 'Choose a departure date on or after the arrival date.' : 'Choose an end date on or after the start date.');
    }
    const bad = Array.from(form.querySelectorAll('input,select,textarea')).find(i => !i.checkValidity());
    if (bad){
      const lbl = bad.closest('label').firstChild.textContent.trim();
      err.textContent = `${lbl}: ${bad.validationMessage}`; err.hidden = false;
      bad.setAttribute('aria-invalid','true'); bad.focus();
      return false;
    }
    err.hidden = true;
    return true;
  }
  function readForm(root){
    const st = listingState.get(root), form = root.querySelector('[data-l-form]'); if (!form || !st.item) return;
    const v = st.drafts[st.item.id] || (st.drafts[st.item.id] = {});
    form.querySelectorAll('[name]').forEach(i => { v[i.name] = i.value; });
  }
  function listingAction(root, act, el, ev){
    const st = listingState.get(root), cfg = L()[root.dataset.variant];
    if (act === 'open'){ st.item = cfg.items.find(i => i.id === el.dataset.lOpen); st.view = 'detail'; renderSite(root, 'h5'); }
    else if (act === 'back'){ st.view = 'list'; renderSite(root, '.offer'); }
    else if (act === 'detail'){ readForm(root); st.view = 'detail'; renderSite(root, 'h5'); }
    else if (act === 'enquire'){ st.view = 'form'; renderSite(root, '.form-h'); }
    else if (act === 'restart'){ st.view = 'list'; renderSite(root, 'h4'); }
    else if (act === 'reset'){ st.q = ''; st.cat = 'all'; renderSite(root, '[data-l-q]'); }
    else if (act === 'see'){ const t = root.querySelector('.lead.is-new') || root.querySelector('.team'); t.scrollIntoView({behavior: reduce()?'auto':'smooth', block: window.innerWidth < 960 ? 'start' : 'nearest'}); focusEl(t); }
    else if (act === 'search'){ ev.preventDefault(); st.q = root.querySelector('[data-l-q]').value; st.cat = root.querySelector('[data-l-cat]').value; root.querySelector('.site-results').innerHTML = resultsHTML(cfg, root, st); root.querySelector('[data-l-submit]').focus({preventScroll:true}); }
    else if (act === 'submit'){
      ev.preventDefault(); readForm(root);
      const form = root.querySelector('[data-l-form]');
      if (!validate(root, form)) return;
      st.sent.push({item: st.item, values: Object.assign({}, st.drafts[st.item.id])});
      st.view = 'sent'; renderSite(root, 'h5'); renderTeam(root);
      if (window.innerWidth < 960){ // stacked layout: show the enquiry as your team receives it
        const lead = root.querySelector('.lead.is-new');
        if (lead){ lead.scrollIntoView({behavior: reduce()?'auto':'smooth', block:'center'}); focusEl(lead); }
      }
    }
  }
  function mountListing(root){
    if (!L()[root.dataset.variant]) return;
    listingState.set(root, {view:'list', q:'', cat:'all', item:null, drafts:{}, sent:[]});
    renderSite(root); renderTeam(root);
  }

  /* ---------- Film: English captions on by default, user preference remembered ---------- */
  const CC_KEY = 'crenex-captions-enabled';
  const ccPref = () => { try { const v = localStorage.getItem(CC_KEY); return v === 'false' ? false : v === 'true' ? true : null; } catch(_) { return null; } };
  const ccSave = on => { try { localStorage.setItem(CC_KEY, String(on)); } catch(_) {} };
  const ccTrack = v => Array.from(v.textTracks || []).find(t => t.kind === 'captions' || t.kind === 'subtitles');
  function ccSync(video){
    const t = ccTrack(video); if (!t) return;
    const on = t.mode === 'showing';
    document.querySelectorAll(`[data-caption-target="${video.id}"]`).forEach(b => { b.setAttribute('aria-pressed', on); const s = b.querySelector('.cc-state'); if (s) s.textContent = on ? 'On' : 'Off'; });
  }
  function ccApply(video){
    const t = ccTrack(video); if (!t) return;
    const on = ccPref() !== false;
    video.querySelectorAll('track').forEach(el => { el.default = on; });
    const mode = on ? 'showing' : 'disabled';
    if (t.mode !== mode) t.mode = mode;
    ccSync(video);
  }
  const ccInit = new WeakSet();
  function initVideo(video){
    if (ccInit.has(video)){ ccApply(video); return; }
    ccInit.add(video);
    video.addEventListener('loadedmetadata', () => ccApply(video));
    video.addEventListener('loadeddata', () => ccApply(video));
    if (video.textTracks){
      video.textTracks.addEventListener('addtrack', () => ccApply(video));
      video.textTracks.addEventListener('change', () => {
        const t = ccTrack(video); if (!t) return;
        const on = t.mode === 'showing';
        // A mode that differs from the stored preference came from the viewer (native controls): remember it.
        if (on !== (ccPref() !== false)) ccSave(on);
        ccSync(video);
      });
    }
    ccApply(video);
  }

  /* ---------- Navigation ---------- */
  function closeMenus(){
    document.querySelectorAll('.nav-btn[aria-expanded="true"]').forEach(b => { b.setAttribute('aria-expanded','false'); document.getElementById(b.getAttribute('aria-controls')).classList.remove('is-open'); });
  }
  function closeMobile(focusToggle){
    const mt = document.querySelector('.menu-toggle'); if (!mt) return;
    const m = document.getElementById(mt.getAttribute('aria-controls'));
    if (mt.getAttribute('aria-expanded') === 'true'){ mt.setAttribute('aria-expanded','false'); mt.querySelector('span').textContent = 'Menu'; m.classList.remove('is-open'); if (focusToggle) mt.focus(); }
  }
  CX.closeNav = () => { closeMenus(); closeMobile(false); };
  function selectTab(tb){
    const list = tb.closest('[role="tablist"]');
    list.querySelectorAll('[role="tab"]').forEach(b => { const on = b === tb; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; const p = document.getElementById(b.getAttribute('aria-controls')); if (p) p.hidden = !on; });
  }

  /* ---------- Delegated listeners (bound once) ---------- */
  if (!CX._bound){
    CX._bound = true;
    document.addEventListener('click', e => {
      const t = e.target instanceof Element ? e.target : null; if (!t) return;
      const db = t.closest('.dr-btn'); if (db){ toggleDeal(db); return; }
      const sh = t.closest('.strip-hit'); if (sh){ const s = sh.closest('[data-strips]'); stripsPause(s, true); stripGo(s, sh.closest('.strip')); return; }
      const sp = t.closest('.strips-pause'); if (sp){ const s = sp.parentElement.previousElementSibling; stripsPause(s, sp.getAttribute('aria-pressed') !== 'true'); return; }
      const ip = t.closest('[data-ins]'); if (ip){ insPick(ip); return; }
      const ws = t.closest('[data-week-state]'); if (ws){ const w = ws.closest('[data-week]'); w.dataset.chosen = 'true'; weekSet(w, +ws.dataset.weekState); return; }
      const sm = t.closest('.story [data-mode]'); if (sm){ storyMode(sm.closest('[data-story]'), sm.dataset.mode); return; }
      const qn = t.closest('[data-q-next],[data-q-prev]'); if (qn){ quoteGo(qn.closest('[data-quotes]'), qn.hasAttribute('data-q-next') ? 1 : -1); return; }
      const ch = t.closest('[data-choice]'); if (ch){ choose(ch); return; }
      const mode = t.closest('.seg [data-mode]'); if (mode && mode.closest('.cap')){ setCapMode(mode.closest('.cap'), mode.dataset.mode); return; }
      const lroot = t.closest('.lst-root');
      if (lroot){
        for (const a of ['open','back','detail','enquire','restart','reset','see']){
          const el = t.closest('[data-l-'+a+']'); if (el){ listingAction(lroot, a, el, e); return; }
        }
      }
      const chap = t.closest('.chap');
      if (chap){ const v = chap.closest('.film').querySelector('video'); try { v.currentTime = +chap.dataset.t; const p = v.play(); if (p && p.catch) p.catch(()=>{}); } catch(_){} return; }
      const cc = t.closest('[data-caption-target]');
      if (cc){ const v = document.getElementById(cc.dataset.captionTarget); const tr = v && ccTrack(v); const on = cc.getAttribute('aria-pressed') !== 'true'; ccSave(on); if (tr) tr.mode = on ? 'showing' : 'disabled'; else { cc.setAttribute('aria-pressed', on); cc.querySelector('.cc-state').textContent = on ? 'On' : 'Off'; } if (v) ccSync(v); return; }
      const tb = t.closest('[role="tablist"] [role="tab"]'); if (tb && !tb.closest('.deal-switch')){ selectTab(tb); return; }
      const nb = t.closest('.nav-btn');
      if (nb){ const m = document.getElementById(nb.getAttribute('aria-controls')); const open = nb.getAttribute('aria-expanded') !== 'true'; nb.setAttribute('aria-expanded', open); m.classList.toggle('is-open', open); return; }
      const mt = t.closest('.menu-toggle');
      if (mt){ const m = document.getElementById(mt.getAttribute('aria-controls')); const open = mt.getAttribute('aria-expanded') !== 'true'; mt.setAttribute('aria-expanded', open); mt.querySelector('span').textContent = open ? 'Close' : 'Menu'; m.classList.toggle('is-open', open); return; }
      if (t.closest('.mobile-nav a') || t.closest('.menu a')){ CX.closeNav(); return; }
      if (!t.closest('.has-menu')) closeMenus();
    });
    document.addEventListener('submit', e => {
      const lroot = e.target.closest('.lst-root');
      if (lroot){ if (e.target.matches('[data-l-search]')) listingAction(lroot,'search',e.target,e); else if (e.target.matches('[data-l-form]')) listingAction(lroot,'submit',e.target,e); return; }
      // Commercial demo requests use the production form handler and native POST.
    });
    document.addEventListener('input', e => {
      const lroot = e.target.closest && e.target.closest('.lst-root'); if (!lroot) return;
      const st = listingState.get(lroot);
      if (e.target.matches('[data-l-q]')){ st.q = e.target.value; lroot.querySelector('.site-results').innerHTML = resultsHTML(L()[lroot.dataset.variant], lroot, st); }
      else if (e.target.closest('[data-l-form]')){ e.target.setCustomValidity(''); e.target.removeAttribute('aria-invalid'); readForm(lroot); }
    });
    document.addEventListener('change', e => {
      const lroot = e.target.closest && e.target.closest('.lst-root'); if (!lroot) return;
      const st = listingState.get(lroot);
      if (e.target.matches('[data-l-cat]')){ st.cat = e.target.value; lroot.querySelector('.site-results').innerHTML = resultsHTML(L()[lroot.dataset.variant], lroot, st); }
      else if (e.target.closest('[data-l-form]')) readForm(lroot);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape'){ const hadMenu = document.querySelector('.nav-btn[aria-expanded="true"]'); closeMenus(); if (hadMenu) hadMenu.focus(); closeMobile(true); }
      const tab = e.target.closest && e.target.closest('[role="tab"]');
      if (tab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')){
        const list = Array.from(tab.parentElement.querySelectorAll('[role="tab"]'));
        const i = list.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1);
        const nx = list[(i + list.length) % list.length]; nx.focus(); nx.click(); e.preventDefault();
      }
    });
    const onScroll = () => { const h = document.querySelector('.site-head'); if (h) h.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, {passive:true});
  }

  /* ---------- Hero: five scenes ---------- */
  const STRIP_MS = 7000;
  const stripState = new WeakMap();
  function stripGo(s, strip){
    s.querySelectorAll('.strip').forEach(el => { const on = el === strip; el.classList.toggle('is-active', on); el.querySelector('.strip-hit').setAttribute('aria-pressed', on); });
    const st = stripState.get(s); if (st){ st.t0 = performance.now(); }
  }
  function stripsPause(s, paused){
    const st = stripState.get(s); if (!st) return;
    st.paused = paused;
    const b = s.parentElement.querySelector('.strips-pause'); if (b){ b.setAttribute('aria-pressed', paused); b.querySelector('span').textContent = paused ? 'Play' : 'Pause'; }
    st.t0 = performance.now();
    if (st.sync) st.sync(!paused);
  }
  function stripsMount(s){
    if (stripState.has(s)) return;
    const st = {paused: reduce(), hover:false, t0: performance.now(), raf:null}; stripState.set(s, st);
    const mobile = window.matchMedia('(max-width:640px)');
    const bar = s.parentElement.querySelector('.strips-progress i');
    const canRun = () => document.body.contains(s) && !st.paused && !st.hover && !document.hidden && !mobile.matches;
    const tick = now => {
      st.raf = null;
      if (!canRun()) return;
      st.elapsed = now - st.t0;
      if (bar) bar.style.width = Math.min(100, st.elapsed / STRIP_MS * 100) + '%';
      if (st.elapsed >= STRIP_MS){
        const list = Array.from(s.querySelectorAll('.strip')); const i = list.findIndex(x => x.classList.contains('is-active'));
        stripGo(s, list[(i + 1) % list.length]);
      }
      st.raf = requestAnimationFrame(tick);
    };
    st.sync = (restart = false) => {
      if (!canRun()){
        if (st.raf !== null) cancelAnimationFrame(st.raf);
        st.raf = null;
      } else if (st.raf === null){
        // Unblocked Play restarts the period; temporary blockers keep its progress.
        if (!restart) st.t0 = performance.now() - (st.elapsed || 0);
        st.raf = requestAnimationFrame(tick);
      }
    };
    s.addEventListener('mouseenter', () => { st.hover = true; st.sync(); });
    s.addEventListener('mouseleave', () => { st.hover = false; st.sync(); });
    s.addEventListener('focusin', () => { st.hover = true; st.sync(); });
    s.addEventListener('focusout', () => { st.hover = false; st.sync(); });
    const sync = () => st.sync();
    document.addEventListener('visibilitychange', sync);
    if (mobile.addEventListener) mobile.addEventListener('change', sync);
    else mobile.addListener(sync);
    if (st.paused) stripsPause(s, true); else st.sync();
  }

  /* ---------- Team week ---------- */
  const WEEK = [0, 16, 30];
  const WEEK_LBL = ['of your team’s routine commercial work, freed', 'of routine work freed with Crenex Platform', 'freed in total with Crenex AI added'];
  function weekSet(w, state){
    const revision = w.__weekRevision = (w.__weekRevision || 0) + 1;
    w.dataset.state = state;
    w.querySelectorAll('[data-week-state]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.weekState === state));
    const cells = Array.from(w.querySelectorAll('.week-grid i'));
    const free = WEEK[state];
    // free cells from the end of each day, spread evenly across the five days
    const perDay = [0,0,0,0,0]; for (let k = 0; k < free; k++) perDay[k % 5]++;
    cells.forEach((c, idx) => { const day = Math.floor(idx / 8), hour = idx % 8; c.classList.toggle('is-free', hour >= 8 - perDay[day]); });
    const pct = Math.round(free / 40 * 100);
    const num = w.querySelector('[data-week-num]'); const from = parseInt(num.textContent, 10) || 0;
    w.querySelector('[data-week-lbl]').textContent = WEEK_LBL[state];
    if (reduce()){ num.textContent = pct + '%'; return; }
    const t0 = performance.now(), d = 900;
    const step = now => { if (w.__weekRevision !== revision) return; const k = Math.min(1, (now - t0) / d); const v = Math.round(from + (pct - from) * (1 - Math.pow(1 - k, 3))); num.textContent = v + '%'; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------- Scroll story ---------- */
  function storyMode(st, mode){
    st.dataset.mode = mode;
    st.querySelectorAll('.story-top [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const fig = st.querySelector('.story-fig');
    fig.querySelector('strong').textContent = mode === 'ai' ? '75%' : '40%';
    fig.querySelector('span').textContent = mode === 'ai' ? 'team time freed in total, with Crenex AI added' : 'team time freed with Crenex Platform';
    // replay the active scene so the change is visible
    const sc = st.querySelector('.story-stage .scene.is-active'); if (sc){ sc.classList.remove('is-active'); void sc.offsetWidth; sc.classList.add('is-active'); }
  }
  function storyActivate(st, id){
    st.querySelectorAll('.sstep').forEach(x => x.classList.toggle('is-active', x.dataset.scene === id));
    st.querySelectorAll('.story-stage .scene').forEach(x => x.classList.toggle('is-active', x.dataset.scene === id));
    const inline = st.querySelector(`.sstep[data-scene="${id}"] .sstep-scene .scene`); if (inline) inline.classList.add('is-active');
  }

  /* ---------- Quotes ---------- */
  function quoteGo(q, dir){
    const slides = Array.from(q.querySelectorAll('.qslide')); const i = slides.findIndex(s => !s.hidden);
    const n = (i + dir + slides.length) % slides.length;
    slides.forEach((s, k) => s.hidden = k !== n);
    q.querySelectorAll('.qdots i').forEach((d, k) => d.classList.toggle('on', k === n));
  }

  /* ---------- Reveal-on-view for components that animate once ---------- */
  let io = null;
  function observe(root){
    const els = root.querySelectorAll('[data-week],[data-rev],[data-feed],[data-reveal],[data-ins-stage]');
    const stories = root.querySelectorAll('[data-story]');
    if (!('IntersectionObserver' in window)){
      els.forEach(el => onView(el)); return;
    }
    if (!io) io = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting){ onView(en.target); io.unobserve(en.target); } }), {threshold:.35});
    els.forEach(el => io.observe(el));
    stories.forEach(st => {
      const so = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting) storyActivate(st, en.target.dataset.scene); }), {rootMargin:'-45% 0px -45% 0px'});
      st.querySelectorAll('.sstep').forEach(x => so.observe(x));
      storyActivate(st, st.querySelector('.sstep').dataset.scene);
    });
  }
  function onView(el){
    if (el.matches('[data-week]')) setTimeout(() => { if (!el.dataset.chosen) weekSet(el, 1); }, reduce() ? 0 : 350);
    else if (el.matches('[data-rev]')) el.classList.add('is-in');
    else if (el.matches('[data-feed]')) el.classList.add('is-on');
    else if (el.matches('[data-ins-stage]')) el.closest('.stage-ins').classList.add('is-in');
    else el.classList.add('is-in');
  }

  /* ---------- Connectors: lines are drawn to the measured centre of the rows they join ---------- */
  let wireN = 0, ro = null;
  function rel(el, box){ const b = el.getBoundingClientRect(); return {x:b.left - box.left, y:b.top - box.top, w:b.width, h:b.height, cy:b.top - box.top + b.height / 2}; }
  function fit(svg){ const b = svg.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return null; svg.setAttribute('viewBox', `0 0 ${b.width.toFixed(1)} ${b.height.toFixed(1)}`); svg.removeAttribute('preserveAspectRatio'); return b; }
  const f1 = n => n.toFixed(1);
  function curve(x1, y1, x2, y2){ const m = (x2 - x1) * .5; return `M${f1(x1)} ${f1(y1)} C${f1(x1 + m)} ${f1(y1)} ${f1(x2 - m)} ${f1(y2)} ${f1(x2)} ${f1(y2)}`; }
  function draw(svg, ds){ svg.innerHTML = ds.map(d => `<path d="${d}"/>`).join(''); }
  function wirePipe(p){
    const mid = p.querySelector('.pipe-mid'), svg = mid && mid.querySelector('svg'), hub = mid && mid.querySelector('span'); if (!svg) return;
    const b = fit(svg); if (!b) return;
    const to = p.querySelector('.pipe-end.to').getBoundingClientRect();
    if (to.top >= b.bottom - 2){ hub.style.top = '50%'; draw(svg, [`M${f1(b.width / 2)} 0 V${f1(b.height)}`]); return; }
    const L = [...p.querySelectorAll('.pipe-end:not(.to) li')].map(li => rel(li, b).cy);
    const R = [...p.querySelectorAll('.pipe-end.to li')].map(li => rel(li, b).cy);
    const all = L.concat(R); if (!all.length) return;
    const yh = (Math.min(...all) + Math.max(...all)) / 2, cx = b.width / 2, hw = hub.offsetWidth / 2;
    hub.style.top = yh + 'px';
    draw(svg, L.map(y => curve(0, y, cx - hw + 4, yh)).concat(R.map(y => curve(cx + hw - 4, yh, b.width, y))));
  }
  function wireChan(c){
    const svg = c.querySelector('svg'); if (!svg) return;
    const b = fit(svg); if (!b) return;
    const yd = rel(c.querySelector('.chan-dst'), b).cy;
    draw(svg, [...c.querySelectorAll('.chan-src span')].map(sp => curve(0, rel(sp, b).cy, b.width, yd)));
  }
  function wireArc(dev){
    const svg = dev.querySelector('.dev-arc'); if (!svg || getComputedStyle(svg).display === 'none') return;
    const b = fit(svg); if (!b) return;
    const lap = rel(dev.querySelector('.laptop-screen'), b), ph = rel(dev.querySelector('.phone'), b);
    const card = dev.querySelector('.team-list .lead') || dev.querySelector('.team-list > *');
    const y = card ? Math.min(rel(card, b).y + 30, ph.y + ph.h - 40) : ph.y + ph.h * .3;
    const x1 = lap.x + lap.w + 5, x2 = ph.x - 5, lift = Math.min(80, Math.max(36, (x2 - x1) * .8));
    const id = svg.dataset.arc || (svg.dataset.arc = 'cx-arc-' + (++wireN));
    const d = `M${f1(x1)} ${f1(y)} C${f1(x1 + (x2 - x1) * .25)} ${f1(y - lift)} ${f1(x2 - (x2 - x1) * .25)} ${f1(y - lift)} ${f1(x2)} ${f1(y)}`;
    const ends = `<circle class="end" r="4" cx="${f1(x1)}" cy="${f1(y)}"/><circle class="end" r="4" cx="${f1(x2)}" cy="${f1(y)}"/>`;
    const path = svg.querySelector('path');
    if (path && path.id === id){ path.setAttribute('d', d); svg.querySelectorAll('circle.end').forEach(c => c.remove()); svg.insertAdjacentHTML('beforeend', ends); return; }
    svg.innerHTML = `<path id="${id}" d="${d}"/><circle r="5"><animateMotion dur="2.4s" repeatCount="indefinite"><mpath href="#${id}"/></animateMotion></circle>` + ends;
  }
  const WIRES = [['.pipe', wirePipe], ['.chan', wireChan], ['.devices', wireArc]];
  function wire(root){
    if (ro) ro.disconnect();
    if ('ResizeObserver' in window) ro = new ResizeObserver(ents => requestAnimationFrame(() => ents.forEach(en => en.target.__wire && en.target.__wire(en.target))));
    WIRES.forEach(([sel, fn]) => root.querySelectorAll(sel).forEach(el => {
      el.__wire = fn; fn(el); if (ro) ro.observe(el);
      const tl = el.querySelector('.team-list'); if (tl && 'MutationObserver' in window) new MutationObserver(() => requestAnimationFrame(() => fn(el))).observe(tl, {childList:true});
    }));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => WIRES.forEach(([sel, fn]) => root.querySelectorAll(sel).forEach(fn)));
  }

  /* ---------- Insights: example dashboard by operation ---------- */
  function insPick(btn){
    const sec = btn.closest('.stage-ins'), k = btn.dataset.ins;
    sec.querySelectorAll('[data-ins]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    sec.querySelectorAll('[data-ins-app]').forEach(a => { a.hidden = a.dataset.insApp !== k; });
    if (!reduce()){ sec.classList.remove('is-in'); void sec.offsetWidth; requestAnimationFrame(() => sec.classList.add('is-in')); }
  }

  /* ---------- Render the dynamic parts of a page ---------- */
  CX.init = function(root){
    root = root || document;
    root.querySelectorAll('.lst-root').forEach(mountListing);
    root.querySelectorAll('.film video').forEach(initVideo);
    root.querySelectorAll('[data-strips]').forEach(stripsMount);
    observe(root);
    wire(root);
    const q = CX.query || new URLSearchParams(location.search);
    const op = root.querySelector('#demo-operation'); if (op && q.get('operation')){ op.value = q.get('operation'); }
    const it = root.querySelector('#demo-interest'); if (it && q.get('interest')){ const map = {automation:'Crenex AI',results:'Business impact',insights:'Crenex Insights',cms:'Crenex CMS',integrations:'Integrations with our systems',security:'Security and access'}; it.value = 'I would like to see: ' + (map[q.get('interest')] || q.get('interest')); }
    const h = document.querySelector('.site-head'); if (h) h.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  if (!CX.bundle){
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => CX.init(document)); else CX.init(document);
  }
})();
