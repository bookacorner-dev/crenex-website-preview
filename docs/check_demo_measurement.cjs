// Behavioral checks for the production scripts; no real form, email or Analytics requests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const root = path.join(__dirname, '..');
const demoCode = fs.readFileSync(path.join(root, 'assets/js/demo-form.js'), 'utf8');
const analyticsCode = fs.readFileSync(path.join(root, 'assets/js/analytics.js'), 'utf8');
const pendingKey = 'crenex.demo.pending.v2';
const choiceKey = 'crenex.analytics.choice.v1';
const sourceKey = 'crenex.analytics.source.v2';
const legacySourceKey = 'crenex.analytics.source.v1';
const token = '1234567890abcdef1234567890abcdef';
const time = 1790538000000;
class Node {
  constructor() { this.handlers = {}; this.attrs = {}; this.dataset = {}; this.children = []; this.hidden = false; }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  emit(type, event = {}) { event.preventDefault ||= () => { event.prevented = true; }; event.done = Promise.all((this.handlers[type] || []).map(fn => fn(event))); return event; }
  setAttribute(key, value) { this.attrs[key] = value; }
  removeAttribute(key) { delete this.attrs[key]; }
  appendChild(node) { this.children.push(node); }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
}
function storage(seed = {}, blocked = false) {
  const map = new Map(Object.entries(seed));
  return { map, getItem(k) { if (blocked) throw Error('blocked'); return map.get(k) || null; }, setItem(k, v) { if (blocked) throw Error('blocked'); map.set(k, v); }, removeItem(k) { if (blocked) throw Error('blocked'); map.delete(k); } };
}
function demo({ query = '', seed = {}, blocked = false, online = true, valid = true, state = null, sessionStore, analyticsApi, cookie = '', redirects = 0, cookieEnabled = true, crypto = webcrypto } = {}) {
  const form = new Node(), button = new Node(), status = new Node(), notice = new Node(), title = new Node(), text = new Node(), win = new Node();
  const session = sessionStore || storage(seed, blocked), calls = [];
  const location = new URL('https://crenex.io/demo.html' + query);
  const attribution = ['landing_page','source','medium','campaign'].map(key => Object.assign(new Node(), { dataset: { attribution: key } }));
  form.elements = {};
  for (const [key, value] of Object.entries({request_id:'', name:'Test QA', company:'Test Company', email:'qa@example.org', operation:'data-centres', erp:'', interest:''})) {
    form.elements[key] = { value };
  }
  form.submissions = 0;
  form.submit = () => { form.submissions++; };
  win.performance = { getEntriesByType: () => [{ redirectCount: redirects }] };
  form.querySelector = selector => selector === '.form-status' ? status : button;
  form.querySelectorAll = () => attribution;
  form.checkValidity = () => valid;
  form.reportValidity = () => { form.reported = true; };
  notice.querySelector = selector => selector === 'h2' ? title : text;
  win.location = location;
  win.crenexAnalytics = analyticsApi || { track: name => calls.push(name), attribution: () => ({ source: 'google', landing_page: '/platform.html' }) };
  const history = { state, replaceState(value, _, target) { this.state = value; this.url = target; } };
  const document = { cookie, querySelector: selector => selector === '[data-demo-form]' ? form : notice };
  vm.runInNewContext(demoCode, { window: win, document, sessionStorage: session, history, navigator: { onLine: online, cookieEnabled }, crypto, Uint8Array, TextEncoder, URL, Date: class extends Date { static now() { return time; } } });
  return { form, button, status, notice, title, text, session, calls, history, win, attribution, document };
}
test('a copied legacy success URL never reports a lead', () => {
  const d = demo({query:'?submitted=1'});
  assert.equal(d.notice.dataset.state, 'unconfirmed'); assert.deepEqual(d.calls, []); assert.equal(d.history.url, '/demo.html#demo-confirmation');
});
const pendingSeed = id => ({[pendingKey]: JSON.stringify({ id, at: time-1000 })});
const savedCookie = id => 'crenex_demo_saved_' + id + '=1';

