(function(){
  "use strict";

  var KEY = "kaoyan-mayuan-v1";
  var DATA = (window.MAYUAN || []).map(function(x, i){
    x.idx = i;
    x.key = x.set + "|" + i;
    return x;
  });

  var state = { known: {}, ts: 0 };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.known) state.known = s.known;
      if (s && s.ts) state.ts = s.ts;
    }
  } catch(e){}

  function save(){
    state.ts = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch(e){}
  }

  function esc(s){
    return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c];
    });
  }

  var filter = "all";
  var openAll = false;
  var openSet = {};

  function sets(){
    var seen = [], out = [];
    DATA.forEach(function(x){
      if (seen.indexOf(x.set) < 0){ seen.push(x.set); out.push(x.set); }
    });
    return out;
  }

  function renderFilters(){
    var box = document.getElementById("filters");
    var html = '<button class="chip' + (filter === "all" ? " on" : "") + '" data-f="all">全部</button>';
    sets().forEach(function(s){
      html += '<button class="chip' + (filter === String(s) ? " on" : "") + '" data-f="' + esc(s) + '">第 ' + esc(s) + ' 套</button>';
    });
    var todo = DATA.filter(function(x){ return !state.known[x.key]; }).length;
    html += '<button class="chip' + (filter === "todo" ? " on" : "") + '" data-f="todo">没背会 ' + todo + '</button>';
    box.innerHTML = html;
  }

  function itemHTML(x, seq){
    var known = !!state.known[x.key];
    var open = openAll || !!openSet[x.key];
    return '<div class="card' + (known ? " known" : "") + (open ? " open" : "") + '" data-key="' + esc(x.key) + '">' +
      '<div class="card-head">' +
        '<span class="no">' + esc(x.no || ("第 " + x.set + " 套")) + '</span>' +
        '<span class="q">' + esc(x.t) + '</span>' +
        '<button class="mark' + (known ? " on" : "") + '" data-mark="' + esc(x.key) + '">' + (known ? "背会了" : "标背会") + '</button>' +
        '<span class="arrow">▶</span>' +
      '</div>' +
      '<div class="card-body">' +
        '<ol class="pts">' + (x.a || []).map(function(p){ return '<li>' + esc(p) + '</li>'; }).join("") + '</ol>' +
        ((x.k && x.k.length) ? '<div class="kws">' + x.k.map(function(k){ return '<span class="kw">' + esc(k) + '</span>'; }).join("") + '</div>' : '') +
        (x.tip ? '<div class="tip">' + esc(x.tip) + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  function visible(){
    var q = (document.getElementById("search").value || "").trim().toLowerCase();
    return DATA.filter(function(x){
      if (filter === "todo" && state.known[x.key]) return false;
      if (filter !== "all" && filter !== "todo" && String(x.set) !== filter) return false;
      if (q){
        var hay = ((x.t || "") + " " + (x.a || []).join(" ") + " " + (x.k || []).join(" ") + " " + (x.tip || "")).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function render(){
    renderFilters();
    var list = document.getElementById("list");
    var items = visible();
    var html = "";
    items.forEach(function(x, i){ html += itemHTML(x, i); });
    if (!items.length) html = '<div class="empty">' + (DATA.length ? "这里没有题目。" : "题目还没录入。") + '</div>';
    list.innerHTML = html;
    renderProg();
  }

  function renderProg(){
    var total = DATA.length, done = 0;
    DATA.forEach(function(x){ if (state.known[x.key]) done++; });
    document.getElementById("progTxt").textContent = done + " / " + total + " 背会了";
    document.getElementById("leftTxt").textContent = "还剩 " + (total - done);
    document.getElementById("progFill").style.width = total ? (done / total * 100) + "%" : "0%";
    var b = document.getElementById("btnQuiz");
    if (b) b.textContent = filter === "todo" ? "自测（" + (total - done) + "）" : "自测";
  }

  var timer = null;
  function toast(msg){
    var el = document.getElementById("toast");
    el.textContent = msg; el.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(function(){ el.classList.remove("show"); }, 1600);
  }

  document.getElementById("list").addEventListener("click", function(e){
    var mk = e.target.closest("[data-mark]");
    if (mk){
      e.stopPropagation();
      var k = mk.dataset.mark;
      if (state.known[k]) delete state.known[k]; else state.known[k] = 1;
      save(); render();
      return;
    }
    var head = e.target.closest(".card-head");
    if (!head) return;
    var box = head.parentElement;
    var k = box.dataset.key;
    if (openAll){
      if (openSet[k]) { delete openSet[k]; box.classList.remove("open"); }
      else { openSet[k] = 1; box.classList.add("open"); }
      return;
    }
    if (openSet[k]) delete openSet[k]; else openSet[k] = 1;
    box.classList.toggle("open");
  });

  document.getElementById("filters").addEventListener("click", function(e){
    var chip = e.target.closest("[data-f]");
    if (!chip) return;
    filter = chip.dataset.f;
    openSet = {};
    render();
  });

  document.getElementById("search").addEventListener("input", function(){
    clearTimeout(this._t);
    var self = this;
    this._t = setTimeout(function(){ render(); }, 120);
  });

  document.getElementById("btnOpen").addEventListener("click", function(){
    openAll = !openAll;
    openSet = {};
    this.classList.toggle("on", openAll);
    this.textContent = openAll ? "全收起" : "全展开";
    render();
  });

  /* ---------------- 自测 ---------------- */
  var qs = { list: [], i: 0, right: 0, wrong: 0, answered: false, finished: false, mode: "all" };

  function shuffle(a){
    for (var i = a.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function poolOf(mode){
    if (mode === "todo") return DATA.filter(function(x){ return !state.known[x.key]; });
    if (mode !== "all") return DATA.filter(function(x){ return String(x.set) === String(mode); });
    return DATA.slice();
  }

  function startQuiz(mode){
    if (!mode) mode = filter;
    var pool = shuffle(poolOf(mode));
    if (!pool.length){ toast(mode === "todo" ? "没背会的已经清空了" : "没有题目"); return; }
    qs = { list: pool, i: 0, right: 0, wrong: 0, answered: false, finished: false, mode: mode };
    document.getElementById("quiz").classList.add("show");
    showQ();
  }

  function showQ(){
    var x = qs.list[qs.i];
    if (!x){ finishQuiz(); return; }
    qs.answered = false;
    document.getElementById("qProg").textContent = (qs.i + 1) + " / " + qs.list.length;
    document.getElementById("qNo").textContent = x.no || ("第 " + x.set + " 套");
    document.getElementById("qNo").style.display = "";
    document.getElementById("qQuestion").textContent = x.t;
    document.getElementById("qQuestion").style.display = "";
    document.getElementById("qPts").innerHTML = (x.a || []).map(function(p){ return '<li>' + esc(p) + '</li>'; }).join("");
    document.getElementById("qKws").innerHTML = (x.k && x.k.length)
      ? '<div class="kws">' + x.k.map(function(k){ return '<span class="kw">' + esc(k) + '</span>'; }).join("") + '</div>' : "";
    document.getElementById("qTip").textContent = x.tip || "";
    document.getElementById("qTip").style.display = x.tip ? "" : "none";
    document.getElementById("qAnsBox").classList.remove("show");
    document.getElementById("qDone").style.display = "none";
    document.getElementById("qShow").style.display = "";
    document.getElementById("qShow").textContent = "看答案";
    document.getElementById("qRight").style.display = "none";
    document.getElementById("qWrong").style.display = "none";
    document.querySelector(".quiz-body").scrollTop = 0;
  }

  function reveal(){
    qs.answered = true;
    document.getElementById("qAnsBox").classList.add("show");
    document.getElementById("qShow").style.display = "none";
    document.getElementById("qRight").style.display = "";
    document.getElementById("qWrong").style.display = "";
  }

  function judge(ok){
    if (!qs.answered || qs.finished) return;
    var x = qs.list[qs.i];
    if (ok){ state.known[x.key] = 1; qs.right++; }
    else { delete state.known[x.key]; qs.wrong++; }
    save();
    qs.i++;
    showQ();
  }

  function finishQuiz(){
    qs.finished = true;
    qs.answered = false;
    document.getElementById("qNo").style.display = "none";
    document.getElementById("qQuestion").style.display = "none";
    document.getElementById("qAnsBox").classList.remove("show");
    document.getElementById("qRight").style.display = "none";
    document.getElementById("qWrong").style.display = "none";
    var done = document.getElementById("qDone");
    done.style.display = "";
    var left = DATA.filter(function(x){ return !state.known[x.key]; }).length;
    done.innerHTML = "这一轮走完了。背会 <b>" + qs.right + "</b>　没背会 <i>" + qs.wrong + "</i><br>" +
      (left ? "还剩 <b>" + left + "</b> 道没背会。" : "全部背会了。");
    document.getElementById("qProg").textContent = qs.list.length + " / " + qs.list.length;
    document.getElementById("qShow").style.display = "";
    document.getElementById("qShow").textContent = "再来一轮";
    render();
  }

  document.getElementById("btnQuiz").addEventListener("click", function(){ startQuiz(filter); });

  document.getElementById("qShow").addEventListener("click", function(){
    if (qs.finished){ startQuiz(qs.mode); return; }
    if (!qs.list.length || qs.answered) return;
    reveal();
  });

  document.getElementById("qRight").addEventListener("click", function(){ judge(true); });
  document.getElementById("qWrong").addEventListener("click", function(){ judge(false); });

  document.getElementById("qClose").addEventListener("click", function(){
    document.getElementById("quiz").classList.remove("show");
    qs.list = [];
    render();
  });

  document.addEventListener("keydown", function(e){
    if (!document.getElementById("quiz").classList.contains("show")) return;
    if (e.key === "Escape"){ document.getElementById("qClose").click(); return; }
    if (e.key === " " || e.key === "Enter"){
      if (!qs.answered && !qs.finished){ e.preventDefault(); document.getElementById("qShow").click(); }
    }
    if (qs.answered){
      if (e.key === "1") judge(true);
      if (e.key === "2") judge(false);
    }
  });

  render();
})();
