(() => {
  'use strict';
  const form = document.querySelector('[data-demo-form]');
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector('.form-status');
  const notice = document.querySelector('#demo-confirmation');
  const noticeTitle = notice.querySelector('h2');
  const noticeText = notice.querySelector('p');
  const pendingKey = 'crenex.demo.pending.v2';
  const seenPrefix = 'crenex.demo.confirmed.v2.';
  const lifetime = 30 * 60 * 1000;
  const tokenPattern = /^[a-f0-9]{32}$/;
  const url = new URL(window.location.href);
  const track = name => window.crenexAnalytics?.track(name);
  let sending = false;
  let started = false;

  function readPending() {
    try { return JSON.parse(sessionStorage.getItem(pendingKey)); }
    catch (_) { return null; }
  }

  function recent(at) {
    const age = Date.now() - at;
    return Number.isFinite(at) && age >= 0 && age < lifetime;
  }

  function resetButton() {
    sending = false;
    button.disabled = false;
    button.textContent = 'Request a demo';
    form.removeAttribute('aria-busy');
  }

  function showNotice(confirmed) {
    notice.hidden = false;
    notice.dataset.state = confirmed ? 'success' : 'unconfirmed';
    noticeTitle.textContent = confirmed ? 'Thank you. Your request has been submitted.' : 'Need to check your request?';
    noticeText.textContent = confirmed
      ? 'We’ll review your details and follow up by email to arrange the next step.'
      : 'We can’t confirm a submission from this link. You can use the form to request a demo.';
    notice.focus({ preventScroll: true });
    notice.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  const receipt = url.searchParams.get('submission');
  if (receipt !== null || url.searchParams.has('submitted')) {
    const pending = readPending();
    const matching = receipt && tokenPattern.test(receipt) && pending?.id === receipt && recent(pending.at);
    const receiptCookie = 'crenex_demo_saved_' + receipt;
    let saved = false;
    try {
      saved = tokenPattern.test(receipt) && document.cookie.split(';').some(item => item.trim() === receiptCookie + '=1');
      if (saved) document.cookie = receiptCookie + '=; Max-Age=0; Path=/demo.html; Secure; SameSite=Lax';
    } catch (_) {}
    // A redirect, including a canonical redirect, does not establish that a lead was saved.
    const confirmed = saved;
    let firstReceipt = false;
    if (confirmed && matching) {
      try {
        const seenKey = seenPrefix + receipt;
        const seen = sessionStorage.getItem(seenKey);
        sessionStorage.setItem(seenKey, '1');
        sessionStorage.removeItem(pendingKey);
        firstReceipt = !seen;
      } catch (_) {}
    }
    url.searchParams.delete('submission');
    url.searchParams.delete('submitted');
    url.hash = 'demo-confirmation';
    history.replaceState({ ...history.state, crenexDemoConfirmedAt: confirmed ? Date.now() : null }, '', url.pathname + url.search + url.hash);
    showNotice(confirmed);
    if (firstReceipt) track('generate_lead');
  } else if (recent(history.state?.crenexDemoConfirmedAt)) {
    // A refresh of the confirmation must preserve feedback without replaying a conversion.
    showNotice(true);
  }

  function details() {
    return ['name', 'company', 'email', 'operation', 'erp', 'interest'].map(key => form.elements[key].value.trim());
  }

  function hex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function requestId(values) {
    // A private, random seed belongs to this history entry. Only the seed and opaque ID
    // survive navigation. Replaying the same values returns the same ID, edits get a new one.
    let seed = history.state?.crenexDemoSeed;
    if (!seed || !tokenPattern.test(seed)) {
      seed = hex(crypto.getRandomValues(new Uint8Array(16)));
      history.replaceState({ ...history.state, crenexDemoSeed: seed }, '');
    }
    const content = new TextEncoder().encode(JSON.stringify([seed, ...values]));
    const digest = await crypto.subtle.digest('SHA-256', content);
    return hex(new Uint8Array(digest, 0, 16));
  }

  form.addEventListener('input', () => {
    if (!started) { started = true; track('demo_form_start'); }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (navigator.onLine === false) {
      status.textContent = 'You appear to be offline. Reconnect and send your request again. Your details are still in the form.';
      status.setAttribute('role', 'alert');
      track('demo_form_offline');
      return;
    }
    sending = true;
    button.disabled = true;
    button.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    status.setAttribute('role', 'status');
    status.textContent = 'Sending your request…';
    const values = details();
    let id = '';
    if (navigator.cookieEnabled !== false) {
      try { id = await requestId(values); } catch (_) {}
    }
    if (!form.checkValidity() || details().some((value, i) => value !== values[i])) {
      resetButton();
      status.textContent = 'Your details changed. Please review them and send your request again.';
      return;
    }
    form.elements.request_id.value = '';
    if (id) {
      try {
        sessionStorage.setItem(pendingKey, JSON.stringify({ id, at: Date.now() }));
        form.elements.request_id.value = id;
      } catch (_) {}
    }
    // If cookies, storage or cryptography are unavailable, the receiver confirms the saved request in HTML.
    const attribution = window.crenexAnalytics?.attribution() || {};
    form.querySelectorAll('[data-attribution]').forEach(input => {
      input.value = attribution[input.dataset.attribution] || '';
      input.disabled = !input.value;
    });
    track('demo_submit_attempt');
    // Submit the HTML form normally, including when no client-side ID could be stored.
    form.submit();
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted || sending) {
      resetButton();
      status.setAttribute('role', 'status');
      status.textContent = '';
    }
  });
})();