test('a saved request consumes the recent attempt and reports one lead', () => {
  const d = demo({query:'?submission='+token,seed:pendingSeed(token),cookie:savedCookie(token)});
  assert.equal(d.notice.dataset.state,'success'); assert.equal(d.notice.focused,true);
  assert.deepEqual(d.calls,['generate_lead']); assert.equal(d.session.getItem(pendingKey),null);
  assert.match(d.document.cookie,/Max-Age=0/);
  const refresh = demo({state:d.history.state}); assert.equal(refresh.notice.dataset.state,'success'); assert.deepEqual(refresh.calls,[]);
  const replay = demo({query:'?submission='+token}); assert.equal(replay.notice.dataset.state,'unconfirmed'); assert.deepEqual(replay.calls,[]);
});

test('a forged return cannot count, even with the ID of a pending submission', () => {
  const d=demo({query:'?submission='+token,seed:pendingSeed(token)});
  assert.equal(d.notice.dataset.state,'unconfirmed'); assert.deepEqual(d.calls,[]);
  assert.ok(d.session.getItem(pendingKey));
  const other=demo({query:'?submission='+token,seed:pendingSeed(token),cookie:savedCookie('f'.repeat(32))});
  assert.equal(other.notice.dataset.state,'unconfirmed'); assert.deepEqual(other.calls,[]);
});

test('a redirect without a server receipt cannot show success or count, even with a pending ID', () => {
  const d=demo({query:'?submission='+token,seed:pendingSeed(token),redirects:1});
  assert.equal(d.notice.dataset.state,'unconfirmed'); assert.deepEqual(d.calls,[]);
});

test('mismatched, expired and future attempts never count as leads', () => {
  for(const attempt of [{id:'bad',at:time-1000},{id:token,at:time-1800001},{id:token,at:time+1000}]) {
    const d=demo({query:'?submission='+token,seed:{[pendingKey]:JSON.stringify(attempt)},cookie:savedCookie(token)});
    assert.deepEqual(d.calls,[]); assert.equal(d.notice.dataset.state,'success');
  }
});

test('valid submit sends a native POST with an opaque key, preventing concurrent submits', async () => {
  const d=demo(); d.form.emit('input'); d.form.emit('input');
  const first=d.form.emit('submit');
  assert.equal(d.button.disabled,true);
  const duplicate=d.form.emit('submit');
  await Promise.all([first.done,duplicate.done]);
  assert.equal(d.form.submissions,1); assert.deepEqual(d.calls,['demo_form_start','demo_submit_attempt']);
  const saved=JSON.parse(d.session.getItem(pendingKey));
  assert.deepEqual(Object.keys(saved).sort(),['at','id']); assert.match(saved.id,/^[a-f0-9]{32}$/);
  assert.equal(d.form.elements.request_id.value,saved.id);
  assert.doesNotMatch(JSON.stringify(d.history.state),/Test QA|Test Company|qa@example|data-centres/);
  d.win.emit('pageshow',{persisted:true}); assert.equal(d.button.disabled,false); assert.equal(d.form.attrs['aria-busy'],undefined);
});

test('retries after Back or reload reuse the ID, while an edit or a fresh visit starts a new request', async () => {
  const first=demo(); await first.form.emit('submit').done;
  const id=first.form.elements.request_id.value;
  first.win.emit('pageshow',{persisted:true}); await first.form.emit('submit').done;
  assert.equal(first.form.elements.request_id.value,id);
  const reloaded=demo({state:first.history.state,sessionStore:first.session});
  await reloaded.form.emit('submit').done; assert.equal(reloaded.form.elements.request_id.value,id);
  reloaded.win.emit('pageshow',{persisted:true}); reloaded.form.elements.interest.value='A different enquiry';
  await reloaded.form.emit('submit').done; assert.notEqual(reloaded.form.elements.request_id.value,id);
  const fresh=demo(); await fresh.form.emit('submit').done; assert.notEqual(fresh.form.elements.request_id.value,id);
});

