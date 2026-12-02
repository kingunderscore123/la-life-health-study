// Full-length mock exam: PSI Series 103 format (150 questions, 160 minutes, 70% to pass), weighted to the outline.
// Answers stay hidden until the exam is submitted. Every attempt (with the picked answers) is saved on this device.
// Namespace: window.LAS.ui.mockScreens
(function (LAS) {
  'use strict';
  var U = function () { return LAS.ui.components; };
  var C = function () { return LAS.core.content; };
  var L = function () { return LAS.core.learning; };
  var S = function () { return LAS.core.store; };
  var store = function () { return LAS.core.store.get(); };
  var esc = function (s) { return U().esc(s); };
  var main = function () { return document.getElementById('app'); };
  var LET = ['A', 'B', 'C', 'D', 'E', 'F'];

  var timer = null; var keyHandler = null;
  // Leaving the exam screen pauses the clock; the draft (answers, flags, time left) is saved so it resumes exactly.
  function clearTimers() { if (timer) { clearInterval(timer); if (mk) saveDraft(); } timer = null; }
  function resetKeys() { keyHandler = null; }
  document.addEventListener('keydown', function (e) {
    if (!keyHandler) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (keyHandler(e)) e.preventDefault();
  });

  function exam() { return C().GUIDE.exam || { questions: 150, pass: 70, minutes: 160 }; }
  function domainsByWeight() { return (C().GUIDE.domains || []).slice(); }
  function itemById(id) {
    var all = C().MOCK_ORIGINAL.concat(C().MOCK_POOL, C().ITEMS, C().MOCK_PREVIOUS || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function originalSet() { return C().MOCK_ORIGINAL.filter(function (x) { return x.status !== 'removed'; }); }

  // Per-domain question counts for a 150-question form. Exact weights give half-questions in eight domains;
  // the four extra seats rotate between attempts so two consecutive "new mix" attempts average the exact weights.
  function allocation(attemptNo) {
    var total = exam().questions, ds = domainsByWeight(), out = {}, sum = 0, frac = [];
    ds.forEach(function (d) { var x = total * d.weight / 100; out[d.id] = Math.floor(x); sum += out[d.id]; if (x - Math.floor(x) > 1e-9) frac.push({ id: d.id, f: x - Math.floor(x), w: d.weight }); });
    frac.sort(function (a, b) { return b.f - a.f || b.w - a.w; });
    var need = total - sum;
    if (frac.length) for (var k = 0; k < need; k++) out[frac[(attemptNo * need + k) % frac.length].id]++;
    return out;
  }

  function buildMix() {
    var st = store();
    var mixCount = st.mockAttempts.filter(function (a) { return a.set === 'mix'; }).length;
    var alloc = allocation(mixCount);
    var last = st.mockAttempts.length ? st.mockAttempts[st.mockAttempts.length - 1].ids : [];
    var recent = {}; last.forEach(function (id) { recent[id] = true; });
    var list = [];
    Object.keys(alloc).forEach(function (d) {
      var mockItems = C().MOCK_POOL.filter(function (x) { return x.domain === d; });
      var orig = originalSet().filter(function (x) { return x.domain === d; });
      var prac = C().ITEMS.filter(function (x) { return x.domain === d; });
      var tiers = [mockItems.filter(fresh), orig.filter(fresh), prac.filter(fresh), mockItems.filter(stale), orig.filter(stale), prac.filter(stale)];
      var picked = [], seenStem = {};
      tiers.forEach(function (t) { U().shuffle(t).forEach(function (x) { var k = x.q.slice(0, 60); if (picked.length < alloc[d] && !seenStem[k] && picked.indexOf(x) < 0) { picked.push(x); seenStem[k] = true; } }); });
      list = list.concat(picked);
    });
    function fresh(x) { return !recent[x.id]; }
    function stale(x) { return !!recent[x.id]; }
    return { list: U().shuffle(list), alloc: alloc };
  }

  // ---------- state ----------
  var mk = null; // {set, ids, list, picks, flags, orders, i, secondsLeft, started, alloc, showNav}

  function saveDraft() {
    var st = store();
    st.mockDraft = mk ? { set: mk.set, ids: mk.list.map(function (x) { return x.id; }), picks: mk.picks, flags: mk.flags, orders: mk.orders, i: mk.i, secondsLeft: mk.secondsLeft, started: mk.started, alloc: mk.alloc } : null;
    S().save();
  }

  // ---------- setup ----------
  function setup() {
    clearTimers(); resetKeys();
    var st = store(), ex = exam();
    var draft = st.mockDraft;
    var orig = originalSet();
    var counts = { verified: 0, corrected: 0, replacement: 0, other: 0 };
    orig.forEach(function (x) { if (x.status === 'recovered-verified') counts.verified++; else if (x.status === 'recovered-corrected') counts.corrected++; else if (x.status === 'replacement') counts.replacement++; else counts.other++; });
    var checkLine = counts.other ? counts.other + ' answer keys have not been re-checked yet; ' : 'Every answer key was re-checked against your course and official sources: ';
    var alloc = allocation(st.mockAttempts.filter(function (a) { return a.set === 'mix'; }).length);
    var html = '<section class="screen"><div class="screen-head"><div><p class="eyebrow">Exam simulation</p><h1>Mock exam</h1></div></div>';
    html += '<div class="panel"><div class="exam-facts"><div><strong>' + ex.questions + '</strong><span>questions</span></div><div><strong>' + ex.minutes + '</strong><span>minutes</span></div><div><strong>' + ex.pass + '%</strong><span>to pass (' + Math.ceil(ex.questions * ex.pass / 100) + ' correct)</span></div></div>' +
      '<p class="small muted">Same format as the PSI Louisiana Series 103 exam in your content outline. Answers and explanations stay hidden until you submit. You can flag questions, jump around, and change answers before you submit. If the timer hits zero, the exam submits itself.</p></div>';
    if (draft && draft.ids && draft.ids.length) {
      var answered = draft.picks.filter(function (p) { return p >= 0; }).length;
      html += '<div class="panel warn-panel"><strong>You have a mock in progress.</strong> ' + answered + ' of ' + draft.ids.length + ' answered, ' + U().fmtTime(draft.secondsLeft) + ' left.<div class="row mt"><button class="btn primary" id="mkResume">Resume it</button><button class="btn" id="mkDiscard">Discard it</button></div></div>';
    }
    html += previousPanel();
    html += '<div class="grid two mt">' +
      '<div class="panel"><p class="eyebrow">Option 1</p><h2>Original mock (recovered)</h2><p class="small">The ' + orig.length + '-question mock from your previous site, recovered from its saved data. ' + checkLine + counts.verified + ' confirmed, ' + counts.corrected + ' corrected, ' + counts.replacement + ' replaced with clearly labeled new questions (same objective when the original was flawed; a different Louisiana or same-domain objective when it duplicated another question).</p><button class="btn primary" id="mkOrig"' + (orig.length ? '' : ' disabled') + '>Start original mock</button></div>' +
      '<div class="panel"><p class="eyebrow">Option 2</p><h2>New mix (fresh retake)</h2><p class="small">A new 150-question form drawn from the exam-style question bank, weighted to the outline. Questions from your last attempt are used last.</p><button class="btn primary" id="mkMix">Start a new mix</button></div></div>';
    html += '<details class="panel mt"><summary><strong>How the 150 questions are split</strong> (from your outline\'s percentages)</summary><div class="table-wrap"><table><thead><tr><th>Domain</th><th>Weight</th><th>Questions in the next new mix</th></tr></thead><tbody>' +
      domainsByWeight().map(function (d) { return '<tr><td>' + esc(d.name) + '</td><td>' + d.weight + '%</td><td>' + alloc[d.id] + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="small muted">150 x each weight gives half-questions in 8 domains (for example 23% = 34.5). The four extra seats rotate between new-mix attempts, so two attempts in a row match the outline exactly. The original mock keeps its recovered split.</p></details>';
    // attempts
    html += '<h2 class="section-title">Your attempts</h2>';
    if (st.mockAttempts.length) {
      html += '<div class="attempts">' + st.mockAttempts.slice().reverse().map(function (a) {
        var p = U().pct(a.score, a.total);
        return '<div class="panel attempt"><div class="row"><strong>' + esc(a.date) + '</strong><span class="chip ' + (p >= ex.pass ? 'good' : 'bad') + '">' + a.score + '/' + a.total + ' · ' + p + '%</span><span class="chip ghost">' + (a.set === 'original' ? 'Original mock' : a.set === 'previous' ? 'Previous attempt retake' : 'New mix') + '</span><span class="spacer"></span><a class="btn small" href="#/mock/results/' + esc(a.id) + '">Results</a><a class="btn small" href="#/mock/review/' + esc(a.id) + '">Review answers</a></div></div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="panel muted">No attempts saved on this device yet.</div>';
    }
    html += '<div class="panel small mt"><strong>About your earlier attempts:</strong> ' + (C().MOCK_PREVIOUS && C().MOCK_PREVIOUS.length ? 'the course final exam you took on Nov 27, 2026 is shown above as "Your previous attempt" (recovered from the record of that session). ' : '') + 'The old site saved only a date and score for its own mock, on the device where it was taken, so no picked answers from it exist. Its 150 questions are Option 1 below. If you took that old mock on your phone, open the site there, go to Progress, tap Export backup file, and import it here to bring over its score.' +
      (st.mocks && st.mocks.length ? '<div class="mt">Earlier scores saved here (score only): ' + st.mocks.map(function (m) { return esc(m.date) + ' ' + m.score + '/' + m.total; }).join('; ') + '</div>' : '') + '</div>';
    html += '</section>';
    main().innerHTML = html;
    var b;
    if ((b = document.getElementById('mkResume'))) b.addEventListener('click', function () { location.hash = '#/mock/run'; });
    if ((b = document.getElementById('mkDiscard'))) b.addEventListener('click', function () { if (window.confirm('Discard the mock in progress? It will not be scored.')) { mk = null; store().mockDraft = null; S().save(); setup(); } });
    document.getElementById('mkOrig').addEventListener('click', function () { start('original'); });
    if ((b = document.getElementById('mkPrev'))) b.addEventListener('click', function () { start('previous'); });
    document.getElementById('mkMix').addEventListener('click', function () { start('mix'); });
  }

  // ---------- the learner's actual earlier attempt ----------
  function previousPanel() {
    var info = C().mockPreviousInfo, items = C().MOCK_PREVIOUS || [];
    if (!info || !items.length) return '';
    var c = { correct: 0, 'likely incorrect': 0, unknown: 0 };
    items.forEach(function (x) { c[x.result] = (c[x.result] || 0) + 1; });
    return '<div class="panel mt prev-attempt"><p class="eyebrow">Your previous attempt</p><h2>' + esc(info.title) + '</h2>' +
      '<p class="small">' + esc(info.summary) + '</p>' +
      '<div class="exam-facts"><div><strong>' + esc(info.reportedScore) + '</strong><span>course score</span></div><div><strong>' + items.length + '</strong><span>questions recovered</span></div><div><strong>' + (c['likely incorrect'] || 0) + '</strong><span>likely misses found</span></div></div>' +
      '<div class="row mt wrap"><a class="btn primary" href="#/mock/previous">Review your answers</a><a class="btn" href="#/mock/previous/missed">Likely misses and unsure picks</a><button class="btn" id="mkPrev">Retake these ' + items.length + ' (reworded)</button></div></div>';
  }
  function reviewPrevious(filter) {
    clearTimers(); resetKeys();
    var info = C().mockPreviousInfo, items = (C().MOCK_PREVIOUS || []).slice().sort(function (a, b) { return a.n - b.n; });
    if (!items.length) { location.hash = '#/mock'; return; }
    var html = '<section class="screen"><div class="row"><a class="btn small ghost" href="#/mock">Mock exam</a><span class="spacer"></span><a class="btn small' + (filter ? '' : ' primary') + '" href="#/mock/previous">All</a><a class="btn small' + (filter ? ' primary' : '') + '" href="#/mock/previous/missed">Likely misses and unsure</a></div>';
    html += '<h1 class="mt">Your previous attempt</h1><p class="small muted">' + esc(info.reviewNote) + '</p>';
    var shown = 0;
    items.forEach(function (it) {
      var ok = it.result === 'correct';
      if (filter && ok && it.certainty !== 'flagged') return;
      shown++;
      var tag = it.result === 'correct' ? 'Correct' : it.result === 'likely incorrect' ? 'Likely missed' : 'Not recorded';
      html += '<article class="qcard review ' + (ok ? 'ok' : 'no') + '"><div class="meta"><span class="chip">Q' + it.n + '</span><span class="chip ' + (ok ? 'good' : 'bad') + '">' + tag + '</span>' + (it.certainty === 'flagged' ? '<span class="chip warn">you were unsure</span>' : '') + '<span class="chip ghost">Reworded from the course exam</span></div>' +
        '<h2 class="qtext">' + esc(it.q) + '</h2><ol class="review-choices" type="A">' + it.choices.map(function (c, j) {
          var cls = j === it.answer ? 'right' : (j === it.picked ? 'wrong' : '');
          return '<li class="' + cls + '">' + esc(c) + (j === it.picked ? ' <span class="tag">your answer</span>' : '') + (j === it.answer ? ' <span class="tag">correct</span>' : '') + '</li>';
        }).join('') + '</ol><div class="feedback ' + (ok ? 'ok' : 'no') + '">' + esc(it.explain) + U().lessonLink(it) + U().srcLink(it.source) + (it.why ? '<button type="button" class="btn ghost why-btn" aria-expanded="true">Hide why</button>' + U().whyHtml(it, null) : '') + '</div></article>';
    });
    if (!shown) html += '<div class="panel">Nothing to show here.</div>';
    main().innerHTML = html + '</section>';
    main().querySelectorAll('article.qcard.review').forEach(function (el) { U().wireWhy(el); });
  }

  function start(set) {
    var st = store();
    if ((st.mockDraft || mk) && !window.confirm('Starting a new mock discards the one in progress. Continue?')) return;
    var list, alloc = null;
    if (set === 'original') list = U().shuffle(originalSet());
    else if (set === 'previous') list = U().shuffle((C().MOCK_PREVIOUS || []).slice());
    else { var m = buildMix(); list = m.list; alloc = m.alloc; }
    mk = { set: set, list: list, picks: list.map(function () { return -1; }), flags: list.map(function () { return false; }),
      orders: list.map(function (it) { var o = it.choices.map(function (c, i) { return i; }); return it.fixed ? o : U().shuffle(o); }),
      i: 0, secondsLeft: exam().minutes * 60, started: Date.now(), alloc: alloc, showNav: false };
    saveDraft();
    if (location.hash === '#/mock/run') run(); else location.hash = '#/mock/run';
  }
  function resume() {
    var d = store().mockDraft; if (!d) return setup();
    var list = d.ids.map(itemById);
    if (list.some(function (x) { return !x; })) { U().toast('Some questions changed since this mock started; starting fresh is safer.'); store().mockDraft = null; S().save(); return setup(); }
    mk = { set: d.set, list: list, picks: d.picks, flags: d.flags, orders: d.orders, i: d.i || 0, secondsLeft: d.secondsLeft, started: d.started, alloc: d.alloc, showNav: false };
    run();
  }

  // ---------- running ----------
  function run() {
    clearTimers();
    timer = setInterval(function () {
      if (!mk) return clearTimers();
      mk.secondsLeft--;
      var t = document.getElementById('mkTime'); if (t) { t.textContent = U().fmtTime(mk.secondsLeft); if (mk.secondsLeft <= 600) t.classList.add('low'); }
      if (mk.secondsLeft % 15 === 0) saveDraft();
      if (mk.secondsLeft <= 0) { clearTimers(); finish(true); }
    }, 1000);
    draw();
  }
  function draw() {
    document.body.classList.add('exam-mode'); // hides the progress HUD so the question stays on screen
    var it = mk.list[mk.i], n = mk.list.length;
    var answered = mk.picks.filter(function (p) { return p >= 0; }).length, flagged = mk.flags.filter(Boolean).length;
    var html = '<section class="screen mock-run"><div class="mock-bar"><span class="chip">Question ' + (mk.i + 1) + ' of ' + n + '</span><span class="chip ghost">Answered ' + answered + '/' + n + '</span>' + (flagged ? '<span class="chip warn">Flagged ' + flagged + '</span>' : '') +
      '<span class="spacer"></span><span class="timer" aria-label="Time left"><span id="mkTime">' + U().fmtTime(mk.secondsLeft) + '</span></span><button class="btn small" id="mkNavBtn" aria-expanded="' + mk.showNav + '">All questions</button><a class="btn small ghost" href="#/mock" title="Your answers and time left are saved">Save and exit</a><button class="btn small primary" id="mkSubmit">Submit exam</button></div>';
    if (mk.showNav) {
      html += '<div class="mock-nav panel" role="navigation" aria-label="Question navigator">' + mk.list.map(function (x, i) {
        var cls = (mk.picks[i] >= 0 ? 'done' : '') + (mk.flags[i] ? ' flag' : '') + (i === mk.i ? ' here' : '');
        return '<button class="qnum ' + cls + '" data-go="' + i + '" aria-label="Question ' + (i + 1) + (mk.picks[i] >= 0 ? ', answered' : ', not answered') + (mk.flags[i] ? ', flagged' : '') + '">' + (i + 1) + '</button>';
      }).join('') + '<p class="small muted mt">Filled = answered · orange border = flagged.</p></div>';
    }
    html += '<article class="qcard mock-q"><h2 class="qtext">' + esc(it.q) + '</h2><div class="choices" role="radiogroup" aria-label="Answer choices">';
    mk.orders[mk.i].forEach(function (orig, pos) {
      var on = mk.picks[mk.i] === orig;
      html += '<button class="choice' + (on ? ' picked' : '') + '" role="radio" aria-checked="' + on + '" data-orig="' + orig + '"><span class="key">' + LET[pos] + '</span><span class="ctext">' + esc(it.choices[orig]) + '</span></button>';
    });
    html += '</div><div class="row mt"><button class="btn small ' + (mk.flags[mk.i] ? 'warn' : 'ghost') + '" id="mkFlag" aria-pressed="' + mk.flags[mk.i] + '">' + (mk.flags[mk.i] ? 'Flagged for review' : 'Flag for review') + '</button>' + (mk.picks[mk.i] >= 0 ? '<button class="btn small ghost" id="mkClear">Clear answer</button>' : '') + '</div></article>';
    html += '<div class="row mt"><button class="btn" id="mkPrev"' + (mk.i === 0 ? ' disabled' : '') + '>Previous</button><span class="spacer"></span><button class="btn primary" id="mkNext"' + (mk.i >= n - 1 ? ' disabled' : '') + '>Next</button></div>' +
      '<p class="small muted mt">Keys: A-D answer · arrow keys move · F flag.</p></section>';
    main().innerHTML = html;
    main().querySelectorAll('.choice').forEach(function (b) { b.addEventListener('click', function () { choose(+b.getAttribute('data-orig')); }); });
    main().querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(+b.getAttribute('data-go')); }); });
    on('mkPrev', function () { go(mk.i - 1); }); on('mkNext', function () { go(mk.i + 1); });
    on('mkFlag', function () { mk.flags[mk.i] = !mk.flags[mk.i]; saveDraft(); draw(); });
    on('mkClear', function () { mk.picks[mk.i] = -1; saveDraft(); draw(); });
    on('mkNavBtn', function () { mk.showNav = !mk.showNav; draw(); });
    on('mkSubmit', confirmSubmit);
    keyHandler = function (e) {
      var k = e.key.toUpperCase(), idx = LET.indexOf(k);
      if (idx >= 0 && idx < mk.orders[mk.i].length && k.length === 1) { choose(mk.orders[mk.i][idx]); return true; }
      if (e.key === 'ArrowRight') { go(mk.i + 1); return true; }
      if (e.key === 'ArrowLeft') { go(mk.i - 1); return true; }
      if (k === 'F') { mk.flags[mk.i] = !mk.flags[mk.i]; saveDraft(); draw(); return true; }
      return false;
    };
  }
  function on(id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('click', fn); }
  function choose(orig) { mk.picks[mk.i] = orig; saveDraft(); draw(); }
  function go(i) { if (i < 0 || i >= mk.list.length) return; mk.i = i; saveDraft(); draw(); try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }
  function confirmSubmit() {
    var un = mk.picks.filter(function (p) { return p < 0; }).length, fl = mk.flags.filter(Boolean).length;
    var msg = 'Submit the exam now?' + (un ? '\n' + un + ' question(s) are unanswered and will be marked wrong.' : '') + (fl ? '\n' + fl + ' question(s) are flagged.' : '');
    if (window.confirm(msg)) finish(false);
  }

  // ---------- grading ----------
  function finish(auto) {
    clearTimers(); resetKeys();
    var st = store(), score = 0;
    mk.list.forEach(function (it, i) {
      var ok = mk.picks[i] === it.answer; if (ok) score++;
      if (mk.picks[i] >= 0) L().recordItem(it, ok, { kind: 'mock' });
    });
    var a = { id: 'm' + Date.now(), date: new Date().toLocaleString(), set: mk.set, ids: mk.list.map(function (x) { return x.id; }), picks: mk.picks.slice(), flags: mk.flags.slice(),
      score: score, total: mk.list.length, secondsUsed: exam().minutes * 60 - Math.max(0, mk.secondsLeft), autoSubmitted: !!auto };
    st.mockAttempts.push(a);
    st.mocks.push({ date: a.date, score: score, total: a.total, minutes: exam().minutes });
    st.mockDraft = null; mk = null;
    S().save();
    if (U().pct(score, a.total) >= exam().pass) L().checkAchievements({ kind: 'mock-70' }).forEach(function (x) { U().toast('Achievement unlocked: ' + x.name); });
    location.hash = '#/mock/results/' + a.id;
  }
  function attempt(id) { return store().mockAttempts.filter(function (a) { return a.id === id; })[0]; }

  function results(id) {
    clearTimers(); resetKeys();
    var a = attempt(id); if (!a) { location.hash = '#/mock'; return; }
    var ex = exam(), p = U().pct(a.score, a.total), pass = p >= ex.pass;
    var items = a.ids.map(itemById);
    var byDom = {};
    items.forEach(function (it, i) { if (!it) return; var d = byDom[it.domain] || (byDom[it.domain] = { n: 0, c: 0 }); d.n++; if (a.picks[i] === it.answer) d.c++; });
    var missedSecs = {}, missedTopics = {};
    items.forEach(function (it, i) {
      if (!it || a.picks[i] === it.answer) return;
      var key = it.topic || 'General'; missedTopics[key] = (missedTopics[key] || 0) + 1;
      if (it.section) { var s = missedSecs[it.section] || (missedSecs[it.section] = { n: 0, domain: it.domain }); s.n++; }
    });
    var html = '<section class="screen"><div class="screen-head"><div><p class="eyebrow">Mock exam result · ' + esc(a.date) + '</p><h1>' + (pass ? 'Passing score' : 'Not passing yet') + '</h1></div></div>';
    html += '<div class="grid-hero"><div class="panel center"><div class="ring ' + (pass ? 'good' : 'bad') + '" style="--p:' + p + '"><span>' + p + '%</span></div><p><strong>' + a.score + ' of ' + a.total + '</strong> correct. Passing is ' + ex.pass + '% (' + Math.ceil(a.total * ex.pass / 100) + ').</p><p class="small muted">' + (a.set === 'original' ? 'Original mock (recovered set)' : a.set === 'previous' ? 'Previous attempt retake (reworded)' : 'New mix') + ' · time used ' + U().fmtTime(a.secondsUsed) + (a.autoSubmitted ? ' · submitted when time ran out' : '') + ' · unanswered ' + a.picks.filter(function (x) { return x < 0; }).length + '</p></div>' +
      '<div class="panel"><p class="eyebrow">Next steps</p><div class="col-btns"><a class="btn primary" href="#/mock/review/' + esc(a.id) + '/missed">Review missed questions</a><a class="btn" href="#/mock/review/' + esc(a.id) + '">Review all answers</a><a class="btn" href="#/round/mock/' + esc(a.id) + '">Practice round from my misses</a><button class="btn" id="mkRetake">Retake the same questions (reshuffled)</button><button class="btn" id="mkNew">Start a new mix</button></div></div></div>';
    html += '<h2 class="section-title">By exam domain</h2><div class="table-wrap"><table class="dom-table"><thead><tr><th>Domain</th><th>Weight</th><th>Score</th><th></th></tr></thead><tbody>' +
      domainsByWeight().filter(function (d) { return byDom[d.id]; }).map(function (d) { var b = byDom[d.id], q = U().pct(b.c, b.n); return '<tr><td><a href="#/guide/' + d.id + '">' + esc(d.name) + '</a></td><td>' + d.weight + '%</td><td>' + b.c + '/' + b.n + ' (' + q + '%)</td><td class="barcell">' + U().bar(q, q >= 70 ? 'good' : 'bad') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var secs = Object.keys(missedSecs).sort(function (x, y) { return missedSecs[y].n - missedSecs[x].n; });
    html += '<h2 class="section-title">Missed topics: study these lessons</h2>';
    if (secs.length) {
      html += '<div class="panel"><ul class="plain miss-list">' + secs.map(function (sid) { var l = C().sectionLink(sid); return l ? '<li><a href="' + esc(l.href) + '">' + esc(l.label) + '</a> <span class="chip bad">' + missedSecs[sid].n + ' missed</span></li>' : ''; }).join('') + '</ul></div>';
    } else html += '<div class="panel">Nothing missed. Excellent.</div>';
    var topics = Object.keys(missedTopics).sort(function (x, y) { return missedTopics[y] - missedTopics[x]; });
    if (topics.length) html += '<p class="small muted">Missed by topic: ' + topics.map(function (t) { return esc(t) + ' (' + missedTopics[t] + ')'; }).join(', ') + '</p>';
    html += '</section>';
    main().innerHTML = html;
    document.getElementById('mkRetake').addEventListener('click', function () { retakeSame(a); });
    document.getElementById('mkNew').addEventListener('click', function () { start('mix'); });
  }
  function retakeSame(a) {
    if (store().mockDraft && !window.confirm('Starting a new mock discards the one in progress. Continue?')) return;
    var list = U().shuffle(a.ids.map(itemById).filter(Boolean));
    mk = { set: a.set, list: list, picks: list.map(function () { return -1; }), flags: list.map(function () { return false; }),
      orders: list.map(function (it) { var o = it.choices.map(function (c, i) { return i; }); return it.fixed ? o : U().shuffle(o); }),
      i: 0, secondsLeft: exam().minutes * 60, started: Date.now(), alloc: null, showNav: false };
    store().mockDraft = null; saveDraft(); location.hash = '#/mock/run';
  }

  function statusLabel(it) {
    return ({ 'recovered-verified': 'Original question · answer key verified', 'recovered-corrected': 'Original question · answer key corrected', 'replacement': 'Replacement question (the original was flawed, unverifiable, or a duplicate)' })[it.status] || '';
  }
  function review(id, filter) {
    clearTimers(); resetKeys();
    var a = attempt(id); if (!a) { location.hash = '#/mock'; return; }
    var html = '<section class="screen"><div class="row"><a class="btn small ghost" href="#/mock/results/' + esc(a.id) + '">Back to results</a><span class="spacer"></span><a class="btn small' + (filter === 'missed' ? '' : ' primary') + '" href="#/mock/review/' + esc(a.id) + '">All</a><a class="btn small' + (filter === 'missed' ? ' primary' : '') + '" href="#/mock/review/' + esc(a.id) + '/missed">Missed only</a></div>';
    html += '<h1 class="mt">Answer review</h1><p class="small muted">' + esc(a.date) + ' · ' + a.score + '/' + a.total + '. Your answer is marked; the correct answer is green.</p>';
    var shown = 0;
    a.ids.forEach(function (qid, i) {
      var it = itemById(qid); if (!it) return;
      var pick = a.picks[i], ok = pick === it.answer;
      if (filter === 'missed' && ok) return;
      shown++;
      var dom = C().DOMAINS[it.domain];
      html += '<article class="qcard review ' + (ok ? 'ok' : 'no') + '"><div class="meta"><span class="chip">Q' + (i + 1) + '</span><span class="chip ' + (ok ? 'good' : 'bad') + '">' + (ok ? 'Correct' : pick < 0 ? 'Not answered' : 'Missed') + '</span>' + (dom ? '<span class="chip ghost">' + esc(dom.name) + '</span>' : '') + (statusLabel(it) ? '<span class="chip ghost">' + esc(statusLabel(it)) + '</span>' : '') + '</div>' +
        '<h2 class="qtext">' + esc(it.q) + '</h2><ol class="review-choices" type="A">' + it.choices.map(function (c, j) {
          var cls = j === it.answer ? 'right' : (j === pick ? 'wrong' : '');
          return '<li class="' + cls + '">' + esc(c) + (j === pick ? ' <span class="tag">your answer</span>' : '') + (j === it.answer ? ' <span class="tag">correct</span>' : '') + '</li>';
        }).join('') + '</ol><div class="feedback ' + (ok ? 'ok' : 'no') + '">' + esc(it.explain) + U().lessonLink(it) + U().srcLink(it.source) + (it.why ? '<button type="button" class="btn ghost why-btn" aria-expanded="true">Hide why</button>' + U().whyHtml(it, null) : '') + '</div></article>';
    });
    if (!shown) html += '<div class="panel">Nothing to show here.</div>';
    html += '</section>';
    main().innerHTML = html;
    main().querySelectorAll('article.qcard.review').forEach(function (el) { U().wireWhy(el); });
  }

  function route(arg, arg2, arg3) {
    if (arg === 'previous') return reviewPrevious(arg2);
    if (arg === 'results') return results(arg2);
    if (arg === 'review') return review(arg2, arg3);
    if (arg === 'run') { if (mk) return run(); if (store().mockDraft) return resume(); return setup(); }
    return setup(); // an exam in progress is offered as "Resume" on the setup screen
  }

  LAS.ui = LAS.ui || {};
  LAS.ui.mockScreens = { route: route, clearTimers: clearTimers, resetKeys: resetKeys, allocation: allocation, buildMix: buildMix, _state: function () { return mk; } };
})(window.LAS = window.LAS || {});
