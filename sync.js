/* بيتي – مزامنة Supabase
   - الأصناف والأرشيف: صف لكل صنف في bayti_items
   - التصنيفات والأيقونات والأوض: bayti_meta
   - التخزين المحلي (IndexedDB) يفضل شغال، فالتطبيق يفتح ويشتغل من غير نت
     والتغييرات بتترفع أول ما النت يرجع.
   - آخر تعديل هو اللي يكسب (مناسب لشخص/أسرة بيعدّلوا مش في نفس اللحظة). */
(() => {
  'use strict';
  const C = window.BAYTI_CONFIG || {};
  const enabled = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase);
  const J = JSON.stringify;
  const q = s => document.querySelector(s);
  const say = m => { try { toast(m); } catch (e) {} };
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} }
  };

  let sb = null, user = null, state = enabled ? 'out' : 'off', errMsg = '';
  let last = { it: new Map(), ar: new Map(), meta: {} };
  let stamps = { i: {}, m: {} };
  let dirty = false, applying = false, pushing = false, syncing = false, ver = 0, timer = 0;

  /* ---------- حالة محلية خاصة بالمستخدم ---------- */
  const kStamps = () => 'bsync_st_' + user.id;
  const kDirty = () => 'bsync_dirty_' + user.id;
  const saveStamps = () => ls.set(kStamps(), J(stamps));
  const setDirty = b => { dirty = b; if (user) b ? ls.set(kDirty(), '1') : ls.del(kDirty()); };

  /* ---------- لقطة من حالة التطبيق ---------- */
  const hasId = x => x && x.id !== undefined && x.id !== null;
  function snap() {
    const it = new Map(), ar = new Map();
    items.filter(hasId).forEach(x => it.set(String(x.id), J(x)));
    arch.filter(hasId).forEach(x => ar.set(String(x.id), J(x)));
    return { it, ar, meta: { cats: J(cats), cic: J(cic), rooms: J(rooms), needs: J(needs) } };
  }

  /* ---------- حالة الأيقونة والنافذة ---------- */
  function setState(s, msg) {
    state = s; errMsg = msg || '';
    const d = q('#sy-dot');
    if (d) d.style.background = { ok: '#34D399', busy: '#FBBF24', err: '#F87171', out: '#8CA6A3', off: 'transparent' }[s] || 'transparent';
    renderDlg();
  }
  function stateText() {
    if (state === 'off') return 'المزامنة مش مفعّلة (ملف config.js فاضي)';
    if (state === 'out') return 'مش مسجّل دخول – البيانات على الجهاز بس';
    if (state === 'busy') return 'جاري المزامنة…';
    if (state === 'err') return 'تعذرت المزامنة: ' + errMsg;
    if (!navigator.onLine) return 'مفيش نت – التغييرات هتترفع أول ما يرجع';
    return dirty ? 'في تغييرات في الطريق للسحابة…' : 'كل بياناتك متزامنة ✓';
  }

  /* ---------- واجهة المستخدم (بتتحقن من الكود) ---------- */
  function mountUI() {
    const acts = q('.hdr-acts'), bk = q('#bk');
    if (acts && bk && !q('#sy')) {
      const b = document.createElement('button');
      b.className = 'ib'; b.id = 'sy'; b.title = 'الحساب والمزامنة'; b.setAttribute('aria-label', 'الحساب والمزامنة');
      b.style.position = 'relative';
      b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 10a6 6 0 0 0-11.7-1.5A4.5 4.5 0 0 0 7 18h11a4 4 0 0 0 0-8z"/></svg><span id="sy-dot" style="position:absolute;top:6px;inset-inline-end:6px;width:9px;height:9px;border-radius:50%;background:transparent;border:1.5px solid rgba(255,255,255,.6)"></span>';
      acts.insertBefore(b, bk);
      b.onclick = () => { q('#syov').classList.add('on'); renderDlg(); };
    }
    if (!q('#syov')) {
      const o = document.createElement('div');
      o.className = 'ov'; o.id = 'syov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
      o.innerHTML = '<div class="sheet"><h2>الحساب والمزامنة</h2><div id="sybody"></div><div class="act"><button class="btn" id="sycl" type="button">قفل</button></div></div>';
      document.body.appendChild(o);
      o.querySelector('#sycl').onclick = () => { o.classList.remove('on'); renderDlg(); };
      o.addEventListener('click', e => { if (e.target === o) { o.classList.remove('on'); renderDlg(); } });
    }
    setState(state, errMsg);
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function renderDlg() {
    const b = q('#sybody');
    if (!b) return;
    const ov = q('#syov');
    if (!ov || !ov.classList.contains('on')) { b.innerHTML = ''; return; } // مفيش فورم دخول في الصفحة غير لما الشيت يتفتح
    if (state === 'off') {
      b.innerHTML = '<p class="hint">المزامنة مع Supabase مش متفعّلة. افتح ملف <b dir="ltr">config.js</b> وحط <b dir="ltr">SUPABASE_URL</b> و<b dir="ltr">SUPABASE_ANON_KEY</b> (المفتاح العام anon بس)، وارفع الملف تاني.</p>';
      return;
    }
    if (!user) {
      b.innerHTML =
        '<p class="hint" style="margin-bottom:12px">سجّل دخول بنفس الحساب على كل أجهزتك (أو مع أسرتك) عشان نفس البيانات تظهر في كل مكان.</p>' +
        '<div class="f"><label for="sy-em">الإيميل</label><input id="sy-em" type="email" dir="ltr" autocomplete="email" inputmode="email"></div>' +
        '<div class="f"><label for="sy-pw">كلمة السر (6 حروف على الأقل)</label><input id="sy-pw" type="password" dir="ltr" autocomplete="current-password"></div>' +
        '<p class="hint" id="sy-msg" style="min-height:20px;color:var(--er)">' + esc(errMsg) + '</p>' +
        '<div class="act"><button class="btn p" id="sy-in" type="button">دخول</button><button class="btn" id="sy-up" type="button">إنشاء حساب</button></div>';
      q('#sy-in').onclick = () => auth(false);
      q('#sy-up').onclick = () => auth(true);
      return;
    }
    b.innerHTML =
      '<p style="margin:0 0 6px"><b>داخل بحساب:</b> <span dir="ltr">' + esc(user.email || '') + '</span></p>' +
      '<p class="hint" id="sy-st" style="margin:0 0 14px">' + esc(stateText()) + '</p>' +
      '<div class="act" style="margin-top:0"><button class="btn p" id="sy-now" type="button">مزامنة الآن</button><button class="btn d" id="sy-out" type="button">تسجيل خروج</button></div>' +
      '<p class="hint" style="margin-top:12px">تسجيل الخروج بيسيب نسخة البيانات على الجهاز ومش بيمسح حاجة من السحابة.</p>';
    q('#sy-now').onclick = () => syncNow();
    q('#sy-out').onclick = signOut;
  }

  /* ---------- تسجيل الدخول ---------- */
  async function auth(signup) {
    const em = q('#sy-em').value.trim(), pw = q('#sy-pw').value, msg = q('#sy-msg');
    if (!em || pw.length < 6) { msg.textContent = 'اكتب إيميل صحيح وكلمة سر 6 حروف على الأقل'; return; }
    msg.style.color = 'var(--mu)'; msg.textContent = 'لحظة…';
    try {
      const r = signup ? await sb.auth.signUp({ email: em, password: pw }) : await sb.auth.signInWithPassword({ email: em, password: pw });
      if (r.error) throw r.error;
      if (!r.data.session) { msg.textContent = 'اتبعتلك إيميل تأكيد. اضغط على اللينك وبعدين سجّل دخول.'; return; }
      await onUser(r.data.session.user);
    } catch (e) {
      msg.style.color = 'var(--er)';
      const t = String(e.message || e);
      msg.textContent = /invalid login/i.test(t) ? 'الإيميل أو كلمة السر غلط' : /already registered/i.test(t) ? 'الإيميل ده مسجّل قبل كده، اضغط دخول' : t;
    }
  }
  async function signOut() {
    try { await sb.auth.signOut(); } catch (e) {}
    clearTimeout(timer); user = null; setState('out');
  }

  async function onUser(u) {
    user = u;
    const owner = ls.get('bsync_owner');
    if (owner && owner !== u.id && (items.length || arch.length)) {
      if (!confirm('البيانات اللي على الجهاز دا تخص حساب تاني. تمسحها وتبدأ بحساب ده؟ (اضغط إلغاء للخروج)')) { await signOut(); return; }
      items = []; arch = []; rooms = []; needs = []; cic = {}; cats = Object.keys(BASE);
      applying = true; save(); applying = false; render();
    }
    ls.set('bsync_owner', u.id);
    try { stamps = JSON.parse(ls.get(kStamps()) || 'null') || { i: {}, m: {} }; } catch (e) { stamps = { i: {}, m: {} }; }
    if (!stamps.i) stamps = { i: {}, m: {} };
    dirty = ls.get(kDirty()) === '1';
    const first = !ls.get(kStamps());
    await syncNow(dirty ? 'localwins' : first ? 'merge' : 'replace');
  }

  /* ---------- المزامنة ---------- */
  async function syncNow(mode) {
    if (!sb || !user || syncing) return;
    syncing = true; setState('busy');
    try {
      const keep = await pull(mode || (dirty ? 'localwins' : 'replace'));
      if (keep) { last = keep; }
      if (dirty || mode === 'merge' || mode === 'localwins') { await push(); }
      setState('ok');
    } catch (e) {
      console.warn('sync', e);
      setState('err', navigator.onLine ? (e.message || 'خطأ غير معروف') : 'مفيش نت');
    } finally { syncing = false; }
  }

  /* ---------- سحب ---------- */
  async function pull(mode) {
    const hd = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('bayti_items').select('kind,id,updated_at').order('kind').order('id').range(from, from + 999);
      if (error) throw error;
      hd.push(...data);
      if (data.length < 1000) break;
    }
    const { data: mh, error: me } = await sb.from('bayti_meta').select('k,updated_at');
    if (me) throw me;

    const remoteKeys = new Set(), need = { item: [], arch: [] };
    hd.forEach(r => {
      const key = r.kind + '|' + r.id;
      remoteKeys.add(key);
      if (stamps.i[key] !== Date.parse(r.updated_at)) need[r.kind].push(r.id);
    });
    const gone = Object.keys(stamps.i).filter(k => !remoteKeys.has(k));
    const needMeta = mh.filter(r => stamps.m[r.k] !== Date.parse(r.updated_at)).map(r => r.k);
    const changed = need.item.length || need.arch.length || gone.length || needMeta.length;
    if (!changed) return mode === 'replace' ? null : lastFrom(snap(), remoteKeys, mode);

    const got = [];
    for (const kind of ['item', 'arch']) {
      for (let i = 0; i < need[kind].length; i += 20) {
        const { data, error } = await sb.from('bayti_items').select('kind,id,data,updated_at').eq('kind', kind).in('id', need[kind].slice(i, i + 20));
        if (error) throw error;
        got.push(...data);
      }
    }
    let metaRows = [];
    if (needMeta.length) {
      const { data, error } = await sb.from('bayti_meta').select('k,v,updated_at').in('k', needMeta);
      if (error) throw error;
      metaRows = data;
    }

    /* تطبيق على الجهاز */
    const skipped = new Set();
    const apply = (list, kind) => {
      const have = new Map(list.map((x, i) => [String(x.id), i]));
      const out = list.slice(), add = [];
      got.filter(r => r.kind === kind).forEach(r => {
        const key = kind + '|' + r.id;
        if (mode === 'localwins' && have.has(String(r.id))) { skipped.add(key); return; }
        if (have.has(String(r.id))) out[have.get(String(r.id))] = r.data; else add.push(r.data);
        stamps.i[key] = Date.parse(r.updated_at);
      });
      let res = add.concat(out);
      if (mode === 'replace') {
        const dead = new Set(gone.filter(k => k.startsWith(kind + '|')).map(k => k.slice(kind.length + 1)));
        res = res.filter(x => !dead.has(String(x.id)));
      }
      return res;
    };
    applying = true;
    try {
      items = apply(items, 'item');
      arch = apply(arch, 'arch');
      if (mode === 'replace') gone.forEach(k => delete stamps.i[k]);
      metaRows.forEach(r => {
        if (mode === 'localwins') return;
        if (r.k === 'cats' && Array.isArray(r.v)) cats = mode === 'merge' ? [...new Set([...cats, ...r.v])] : r.v;
        if (r.k === 'cic' && r.v && typeof r.v === 'object') cic = mode === 'merge' ? Object.assign({}, cic, r.v) : r.v;
        if (r.k === 'rooms' && Array.isArray(r.v)) {
          if (mode === 'merge') { const m = new Map(rooms.map(x => [x.id, x])); r.v.forEach(x => m.set(x.id, x)); rooms = [...m.values()]; } else rooms = r.v;
        }
        if (r.k === 'needs' && Array.isArray(r.v)) {
          if (mode === 'merge') { const m = new Map(needs.map(x => [x.id, x])); r.v.forEach(x => m.set(x.id, x)); needs = [...m.values()]; } else needs = r.v;
        }
        stamps.m[r.k] = Date.parse(r.updated_at);
      });
      save();
    } finally { applying = false; }
    saveStamps();
    render();
    if (mode === 'merge') say('تم دمج بيانات الجهاز مع حسابك');
    else if (got.length || gone.length) say('اتحدّثت البيانات من الحساب');
    return lastFrom(snap(), remoteKeys, mode, skipped);
  }

  /* "last" = اللي السحابة عندها فعلًا (عشان الرفع يبعت الفروق بس) */
  function lastFrom(s, remoteKeys, mode, skipped) {
    if (mode === 'replace') return s;
    const keepMap = (m, kind) => { const o = new Map(); m.forEach((v, id) => { const k = kind + '|' + id; if (remoteKeys.has(k) && !(skipped && skipped.has(k))) o.set(id, v); }); return o; };
    return { it: keepMap(s.it, 'item'), ar: keepMap(s.ar, 'arch'), meta: {} };
  }

  /* ---------- رفع ---------- */
  function schedule(ms) {
    if (applying || !sb || !user) return;
    ver++; setDirty(true);
    clearTimeout(timer);
    timer = setTimeout(() => { push().catch(() => {}); }, ms === undefined ? 1500 : ms);
    if (state === 'ok') renderDlg();
  }
  async function push() {
    if (!sb || !user || pushing) return;
    if (!navigator.onLine) { setState('ok'); return; }
    pushing = true;
    const myVer = ver;
    setState('busy');
    try {
      const cur = snap(), now = new Date().toISOString(), ms = Date.parse(now);
      const rows = [], dels = { item: [], arch: [] };
      cur.it.forEach((s, id) => { if (last.it.get(id) !== s) rows.push({ user_id: user.id, kind: 'item', id, data: JSON.parse(s), updated_at: now }); });
      cur.ar.forEach((s, id) => { if (last.ar.get(id) !== s) rows.push({ user_id: user.id, kind: 'arch', id, data: JSON.parse(s), updated_at: now }); });
      last.it.forEach((s, id) => { if (!cur.it.has(id)) dels.item.push(id); });
      last.ar.forEach((s, id) => { if (!cur.ar.has(id)) dels.arch.push(id); });

      /* رفع على دفعات (الصور كبيرة) */
      let batch = [], size = 0;
      const flush = async () => {
        if (!batch.length) return;
        const { error } = await sb.from('bayti_items').upsert(batch, { onConflict: 'user_id,kind,id' });
        if (error) throw error;
        batch.forEach(r => { stamps.i[r.kind + '|' + r.id] = ms; });
        batch = []; size = 0;
      };
      for (const r of rows) {
        const len = J(r).length;
        if (batch.length && (size + len > 1500000 || batch.length >= 25)) await flush();
        batch.push(r); size += len;
      }
      await flush();

      for (const kind of ['item', 'arch']) {
        for (let i = 0; i < dels[kind].length; i += 50) {
          const ids = dels[kind].slice(i, i + 50);
          const { error } = await sb.from('bayti_items').delete().eq('kind', kind).in('id', ids);
          if (error) throw error;
          ids.forEach(id => delete stamps.i[kind + '|' + id]);
        }
      }
      const mrows = ['cats', 'cic', 'rooms', 'needs'].filter(k => last.meta[k] !== cur.meta[k]).map(k => ({ user_id: user.id, k, v: JSON.parse(cur.meta[k]), updated_at: now }));
      if (mrows.length) {
        const { error } = await sb.from('bayti_meta').upsert(mrows, { onConflict: 'user_id,k' });
        if (error) throw error;
        mrows.forEach(r => { stamps.m[r.k] = ms; });
      }
      last = cur; saveStamps();
      if (ver === myVer) setDirty(false);
      setState('ok');
    } catch (e) {
      console.warn('push', e);
      setState('err', e.message || 'خطأ في الرفع');
    } finally { pushing = false; }
    if (ver !== myVer && state !== 'err') schedule(500);
  }

  /* ---------- تحديث دوري ---------- */
  function refresh() {
    if (!user || dirty || pushing || syncing || !navigator.onLine || document.visibilityState === 'hidden') return;
    syncNow('replace');
  }

  /* ---------- تشغيل ---------- */
  async function start() {
    mountUI();
    if (!enabled) return;
    try {
      sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && user) { user = null; setState('out'); } });
      const { data } = await sb.auth.getSession();
      if (data && data.session) await onUser(data.session.user); else setState('out');
    } catch (e) { setState('err', e.message || ''); }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', () => { if (dirty) schedule(300); else refresh(); });
    setInterval(refresh, 60000);
  }

  window.BaytiSync = { start, schedulePush: () => schedule(), enabled };
})();