test('replaying the POST and its stored receipt counts once', async () => {
  const first=demo(); await first.form.emit('submit').done; const id=first.form.elements.request_id.value;
  const args={query:'?submission='+id,sessionStore:first.session,cookie:savedCookie(id)};
  assert.deepEqual(demo(args).calls,['generate_lead']);
  first.win.emit('pageshow',{persisted:true}); await first.form.emit('submit').done;
  const replay=demo(args); assert.equal(replay.notice.dataset.state,'success'); assert.deepEqual(replay.calls,[]);
});

test('details changed during ID preparation are not sent under an obsolete key', async () => {
  const d=demo(); const event=d.form.emit('submit');
  d.form.elements.interest.value='Edited while preparing'; await event.done;
  assert.equal(d.form.submissions,0); assert.equal(d.button.disabled,false); assert.equal(d.session.getItem(pendingKey),null);
  await d.form.emit('submit').done; assert.equal(d.form.submissions,1);
});

test('offline and invalid forms do not submit or count leads', () => {
  const offline=demo({online:false}); offline.form.emit('submit'); assert.equal(offline.form.submissions,0); assert.match(offline.status.textContent,/offline/); assert.equal(offline.session.getItem(pendingKey),null);
  const invalid=demo({valid:false}); invalid.form.emit('submit'); assert.equal(invalid.form.submissions,0); assert.deepEqual(invalid.calls,[]); assert.equal(invalid.form.reported,true);
});

test('blocked cookies, blocked storage or unavailable cryptography still permits an ordinary POST', async () => {
  for(const opts of [{cookieEnabled:false},{blocked:true},{crypto:{}}]) {
    const d=demo(opts); await d.form.emit('submit').done;
    assert.equal(d.form.submissions,1); assert.equal(d.form.elements.request_id.value,''); assert.equal(d.calls.includes('generate_lead'),false);
  }
  const back=demo({query:'?submitted=1',blocked:true}); assert.equal(back.notice.dataset.state,'unconfirmed'); assert.deepEqual(back.calls,[]);
});
function analytics({choice,query='',hostname='crenex.io',referrer='',blocked=false,pagePath='/demo.html',sessionStore,sessionSeed={},now=time}={}) {
  const win=new Node(), document=new Node(), head=new Node(), body=new Node(), footer=new Node();
  const clock={now,advance(milliseconds){this.now+=milliseconds;}};
  const local=storage(choice ? {[choiceKey]:JSON.stringify(choice)} : {},blocked), session=sessionStore || storage(sessionSeed,blocked);
  const location=new URL('https://'+hostname+pagePath+query); location.reload=()=>{location.reloaded=true;};
  let panel;
  document.title='Crenex demo'; document.referrer=referrer; document.cookie=''; document.head=head; document.body=body;
  document.querySelector=selector=>selector.startsWith('link') ? {href:'https://crenex.io'+pagePath} : footer;
  document.createElement=tag=>{
    const node=new Node(); node.tagName=tag;
    if(tag==='section') {
      panel=node; const reject=Object.assign(new Node(),{dataset:{choice:'denied'}}), allow=Object.assign(new Node(),{dataset:{choice:'granted'}});
      node.querySelectorAll=()=>[reject,allow]; node.querySelector=()=>reject;
    }
    return node;
  };
  // Supply a test ID to exercise consent independently from the external account setup.
  const code=analyticsCode.replace(/const measurementId = '[^']*';/,"const measurementId = 'G-TEST123';");
  vm.runInNewContext(code,{window:win,document,localStorage:local,sessionStorage:session,location,URL,Date:class extends Date{static now(){return clock.now;}}});
  return {win,head,body,footer,panel,local,session,location,document,clock};
}
test('no tag or analytics events before consent, including after rejection',()=>{
  const a=analytics(); assert.equal(a.head.children.length,0); assert.equal(a.panel.hidden,false); assert.equal(a.win.crenexAnalytics.track('generate_lead'),false); assert.equal(a.session.getItem(sourceKey),null);
  a.panel.querySelectorAll()[0].emit('click'); assert.equal(a.head.children.length,0); assert.equal(a.panel.hidden,true);
  const next=analytics({choice:{value:'denied',at:time-1000}}); assert.equal(next.head.children.length,0); assert.equal(next.panel.hidden,true);
});
test('consent loads one tag and canonical-only page data; form fields and unknown events are excluded',()=>{
  const a=analytics({query:'?email=secret@example.com&submission=private-token&utm_source=google&utm_medium=cpc&utm_campaign=leasing_2026',referrer:'https://search.example/query?email=secret@example.com'});
  a.panel.querySelectorAll()[1].emit('click'); assert.equal(a.head.children.length,1);
  assert.equal(a.win.crenexAnalytics.track('generate_lead'),true); assert.equal(a.win.crenexAnalytics.track('email'),false);
  const data=JSON.stringify(a.win.dataLayer); assert.equal(data.includes('secret'),false); assert.equal(data.includes('private-token'),false); assert.equal(data.includes('leasing_2026'),true);
  assert.equal(a.win.crenexAnalytics.attribution().landing_page,'/demo.html');
  a.panel.querySelectorAll()[1].emit('click'); assert.equal(a.head.children.length,1);
});
test('revoking consent disables analytics and clears source context',()=>{
  const a=analytics({choice:{value:'granted',at:time-1000}}); assert.equal(a.head.children.length,1);
  a.panel.querySelectorAll()[0].emit('click'); assert.equal(a.win['ga-disable-G-TEST123'],true); assert.equal(a.win.crenexAnalytics.track('generate_lead'),false); assert.equal(a.session.getItem(sourceKey),null); assert.equal(a.location.reloaded,true);
});
test('expired, malformed or future consent is not accepted',()=>{
  for(const choice of [{value:'granted',at:time-181*86400000},{value:'granted',at:time+1000},{value:'surprise',at:time}]) {
    const a=analytics({choice}); assert.equal(a.head.children.length,0); assert.equal(a.panel.hidden,false);
  }
});
test('local preview never sends Analytics and unusual campaign values are not forwarded',()=>{
  const local=analytics({hostname:'localhost',choice:{value:'granted',at:time-1000}}); assert.equal(local.head.children.length,0);
  const a=analytics({query:'?utm_source=person@example.com&utm_campaign=Alice%20Smith',choice:{value:'granted',at:time-1000}});
  assert.equal(JSON.stringify(a.win.dataLayer).includes('Alice'),false); assert.equal(JSON.stringify(a.win.dataLayer).includes('person@'),false);
});

