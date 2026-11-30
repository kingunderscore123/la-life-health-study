// Study guide (outline map with quick reviews and lesson links), tiny quiz rounds, and in-lesson quick checks.
// Namespace: window.LAS.ui.guideScreens
(function (LAS) {
  'use strict';
  var U = function () { return LAS.ui.components; };
  var C = function () { return LAS.core.content; };
  var store = function () { return LAS.core.store.get(); };
  var esc = function (s) { return U().esc(s); };
  var main = function () { return document.getElementById('app'); };

  function domainAccuracy(d) {
    var st = store(), a = 0, c = 0;
    C().ITEMS.concat(C().MOCK_POOL, C().MOCK_ORIGINAL).forEach(function (it) { if (it.domain === d && st.items[it.id]) { a += st.items[it.id].a; c += st.items[it.id].c; } });
    return a ? { pct: Math.round(100 * c / a), a: a } : null;
  }
  function sectionsRead(links) {
    var st = store(); return links.filter(function (l) { return st.read[l.section]; }).length;
  }

  // ---------- STUDY GUIDE ----------
  function guide(domainId) {
    var G = C().GUIDE, ex = G.exam || { questions: 150, pass: 70, minutes: 160 };
    if (domainId && C().DOMAINS[domainId]) return domainPage(C().DOMAINS[domainId]);
    var html = '<section class="screen"><div class="screen-head"><div><p class="eyebrow">Exam map</p><h1>Study guide</h1></div></div>';
    html += '<div class="panel"><div class="exam-facts"><div><strong>' + ex.questions + '</strong><span>questions</span></div><div><strong>' + ex.minutes + '</strong><span>minutes</span></div><div><strong>' + ex.pass + '%</strong><span>to pass</span></div></div>' +
      '<ol class="steps small"><li>Start at the top: domains are sorted by how many exam questions they are worth.</li><li>Open a domain and read its quick review (2 minutes).</li><li>Tap any lesson link for the full explanation.</li><li>Take a 5-question round. You get graded right away, with a short explanation.</li></ol></div>';
    html += '<div class="domain-list">';
    (G.domains || []).forEach(function (d) {
      var acc = domainAccuracy(d.id);
      var links = [].concat.apply([], d.objectives.map(function (o) { return o.links; }));
      var uniq = {}; links.forEach(function (l) { uniq[l.section] = l; });
      var secs = Object.keys(uniq).map(function (k) { return uniq[k]; });
      html += '<div class="panel domain-card"><div class="row"><span class="weight">' + d.weight + '%</span><div class="grow"><a class="domain-name" href="#/guide/' + d.id + '">' + esc(d.name) + '</a><div class="small muted">About ' + Math.round(d.approx) + ' of 150 questions · ' + d.objectives.length + ' outline topics · ' + sectionsRead(secs) + '/' + secs.length + ' lesson sections read' + (acc ? ' · your accuracy ' + acc.pct + '%' : '') + '</div></div></div>' +
        U().bar(acc ? acc.pct : 0, 'slim wide ' + (acc ? (acc.pct >= 70 ? 'good' : 'bad') : '')) +
        '<div class="row mt"><a class="btn small primary" href="#/guide/' + d.id + '">Quick review</a><a class="btn small" href="#/round/domain/' + d.id + '">5-question round</a></div></div>';
    });
    html += '</div>';
    if ((G.confusables || []).length) {
      html += '<h2 class="section-title">Easy to mix up: side-by-side tables</h2><div class="panel"><ul class="plain two-col">' + G.confusables.map(function (c) { return '<li><a href="#/lesson/' + esc(c.lesson) + '/' + esc(c.section) + '">' + esc(c.title) + '</a> <span class="small muted">' + esc(c.lessonTitle) + '</span></li>'; }).join('') + '</ul></div>';
    }
    html += '</section>';
    return html;
  }

  function domainPage(d) {
    var html = '<section class="screen"><div class="row"><a class="btn small ghost" href="#/guide">Study guide</a><span class="spacer"></span><a class="btn small primary" href="#/round/domain/' + d.id + '">5-question round</a></div>';
    html += '<p class="eyebrow mt">' + d.weight + '% of the exam · about ' + Math.round(d.approx) + ' questions</p><h1>' + esc(d.name) + '</h1>';
    html += '<p class="small muted">Each outline topic below has a quick review and links to the lesson sections that teach it in full.</p>';
    d.objectives.forEach(function (o) {
      html += '<details class="section objective" id="obj-' + esc(o.id) + '"><summary><span class="obj">' + esc(o.id) + '</span> ' + esc(o.text) + (o.cite ? ' <span class="small muted">(' + esc(o.cite) + ')</span>' : '') + (o.links.length ? '' : ' <span class="chip bad small">no lesson yet</span>') + '</summary><div class="section-body">';
      if (o.review && o.review.length) html += '<div class="quick"><p class="quick-title">Quick review</p><ul>' + o.review.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul></div>';
      if (o.links.length) html += '<p class="small"><strong>Full lesson:</strong> ' + o.links.map(function (l) { return '<a href="#/lesson/' + esc(l.lesson) + '/' + esc(l.section) + '">' + esc(l.lessonTitle + ': ' + l.title) + '</a>'; }).join(' · ') + '</p>';
      if (o.questions) html += '<a class="btn small" href="#/round/objective/' + esc(o.id) + '">Practice this topic (' + Math.min(5, o.questions) + ')</a>';
      html += '</div></details>';
    });
    html += '</section>';
    return html;
  }

  // ---------- TINY ROUNDS (one question at a time, graded immediately) ----------
  var rd = null;
  function roundPool(kind, arg) {
    if (kind === 'domain') return C().itemsForDomain(arg);
    if (kind === 'objective') return C().ITEMS.filter(function (x) { return x.objective === arg; });
    if (kind === 'section') return C().itemsForSection(arg);
    if (kind === 'unit') return C().itemsForUnit(arg);
    if (kind === 'mock') {
      var a = store().mockAttempts.filter(function (m) { return m.id === arg; })[0]; if (!a) return [];
      var missedSecs = {}, all = C().MOCK_ORIGINAL.concat(C().MOCK_POOL, C().ITEMS);
      a.ids.forEach(function (id, i) { var it = all.filter(function (x) { return x.id === id; })[0]; if (it && a.picks[i] !== it.answer && it.section) missedSecs[it.section] = true; });
      return C().ITEMS.filter(function (x) { return missedSecs[x.section]; });
    }
    return [];
  }
  function roundTitle(kind, arg) {
    if (kind === 'domain') return (C().DOMAINS[arg] || {}).name || arg;
    if (kind === 'objective') return 'Outline topic ' + arg;
    if (kind === 'section') { var l = C().sectionLink(arg); return l ? l.label : arg; }
    if (kind === 'unit') return C().unitTitle(arg);
    if (kind === 'mock') return 'Lessons behind your mock misses';
    return 'Practice';
  }
  function round(kind, arg) {
    var st = store();
    var pool = roundPool(kind, arg);
    // Unseen and previously missed questions first, so short rounds keep moving through new material.
    var missed = pool.filter(function (x) { return st.missed[x.id] && !st.missed[x.id].fixed; });
    var unseen = pool.filter(function (x) { return !st.items[x.id]; });
    var rest = pool.filter(function (x) { return missed.indexOf(x) < 0 && unseen.indexOf(x) < 0; });
    var list = [], seen = {};
    [U().shuffle(missed), U().shuffle(unseen), U().shuffle(rest)].forEach(function (t) { t.forEach(function (x) { if (list.length < 5 && !seen[x.id]) { list.push(x); seen[x.id] = true; } }); });
    rd = { kind: kind, arg: arg, list: list, i: 0, score: 0, misses: [] };
    if (!list.length) { main().innerHTML = '<section class="screen"><div class="empty">No practice questions here yet. <a href="#/guide">Back to the study guide</a></div></section>'; return; }
    drawRound();
  }
  var keyFn = null;
  document.addEventListener('keydown', function (e) {
    if (!keyFn) return; var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (keyFn(e)) e.preventDefault();
  });
  function drawRound() {
    var it = rd.list[rd.i];
    main().innerHTML = '<section class="screen"><div class="row"><span class="chip">' + esc(roundTitle(rd.kind, rd.arg)) + '</span><span class="spacer"></span><span class="chip">' + (rd.i + 1) + ' / ' + rd.list.length + ' · score ' + rd.score + '</span></div>' + U().bar(U().pct(rd.i, rd.list.length), 'slim wide mt') +
      '<div id="rdBody" class="mt"></div><div class="row mt"><span class="spacer"></span><button class="btn primary" id="rdNext" disabled>' + (rd.i + 1 >= rd.list.length ? 'See results' : 'Next question') + '</button></div></section>';
    var q = U().mcQuestion(document.getElementById('rdBody'), it, function (correct, res) {
      if (correct) rd.score++; else rd.misses.push(it);
      (res.newAchievements || []).forEach(function (a) { U().toast('Achievement unlocked: ' + a.name); });
      var nb = document.getElementById('rdNext'); nb.disabled = false; nb.focus();
    });
    keyFn = function (e) { if (q.answered() && (e.key === 'Enter' || e.key === ' ')) { document.getElementById('rdNext').click(); return true; } return q.handleKey(e.key); };
    document.getElementById('rdNext').addEventListener('click', function () { rd.i++; if (rd.i >= rd.list.length) return roundDone(); drawRound(); });
  }
  function roundDone() {
    keyFn = null;
    var html = '<section class="screen"><div class="panel center"><p class="eyebrow">Round complete</p><div class="stat">' + rd.score + ' / ' + rd.list.length + '</div><p>' + U().pct(rd.score, rd.list.length) + '% correct</p></div>';
    if (rd.misses.length) html += '<h2 class="section-title">Review these</h2><div class="panel"><ul class="plain miss-list">' + rd.misses.map(function (m) { var l = C().sectionLink(m.section); return '<li>' + esc(m.topic) + (l ? ' · <a href="' + esc(l.href) + '">' + esc(l.label) + '</a>' : '') + '</li>'; }).join('') + '</ul></div>';
    html += '<div class="row mt"><button class="btn primary" id="rdAgain">Another round</button>' + (rd.kind === 'domain' ? '<a class="btn" href="#/guide/' + esc(rd.arg) + '">Back to quick review</a>' : '<a class="btn" href="#/guide">Study guide</a>') + '</div></section>';
    main().innerHTML = html;
    var k = rd.kind, a = rd.arg;
    document.getElementById('rdAgain').addEventListener('click', function () { round(k, a); });
  }

  // ---------- QUICK CHECK inside a lesson section (delegated, works after innerHTML renders) ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act="qc-start"]');
    if (!b) return;
    var sid = b.getAttribute('data-section');
    var box = document.getElementById('qc-' + sid); if (!box) return;
    var st = store();
    var pool = C().itemsForSection(sid);
    var list = U().shuffle(pool.filter(function (x) { return !st.items[x.id] || (st.missed[x.id] && !st.missed[x.id].fixed); })).concat(U().shuffle(pool));
    var uniq = [], seen = {}; list.forEach(function (x) { if (!seen[x.id] && uniq.length < 3) { uniq.push(x); seen[x.id] = true; } });
    runCheck(box, uniq, 0, 0);
  });
  function runCheck(box, list, i, score) {
    if (i >= list.length) {
      box.innerHTML = '<div class="qc-done"><strong>Quick check: ' + score + ' of ' + list.length + '.</strong> ' + (score === list.length ? 'Nice. On to the next section.' : 'Reread the part you missed, then try again.') + ' <button class="btn small" data-act="qc-start" data-section="' + esc(box.id.slice(3)) + '">Try again</button></div>';
      return;
    }
    box.innerHTML = '<div class="qc-head small muted">Quick check ' + (i + 1) + ' of ' + list.length + '</div><div class="qc-q"></div><div class="row"><span class="spacer"></span><button class="btn small primary qc-next" disabled>' + (i + 1 >= list.length ? 'Finish' : 'Next') + '</button></div>';
    U().mcQuestion(box.querySelector('.qc-q'), list[i], function (ok) {
      var nb = box.querySelector('.qc-next'); nb.disabled = false;
      nb.addEventListener('click', function () { runCheck(box, list, i + 1, score + (ok ? 1 : 0)); });
    });
  }

  LAS.ui = LAS.ui || {};
  LAS.ui.guideScreens = { guide: guide, round: round, resetKeys: function () { keyFn = null; } };
})(window.LAS = window.LAS || {});