const grantedChoice = {value:'granted',at:time-1000};
function commands(a) { return JSON.parse(JSON.stringify((a.win.dataLayer || []).map(args=>Array.from(args)))); }
function config(a) { return commands(a).find(args=>args[0]==='config')?.[2]; }
function eventNames(a) { return commands(a).filter(args=>args[0]==='event').map(args=>args[1]); }
test('only links to the demo or its form count as demo calls to action', () => {
  function clickLink(context, href, placement) {
    const link = {
      href: new URL(href, context.location).href,
      closest: selector => selector === placement ? {} : null
    };
    context.document.emit('click', {
      target: { closest: selector => selector === 'a[href]' ? link : null }
    });
  }
  const onDemo = analytics({choice: grantedChoice});
  for (const href of ['#main', '#demo-confirmation', '/workflow.html#demo-form', 'https://example.com/demo.html']) {
    clickLink(onDemo, href);
  }
  assert.deepEqual(eventNames(onDemo), ['page_view']);
  clickLink(onDemo, '#demo-form');
  clickLink(onDemo, '/demo.html', 'header');
  assert.deepEqual(eventNames(onDemo), ['page_view', 'demo_cta_click', 'demo_cta_click']);

  const onVertical = analytics({choice: grantedChoice, pagePath: '/gpu-infrastructure.html'});
  clickLink(onVertical, '#main');
  clickLink(onVertical, '/demo.html?operation=gpu-infrastructure', 'footer');
  assert.deepEqual(eventNames(onVertical), ['page_view', 'demo_cta_click']);
  const [, , params] = commands(onVertical).find(args => args[1] === 'demo_cta_click');
  assert.equal(params.page_path, '/gpu-infrastructure.html');
  assert.equal(params.placement, 'footer');
});
function noCampaignOverrides(a) {
  assert.deepEqual(Object.keys(config(a)).filter(key=>key.startsWith('campaign_')),[]);
}

test('Google, Bing and other referrers use native attribution without invented campaign fields',async()=>{
  for(const origin of ['https://www.google.com','https://www.bing.com','https://partner.example']) {
    const a=analytics({choice:grantedChoice,referrer:origin+'/search?q=private-search&email=private@example.com'});
    noCampaignOverrides(a);
    assert.equal(config(a).page_referrer,origin);
    assert.equal(a.win.crenexAnalytics.attribution().source,new URL(origin).hostname);
    assert.equal(a.win.crenexAnalytics.attribution().medium,'');
    assert.equal(JSON.stringify(commands(a)).includes('private'),false);
    const d=demo({analyticsApi:a.win.crenexAnalytics}); await d.form.emit('submit').done;
    assert.equal(d.attribution.find(input=>input.dataset.attribution==='medium').disabled,true);
  }
});

test('direct visits have no overrides; missing context on internal or provider entries is not guessed',()=>{
  const direct=analytics({choice:grantedChoice}); noCampaignOverrides(direct);
  assert.equal(direct.win.crenexAnalytics.attribution().source,'(direct)');
  assert.equal(direct.win.crenexAnalytics.attribution().medium,'(none)');
  for(const referrer of ['https://crenex.io/platform.html','https://www.crenex.io/','https://formsubmit.co/verify','https://www.formsubmit.co/verify']) {
    const a=analytics({choice:grantedChoice,referrer}); noCampaignOverrides(a);
    assert.equal(config(a).page_referrer,'');
    assert.equal(a.win.crenexAnalytics.attribution().source,'');
    assert.equal(a.win.crenexAnalytics.attribution().medium,'');
  }
});

test('explicit campaigns survive internal navigation; a new untagged external arrival replaces them',()=>{
  const shared=storage();
  const landing=analytics({choice:grantedChoice,pagePath:'/data-centres.html',query:'?utm_source=newsletter&utm_medium=email&utm_campaign=dc_2026',sessionStore:shared});
  const next=analytics({choice:grantedChoice,referrer:'https://crenex.io/data-centres.html',sessionStore:shared});
  for(const a of [landing,next]) {
    assert.equal(config(a).campaign_source,'newsletter');
    assert.equal(config(a).campaign_medium,'email');
    assert.equal(config(a).campaign_name,'dc_2026');
    assert.equal(a.win.crenexAnalytics.attribution().landing_page,'/data-centres.html');
  }
  const external=analytics({choice:grantedChoice,pagePath:'/coworking.html',referrer:'https://www.bing.com/search?q=coworking',sessionStore:shared});
  noCampaignOverrides(external);
  assert.equal(external.win.crenexAnalytics.attribution().source,'www.bing.com');
  assert.equal(external.win.crenexAnalytics.attribution().medium,'');
  assert.equal(external.win.crenexAnalytics.attribution().campaign,'');
  assert.equal(external.win.crenexAnalytics.attribution().landing_page,'/coworking.html');
});

test('native referrer context survives internal navigation without becoming a manual campaign',()=>{
  const shared=storage();
  analytics({choice:grantedChoice,pagePath:'/specialty-leasing.html',referrer:'https://www.google.com/search?q=software',sessionStore:shared});
  const next=analytics({choice:grantedChoice,referrer:'https://crenex.io/specialty-leasing.html',sessionStore:shared});
  noCampaignOverrides(next);
  assert.equal(config(next).page_referrer,'');
  assert.equal(next.win.crenexAnalytics.attribution().source,'www.google.com');
  assert.equal(next.win.crenexAnalytics.attribution().medium,'');
  assert.equal(next.win.crenexAnalytics.attribution().landing_page,'/specialty-leasing.html');
});

test('partial UTM campaigns set only supplied valid fields and replace old context, including medium-only entries',()=>{
  for(const [query,key,value] of [['?utm_source=partner','campaign_source','partner'],['?utm_medium=email','campaign_medium','email'],['?utm_campaign=launch','campaign_name','launch']]) {
    const shared=storage();
    analytics({choice:grantedChoice,query:'?utm_source=old_source&utm_medium=cpc&utm_campaign=old_campaign',sessionStore:shared});
    const a=analytics({choice:grantedChoice,query,sessionStore:shared,referrer:'https://crenex.io/platform.html'});
    assert.deepEqual(Object.keys(config(a)).filter(field=>field.startsWith('campaign_')),[key]);
    assert.equal(config(a)[key],value);
    assert.equal(JSON.stringify(commands(a)).includes('old_campaign'),false);
  }
});

test('late consent on the same page retains permitted entry codes but stores nothing beforehand',()=>{
  const a=analytics({query:'?utm_source=partner&utm_medium=email&utm_campaign=launch&email=private@example.com',referrer:'https://partner.example/path?secret=private'});
  assert.equal(a.session.getItem(sourceKey),null); assert.equal(a.head.children.length,0);
  a.location.search=''; // Other page code can clean a URL before the visitor consents.
  a.panel.querySelectorAll()[1].emit('click');
  assert.equal(config(a).campaign_source,'partner'); assert.equal(config(a).campaign_medium,'email');
  assert.equal(config(a).page_referrer,'https://partner.example');
  assert.equal(JSON.stringify(commands(a)).includes('private'),false);
  assert.equal(a.session.getItem(sourceKey).includes('private'),false);
  a.panel.querySelectorAll()[1].emit('click');
  assert.deepEqual(eventNames(a),['page_view']);
});

test('consent after an unconsented navigation does not reconstruct or invent the earlier campaign',()=>{
  const shared=storage();
  analytics({pagePath:'/platform.html',query:'?utm_source=private_campaign&utm_medium=email',sessionStore:shared});
  assert.equal(shared.getItem(sourceKey),null);
  const next=analytics({referrer:'https://crenex.io/platform.html',sessionStore:shared});
  next.panel.querySelectorAll()[1].emit('click'); noCampaignOverrides(next);
  assert.equal(next.win.crenexAnalytics.attribution().source,'');
  assert.equal(next.win.crenexAnalytics.attribution().campaign,'');
  assert.equal(JSON.stringify(commands(next)).includes('private_campaign'),false);
});

test('the real analytics and form scripts retain an explicit campaign through a verified server receipt',async()=>{
  const shared=storage();
  analytics({choice:grantedChoice,pagePath:'/platform.html',query:'?utm_source=partner&utm_medium=email&utm_campaign=launch',sessionStore:shared});
  const formAnalytics=analytics({choice:grantedChoice,referrer:'https://crenex.io/platform.html',sessionStore:shared});
  const form=demo({sessionStore:shared,analyticsApi:formAnalytics.win.crenexAnalytics});
  await form.form.emit('submit').done;
  const id=JSON.parse(shared.getItem(pendingKey)).id;
  const query='?submission='+id;
  const returned=analytics({choice:grantedChoice,query,referrer:'https://crenex.io/api/demo-request.php',sessionStore:shared});
  const receipt=demo({query,sessionStore:shared,analyticsApi:returned.win.crenexAnalytics,cookie:savedCookie(id)});
  assert.equal(receipt.notice.dataset.state,'success');
  assert.deepEqual(eventNames(returned),['page_view','generate_lead']);
  assert.equal(config(returned).campaign_source,'partner'); assert.equal(config(returned).page_referrer,'');
  assert.equal(returned.win.crenexAnalytics.attribution().landing_page,'/platform.html');
  assert.equal(JSON.stringify(commands(returned)).includes(id),false);
  assert.equal(JSON.stringify(commands(returned)).includes('formsubmit'),false);
  demo({state:receipt.history.state,sessionStore:shared,analyticsApi:returned.win.crenexAnalytics});
  assert.equal(eventNames(returned).filter(name=>name==='generate_lead').length,1);
});

test('an unconsented confirmed return stays functional and is never replayed after later consent',()=>{
  const shared=storage({[pendingKey]:JSON.stringify({id:token,at:time-1000})});
  const query='?submission='+token;
  const a=analytics({query,referrer:'https://crenex.io/api/demo-request.php',sessionStore:shared});
  const receipt=demo({query,sessionStore:shared,analyticsApi:a.win.crenexAnalytics,cookie:savedCookie(token)});
  assert.equal(receipt.notice.dataset.state,'success'); assert.equal(shared.getItem(pendingKey),null);
  assert.equal(a.head.children.length,0); assert.deepEqual(eventNames(a),[]);
  a.panel.querySelectorAll()[1].emit('click');
  assert.deepEqual(eventNames(a),['page_view']); noCampaignOverrides(a);
});

test('legacy inferred records, expired records and malformed context never become campaign overrides',()=>{
  const legacy={[legacySourceKey]:JSON.stringify({at:time-1000,landing_page:'/platform.html',source:'google',medium:'referral',campaign:'old'})};
  const a=analytics({choice:grantedChoice,sessionSeed:legacy,referrer:'https://crenex.io/platform.html'});
  noCampaignOverrides(a); assert.equal(a.session.getItem(legacySourceKey),null);
  const base={at:time-1000,landing_page:'/platform.html',referrer:'',direct:false,campaign:{source:'old_source',medium:'email',name:'old'}};
  for(const value of ['not-json',JSON.stringify({...base,at:time-1800000}),JSON.stringify({...base,at:time+1000}),JSON.stringify({...base,landing_page:'/demo.html?email=private@example.com'})]) {
    const invalid=analytics({choice:grantedChoice,sessionSeed:{[sourceKey]:value},referrer:'https://crenex.io/platform.html'});
    noCampaignOverrides(invalid); assert.equal(JSON.stringify(commands(invalid)).includes('old_source'),false);
    assert.equal(invalid.session.getItem(sourceKey).includes('private'),false);
  }
});

test('blocked storage does not prevent consented measurement of the current explicit campaign',()=>{
  const a=analytics({blocked:true,query:'?utm_source=partner&utm_medium=email'});
  a.panel.querySelectorAll()[1].emit('click');
  assert.equal(a.head.children.length,1); assert.equal(config(a).campaign_source,'partner');
  assert.equal(config(a).campaign_medium,'email');
});

const attributionIdleLimit=30*60*1000;
test('an idle open page expires local attribution without extending or withdrawing consent',async()=>{
  const a=analytics({choice:grantedChoice,query:'?utm_source=partner&utm_medium=email&utm_campaign=launch'});
  const consent=a.local.getItem(choiceKey);
  a.clock.advance(attributionIdleLimit-1);
  assert.equal(a.win.crenexAnalytics.attribution().source,'partner');
  assert.equal(JSON.parse(a.session.getItem(sourceKey)).at,time);
  a.clock.advance(1);
  assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
  assert.equal(a.session.getItem(sourceKey),null);
  assert.equal(a.local.getItem(choiceKey),consent);
  assert.equal(a.win['ga-disable-G-TEST123'],false);
  assert.deepEqual(eventNames(a),['page_view']);
  // The actual form omits stale fields and remains usable after the page idles.
  a.clock.advance(1);
  const form=demo({analyticsApi:a.win.crenexAnalytics});
  await form.form.emit('submit').done; assert.equal(form.form.submissions,1);
  assert.equal(form.attribution.every(input=>input.disabled===true),true);
  assert.deepEqual(eventNames(a),['page_view','demo_submit_attempt']);
  assert.equal(a.session.getItem(sourceKey),null);
});

test('a consented event renews active attribution and preserves its landing on navigation',()=>{
  const shared=storage();
  const a=analytics({choice:grantedChoice,pagePath:'/specialty-leasing.html',query:'?utm_source=partner&utm_medium=email&utm_campaign=launch',sessionStore:shared});
  a.clock.advance(25*60*1000);
  assert.equal(a.win.crenexAnalytics.track('demo_cta_click','content'),true);
  assert.equal(JSON.parse(shared.getItem(sourceKey)).at,a.clock.now);
  assert.equal(JSON.parse(shared.getItem(sourceKey)).landing_page,'/specialty-leasing.html');
  a.clock.advance(10*60*1000);
  assert.equal(a.win.crenexAnalytics.attribution().campaign,'launch');
  const next=analytics({choice:grantedChoice,referrer:'https://crenex.io/specialty-leasing.html',sessionStore:shared,now:a.clock.now});
  assert.equal(config(next).campaign_source,'partner');
  assert.equal(config(next).campaign_medium,'email');
  assert.equal(next.win.crenexAnalytics.attribution().landing_page,'/specialty-leasing.html');
});

test('an event after the idle boundary cannot revive expired in-page campaign or referrer context',()=>{
  for(const entry of [{query:'?utm_source=partner&utm_medium=email&utm_campaign=launch'},{referrer:'https://www.google.com/search?q=software'}]) {
    const shared=storage();
    const a=analytics({choice:grantedChoice,pagePath:'/specialty-leasing.html',sessionStore:shared,...entry});
    a.clock.advance(attributionIdleLimit+1);
    // Exercise event-first expiry, before any getter has cleared the source.
    assert.equal(a.win.crenexAnalytics.track('demo_cta_click','content'),true);
    assert.equal(shared.getItem(sourceKey),null);
    assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
    a.panel.querySelectorAll()[1].emit('click');
    assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
    assert.deepEqual(eventNames(a),['page_view','demo_cta_click']);
    // A later internal page can establish its own context, but cannot recover the old source.
    const next=analytics({choice:grantedChoice,referrer:'https://crenex.io/specialty-leasing.html',sessionStore:shared,now:a.clock.now});
    noCampaignOverrides(next);
    assert.equal(next.win.crenexAnalytics.attribution().source,'');
    assert.equal(next.win.crenexAnalytics.attribution().medium,'');
    assert.equal(next.win.crenexAnalytics.attribution().campaign,'');
    assert.equal(next.win.crenexAnalytics.attribution().landing_page,'/demo.html');
  }
});

test('unsupported events and withdrawn consent do not renew attribution',()=>{
  const a=analytics({choice:grantedChoice,query:'?utm_source=partner'});
  a.clock.advance(attributionIdleLimit-1);
  assert.equal(a.win.crenexAnalytics.track('unknown_event'),false);
  assert.equal(JSON.parse(a.session.getItem(sourceKey)).at,time);
  a.clock.advance(1);
  assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
  assert.deepEqual(eventNames(a),['page_view']);
  const withdrawn=analytics({choice:grantedChoice,query:'?utm_source=partner'});
  withdrawn.clock.advance(10*60*1000);
  withdrawn.panel.querySelectorAll()[0].emit('click');
  const consent=withdrawn.local.getItem(choiceKey);
  withdrawn.clock.advance(25*60*1000);
  assert.equal(withdrawn.win.crenexAnalytics.track('demo_form_start'),false);
  assert.deepEqual(Object.keys(withdrawn.win.crenexAnalytics.attribution()),[]);
  assert.equal(withdrawn.session.getItem(sourceKey),null);
  assert.equal(withdrawn.local.getItem(choiceKey),consent);
  assert.equal(JSON.parse(consent).value,'denied');
  assert.equal(withdrawn.win['ga-disable-G-TEST123'],true);
});

test('blocked storage retains active in-memory context but respects the idle boundary',()=>{
  const a=analytics({blocked:true,query:'?utm_source=partner&utm_medium=email'});
  a.panel.querySelectorAll()[1].emit('click');
  a.clock.advance(25*60*1000);
  assert.equal(a.win.crenexAnalytics.track('demo_form_start'),true);
  a.clock.advance(attributionIdleLimit-1);
  assert.equal(a.win.crenexAnalytics.attribution().source,'partner');
  a.clock.advance(1);
  assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
  assert.equal(a.win.crenexAnalytics.track('demo_submit_attempt'),true);
  assert.deepEqual(Object.keys(a.win.crenexAnalytics.attribution()),[]);
  assert.equal(a.win['ga-disable-G-TEST123'],false);
});
