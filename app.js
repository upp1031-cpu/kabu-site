"use strict";
const D = window.DATA || { rows: [], idx: [], breadth: {} };
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const byCode = Object.fromEntries(D.rows.map(r => [r.c, r]));
const C = { up: "#d0312f", down: "#0a8a5a", upFill: "#ec4647", downFill: "#00a37a", ma5: "#257de0", ma25: "#f47230", ma75: "#00b894", grid: "#eef0f3", axis: "#9aa0a8" };

// ---------- 書式 ----------
const n = (v, d = 0) => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("ja-JP", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 2) => v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + n(v, d) + "%";
const cls = v => v > 0 ? "up" : v < 0 ? "down" : "";
const chgBox = v => `<span class="chgbox ${cls(v)}">${pct(v)}</span>`;
const mk = m => m ? `<span class="mk ${esc(m)}">${esc(m)}</span>` : "";
const times = v => v == null ? "—" : `<span class="${v >= 2 ? "hot" : ""}">${n(v, 2)}倍</span>`;

function spark(vals, w = 70, h = 22) {
  const v = (vals || []).filter(x => x != null);
  if (v.length < 2) return "";
  const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
  const pts = v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 2 - (x - lo) / r * (h - 4)).toFixed(1)}`).join(" ");
  const col = v[v.length - 1] >= v[0] ? C.up : C.down;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${col}" stroke-width="1.5" points="${pts}"/></svg>`;
}

// ---------- 監視・メモ（このブラウザに保存） ----------
const watch = new Set(JSON.parse(localStorage.getItem("watch") || "[]"));
// 監視銘柄.csv の銘柄は、どの機器でも最初から★に入れる（自分で外したものは戻さない）
const watchInfo = Object.fromEntries((D.watch || []).map(w => [w.c, w]));
(() => {
  const seen = new Set(JSON.parse(localStorage.getItem("watchSeen") || "[]"));
  // 入れた日ごとに1回だけ入れる（外したあと、また売られすぎ等で入り直したら戻る）
  (D.watch || []).forEach(w => { const k = w.c + "|" + w.d; if (!seen.has(k) && !seen.has(w.c + "|out|" + w.d)) { watch.add(w.c); seen.add(k); } });
  // 買われすぎで外したものは、この機器の監視からも1回だけ外す（あとで自分で★を押せば戻せる）
  (D.watchOut || []).forEach(o => { const k = o.c + "|out|" + o.d; if (!seen.has(k)) { if (!watchInfo[o.c]) watch.delete(o.c); seen.add(k); } });
  localStorage.setItem("watchSeen", JSON.stringify([...seen]));
  localStorage.setItem("watch", JSON.stringify([...watch]));
})();
function toggleWatch(c) {
  watch.has(c) ? watch.delete(c) : watch.add(c);
  localStorage.setItem("watch", JSON.stringify([...watch]));
  $("#watchCount").textContent = watch.size;
  document.querySelectorAll(`.star[data-c="${c}"]`).forEach(b => b.classList.toggle("on", watch.has(c)));
}
const starBtn = c => `<button class="star ${watch.has(c) ? "on" : ""}" data-c="${c}" title="監視に入れる">★</button>`;

// ---------- 表（並べ替え・もっと見る） ----------
function table(el, cols, rows, opt = {}) {
  let sortKey = opt.sort, dir = opt.dir ?? -1, shown = opt.page || 100;
  function draw() {
    const sorted = sortKey ? [...rows].sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      if (x == null) return 1; if (y == null) return -1;
      return (x > y ? 1 : x < y ? -1 : 0) * dir;
    }) : rows;
    const body = sorted.slice(0, shown).map(r => `<tr class="${r.c ? "click" : ""}" data-c="${r.c || ""}">` +
      cols.map(c => `<td class="${c.l ? "l" : ""} ${c.cls || ""}">${c.f ? c.f(r) : esc(r[c.k])}</td>`).join("") + "</tr>").join("");
    el.innerHTML = `<div class="tablewrap"><table><thead><tr>${cols.map(c =>
      `<th class="${c.l ? "l" : ""} ${c.k === sortKey ? "sorted" : ""}" data-k="${c.k || ""}">${c.h}${c.k === sortKey ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
      <tbody>${body || `<tr><td colspan="${cols.length}" class="empty">該当なし</td></tr>`}</tbody></table></div>` +
      (sorted.length > shown ? `<button class="more">もっと見る（残り ${sorted.length - shown}件）</button>` : "");
    el.querySelectorAll("th[data-k]").forEach(th => th.onclick = () => {
      const k = th.dataset.k; if (!k) return;
      dir = k === sortKey ? -dir : -1; sortKey = k; draw();
    });
    const more = $(".more", el); if (more) more.onclick = () => { shown += 200; draw(); };
    el.querySelectorAll("tbody tr.click").forEach(tr => tr.onclick = e => {
      if (e.target.closest(".star")) { toggleWatch(e.target.closest(".star").dataset.c); return; }
      if (e.target.closest("a")) return;
      openStock(tr.dataset.c);
    });
  }
  draw();
}

// 基本の列（全体・監視で共通）
const baseCols = [
  { h: "", f: r => starBtn(r.c), l: 1 },
  { h: "コード", k: "c", f: r => `<span class="code">${esc(r.c)}</span>`, l: 1 },
  { h: "銘柄名", k: "n", f: r => `<div class="nm-cell">${esc(r.n)}</div>`, l: 1 },
  { h: "市場", k: "mk", f: r => mk(r.mk), l: 1 },
  { h: "20日推移", f: r => spark(r.spark) },
  { h: "終値", k: "close", f: r => n(r.close, r.close < 1000 ? 1 : 0) },
  { h: "前日比", k: "chg", f: r => chgBox(r.chg) },
  { h: "時価総額(億)", k: "cap", f: r => n(r.cap) },
  { h: "売買代金(億)", k: "tv", f: r => n(r.tv, 2) },
  { h: "出来高 5日÷20日", k: "vr", f: r => times(r.vr) },
  { h: "出来高 前日比", k: "vprev", f: r => times(r.vprev) },
  { h: "25日線から", k: "dev25", f: r => `<span class="${cls(r.dev25)}">${pct(r.dev25)}</span>` },
  { h: "RSI", k: "rsi", f: r => `<span class="${r.rsi <= 30 ? "down" : r.rsi >= 70 ? "up" : ""}">${n(r.rsi, 0)}</span>` },
  { h: "1年高値から", k: "hi52", f: r => pct(r.hi52, 1) },
  { h: "PER", k: "per", f: r => n(r.per, 1) },
  { h: "しるし", f: r => r.tags.map(t => `<span class="tag ${t}">${t}</span>`).join(""), l: 1 },
  { h: "リンク", f: r => links(r.c), l: 1 },
];
const links = c => `<a href="https://kabutan.jp/stock/?code=${c}" target="_blank" rel="noopener">株探</a> · <a href="https://jp.tradingview.com/chart/?symbol=TSE:${c}" target="_blank" rel="noopener">TV</a>`;

// ---------- 上の指数カード ----------
function drawMarket() {
  const cards = D.idx.map(i => {
    const ch = i.close - i.prev, p = ch / i.prev * 100;
    return `<div class="idx"><div><div class="nm">${esc(i.name)} <span style="color:#bbb">${esc(i.date)}</span></div>
      <div class="v">${n(i.close, 2)}</div><div class="${cls(ch)}" style="font-size:12px">${ch > 0 ? "+" : ""}${n(ch, 2)}　${pct(p)}</div></div>
      ${spark(i.spark, 90, 34)}</div>`;
  });
  const b = D.breadth || {}, tot = (b.up + b.flat + b.down) || 1;
  cards.push(`<div class="idx breadth" style="display:block"><div class="nm">騰落銘柄数（${esc(D.day)}）</div>
    <div class="nums"><span class="up">値上がり <b>${n(b.up)}</b></span><span style="color:#888">変わらず ${n(b.flat)}</span><span class="down">値下がり <b>${n(b.down)}</b></span></div>
    <div class="bar"><i style="flex:${b.up / tot};background:${C.upFill}"></i><i style="flex:${b.flat / tot};background:#cfd3d9"></i><i style="flex:${b.down / tot};background:${C.downFill}"></i></div></div>`);
  $("#market").innerHTML = cards.join("");
}

// ---------- 各タブ ----------
const views = {};

views.all = el => {
  const st = { mk: "", chip: "" };
  const chips = [["", "すべて"], ["vol", "出来高急増（5日÷20日 2倍以上）"], ["surge", "今日+10%以上"], ["drop", "今日-10%以下"],
    ["合図", "今日の合図"], ["逆三尊", "逆三尊"], ["埋もれ株", "埋もれ株"], ["開示", "最近の開示"], ["dip", "25日線から-15%以下"],
    ["os", "売られすぎ（RSI30以下）"], ["ob", "買われすぎ（RSI70以上）"]];
  el.innerHTML = `<div class="panel"><h2>全体管理表 <span class="pill" id="cnt"></span></h2>
    <p class="note">${esc(D.day)} の終値。売買代金・出来高の倍率は東証の日足から。行をクリックすると個別画面へ。</p>
    <div class="bar-row"><select id="mkSel"><option value="">すべての市場</option><option>プライム</option><option>スタンダード</option><option>グロース</option></select>
    ${chips.map(([k, t]) => `<button class="chip" data-k="${k}">${t}</button>`).join("")}</div><div id="tbl"></div></div>`;
  const draw = () => {
    let rows = D.rows.filter(r => !st.mk || r.mk === st.mk);
    const f = {
      vol: r => r.vr >= 2, surge: r => r.chg >= 10, drop: r => r.chg <= -10, dip: r => r.dev25 <= -15,
      os: r => r.rsi != null && r.rsi <= 30, ob: r => r.rsi >= 70,
    }[st.chip] || (st.chip ? r => r.tags.includes(st.chip) : null);
    if (f) rows = rows.filter(f);
    $("#cnt", el).textContent = n(rows.length) + " 銘柄";
    el.querySelectorAll(".chip").forEach(b => b.classList.toggle("on", b.dataset.k === st.chip));
    const sk = { vol: "vr", dip: "dev25", os: "rsi", ob: "rsi" }[st.chip] || "chg";
    table($("#tbl", el), baseCols, rows, { sort: sk, dir: ["drop", "dip", "os"].includes(st.chip) ? 1 : -1 });
  };
  $("#mkSel", el).onchange = e => { st.mk = e.target.value; draw(); };
  el.querySelectorAll(".chip").forEach(b => b.onclick = () => { st.chip = b.dataset.k; draw(); });
  draw();
};

views.watch = el => {
  const rows = [...watch].map(c => byCode[c] && { ...byCode[c], wd: (watchInfo[c] || {}).d, why: (watchInfo[c] || {}).why,
    since: (watchInfo[c] || {}).since, star: (watchInfo[c] || {}).star || 0,
    sc: (watchInfo[c] || {}).sc ?? -1, pts: (watchInfo[c] || {}).pts || [] }).filter(Boolean);
  const gsN = rows.filter(r => r.mk !== "プライム").length;
  el.innerHTML = `<div class="panel"><h2>監視銘柄 <span class="pill">${rows.length}</span></h2>
    <p class="note">「右肩で上がりそう」な兆候が出た銘柄（毎日自動で追加）と、★を押した銘柄。点数の高い順に並べています（50点から、良い所を足し・悪い所を引く。80点以上＝買い候補、60〜79点＝様子見、59点以下＝弱い。決算の数字は少し遅れて入ることがあります）。★をもう一度押すと外れます（外したものはこの機器では戻りません）。</p>
    <div class="bar-row"><button class="chip on" data-m="gs">グロース・スタンダード（${gsN}）</button><button class="chip" data-m="p">プライム（${rows.length - gsN}）</button><button class="chip" data-m="">すべて（${rows.length}）</button></div>
    <div id="tbl"></div></div>
    <div class="panel"><h2>点数に入れている世の中の流れ</h2><p class="note">大手（モルガン・スタンレー、ゴールドマン、ニッセイ基礎研、アモーヴァなど）の見方と高市政権の重点分野を${esc((D.macro || {}).date || "")}に調べ、業種ごとに点を足し引きしています。当たっているかは下の答え合わせで毎日確かめ、点も自動で直ります。</p><div id="macro"></div></div>
    <div class="panel"><h2>点数の答え合わせ</h2><div id="learn"></div></div>
    <div class="panel"><h2>買われすぎで外した銘柄</h2><p class="note">RSIが70以上になったら自動で外します。</p><div id="outTbl"></div></div>`;
  drawLearn($("#learn", el));
  table($("#macro", el), [
    { h: "流れ", k: "t", l: 1 }, { h: "中身", l: 1, f: r => `<span style="white-space:normal;display:inline-block;min-width:200px">${esc(r.s)}</span>` },
    { h: "追い風", l: 1, f: r => `<span class="up">${esc(r.plus || "—")}</span>` }, { h: "逆風", l: 1, f: r => `<span class="down">${esc(r.minus || "—")}</span>` },
  ], (D.macro || {}).note || [], { sort: null });
  const outRows = (D.watchOut || []).slice().reverse().map(o => ({ ...o, now: byCode[o.c] }));
  table($("#outTbl", el), [
    { h: "外した日", k: "d", l: 1 }, { h: "コード", k: "c", l: 1 }, { h: "銘柄名", f: r => `<div class="nm-cell">${esc(r.n)}</div>`, l: 1 },
    { h: "今の株価", f: r => r.now ? n(r.now.close) : "—" }, { h: "前日比", f: r => r.now ? chgBox(r.now.chg) : "—" },
    { h: "理由", l: 1, f: r => `<span style="white-space:normal;display:inline-block;min-width:220px">${esc(r.why)}</span>` },
  ], outRows, { sort: null, page: 30 });
  if (!rows.length) { $("#tbl", el).innerHTML = `<div class="empty">まだありません。表の ★ を押すとここに入ります。</div>`; return; }
  rows.sort((a, b) => b.sc - a.sc || String(b.wd || "").localeCompare(String(a.wd || "")));
  const scoreBox = r => {
    if (r.sc < 0) return '<span class="tag">—</span>';
    const [bg, fg, word] = r.sc >= 80 ? ["#fff4dc", "#b26b00", "買い候補"] : r.sc >= 60 ? ["#eef4ff", "#2559b8", "様子見"] : ["#f1f1f1", "#777", "弱い"];
    return `<span class="tag" style="background:${bg};color:${fg};font-weight:700;white-space:nowrap"><b style="font-size:1.15em">${r.sc}</b>点 ${word}</span>`;
  };
  const cols = baseCols.slice(0, 3).concat([
    { h: "点数", k: "sc", f: scoreBox, l: 1 },
    { h: "点数の内訳", l: 1, f: r => `<span style="white-space:normal;display:inline-block;min-width:200px;font-size:.85em;line-height:1.5">${
      r.pts.map(p => `<span class="${p[0] === "+" ? "up" : "down"}">${esc(p)}</span>`).join("<br>")}</span>` },
  ], baseCols.slice(3, 7), [
    { h: "RSI", k: "rsi", f: r => `<span class="${r.rsi <= 30 ? "down" : r.rsi >= 70 ? "up" : ""}">${n(r.rsi, 0)}</span>` },
    { h: "入れた日", k: "wd", l: 1, f: r => esc(r.wd || "自分で★") },
    { h: "入れた日から", k: "since", f: r => `<span class="${cls(r.since)}">${pct(r.since, 1)}</span>` },
    { h: "理由", l: 1, f: r => `<span style="white-space:normal;display:inline-block;min-width:220px">${esc(r.why || "")}</span>` },
  ], baseCols.slice(9, 12), baseCols.slice(-1));
  const draw = m => {
    el.querySelectorAll(".chip[data-m]").forEach(b => b.classList.toggle("on", b.dataset.m === m));
    table($("#tbl", el), cols, rows.filter(r => !m || (m === "gs") === (r.mk !== "プライム")), { sort: null });
  };
  el.querySelectorAll(".chip[data-m]").forEach(b => b.onclick = () => draw(b.dataset.m));
  draw("gs");
};

const drawLearn = el => {
  const L = D.scoreLearn || {};
  const wrap = s => `<span style="white-space:normal;display:inline-block;min-width:200px;font-size:.85em">${esc(s)}</span>`;
  el.innerHTML = `<p class="note">毎日、監視銘柄と候補（逆三尊・埋もれ株・売られすぎ）の点数を記録し、5日後・20日後（約1か月）に<b>市場の真ん中と比べてどうなったか</b>を見ています。
    記録は${esc(L.first || "今日")}から ${L.days || 0}日分です。20日たった記録が十分（1つの条件で60件・15銘柄以上）たまると、その条件の点を自動で直します（最初の点から±10点まで。市場より1%よく動く条件なら+2点）。今直っている条件: ${L.learned || 0}個。</p>
    <h3>点数ごとの成績</h3><div id="lBand"></div>
    <h3>点数が低いのに急騰した（20日以内に+15%以上）</h3><div id="lLow"></div>
    <h3>点数が高いのに急落した（20日以内に-10%以下）</h3><div id="lHigh"></div>
    <h3>条件ごとの効き目</h3><p class="note">「市場との差」は、その条件がついた銘柄が、記録全体の平均より20日後にどれだけよく（悪く）動いたか。</p><div id="lFac"></div>`;
  const ex = v => v == null ? "—" : `<span class="${cls(v)}">${pct(v, 2)}</span>`;
  table($("#lBand", el), [
    { h: "点数", k: "band", l: 1 }, { h: "5日後 件数", k: "n5" }, { h: "5日後 市場との差", f: r => ex(r.e5) },
    { h: "20日後 件数", k: "n20" }, { h: "20日後 市場との差", f: r => ex(r.e20) },
    { h: "市場に勝った率", f: r => r.win == null ? "—" : r.win + "%" }, { h: "急騰(+15%)した率", f: r => r.surge == null ? "—" : r.surge + "%" },
  ], L.bands || [], { sort: null });
  const miss = [
    { h: "記録した日", k: "d", l: 1 }, { h: "コード", k: "c", l: 1 }, { h: "銘柄名", f: r => `<div class="nm-cell">${esc(r.n)}</div>`, l: 1 },
    { h: "その日の点数", k: "sc" }, { h: "20日の最高", f: r => ex(r.up) }, { h: "20日の最低", f: r => ex(r.dn) },
    { h: "その日の条件", l: 1, f: r => wrap((r.why || []).join("・")) },
  ];
  const empty = (box, rs) => { if (!rs.length) box.innerHTML = '<div class="empty">まだありません（記録が貯まると出ます）</div>'; };
  table($("#lLow", el), miss, (L.lowSurge || []).slice().reverse(), { sort: null }); empty($("#lLow", el), L.lowSurge || []);
  table($("#lHigh", el), miss, (L.highDrop || []).slice().reverse(), { sort: null }); empty($("#lHigh", el), L.highDrop || []);
  table($("#lFac", el), [
    { h: "条件", k: "name", l: 1 }, { h: "最初の点", f: r => (r.w0 > 0 ? "+" : "") + r.w0 },
    { h: "今の点", f: r => `<b class="${r.w !== r.w0 ? (r.w > r.w0 ? "up" : "down") : ""}">${(r.w > 0 ? "+" : "") + r.w}</b>` },
    { h: "件数", k: "n" }, { h: "銘柄数", k: "codes" }, { h: "市場との差", f: r => ex(r.eff) },
    { h: "急騰した率", f: r => r.surge == null ? "—" : `${r.surge}%（全体${r.surgeAll}%）` },
  ], L.factors || [], { sort: null });
};

const withRow = (r, code = "コード") =>({ ...r, c: r[code], now: byCode[r[code]] });
const nowCols = [
  { h: "今の株価", f: r => r.now ? n(r.now.close) : "—" },
  { h: "前日比", f: r => r.now ? chgBox(r.now.chg) : "—" },
  { h: "20日推移", f: r => r.now ? spark(r.now.spark) : "" },
];

views.sig = el => {
  const rows = (D.sig || []).map(r => withRow(r));
  el.innerHTML = `<div class="panel"><h2>今日の合図 <span class="pill">${esc(D.sigDay || "")}</span></h2>
    <p class="note">株ループ（平日15時45分）が見つけた合図の記録。新しい順。見込み = 過去5年の学習で「市場より上がりそうな分」。</p><div id="tbl"></div></div>`;
  table($("#tbl", el), [
    { h: "", f: r => starBtn(r.c), l: 1 },
    { h: "日付", k: "合図の日", l: 1 }, { h: "合図", k: "合図", l: 1 },
    { h: "コード", k: "c", l: 1 }, { h: "銘柄名", k: "銘柄名", f: r => `<div class="nm-cell">${esc(r.銘柄名)}</div>`, l: 1 },
    { h: "市場", f: r => mk(r.市場), l: 1 },
    { h: "見込み", k: "期待度(%)", f: r => `<span class="${cls(r["期待度(%)"])}">${pct(r["期待度(%)"], 1)}</span>` },
    { h: "点数", k: "形の点数" }, { h: "合図の日の株価", k: "合図の日の株価", f: r => n(r.合図の日の株価) },
    ...nowCols,
    { h: "損切り", k: "損切り", f: r => n(r.損切り) }, { h: "目標", k: "目標", f: r => n(r.目標) },
    { h: "1週間後", k: "1週間後(%)", f: r => `<span class="${cls(r["1週間後(%)"])}">${pct(r["1週間後(%)"], 1)}</span>` },
    { h: "1か月後", k: "1か月後(%)", f: r => `<span class="${cls(r["1か月後(%)"])}">${pct(r["1か月後(%)"], 1)}</span>` },
  ], rows, { sort: "合図の日" });
};

views.hs = el => {
  const rows = (D.hs || []).map(r => withRow(r));
  el.innerHTML = `<div class="panel"><h2>逆三尊（週足）<span class="pill">${rows.length}</span></h2>
    <p class="note">暴落したあとの週足の逆三尊。点数は形のきれいさ。ネックラインを出来高を伴って上抜ければ「本物」。</p><div id="tbl"></div></div>`;
  table($("#tbl", el), [
    { h: "", f: r => starBtn(r.c), l: 1 },
    { h: "コード", k: "c", l: 1 }, { h: "銘柄名", f: r => `<div class="nm-cell">${esc(r.銘柄名)}</div>`, l: 1 },
    { h: "市場", f: r => mk(r.市場), l: 1 }, { h: "状態", k: "状態", l: 1 }, { h: "本物/だまし", k: "本物/だまし", l: 1 },
    { h: "点数", k: "形の点数" }, { h: "株価", k: "株価", f: r => n(r.株価) }, ...nowCols.slice(1),
    { h: "ネックまで", k: "ネックラインまで(%)", f: r => pct(r["ネックラインまで(%)"], 1) },
    { h: "損切り", k: "損切り(右肩の安値)", f: r => n(r["損切り(右肩の安値)"]) },
    { h: "目標", k: "目標株価", f: r => n(r.目標株価) },
    { h: "出来高 5日÷20日", k: "出来高 5日÷20日", f: r => times(r["出来高 5日÷20日"]) },
    { h: "PER", k: "PER", f: r => n(r.PER, 1) }, { h: "直近四半期", k: "直近四半期", l: 1 },
  ], rows, { sort: "形の点数" });
};

views.gems = el => {
  const rows = (D.gems || []).map(r => withRow(r));
  el.innerHTML = `<div class="panel"><h2>埋もれ株（グロース・スタンダード）<span class="pill">${rows.length}</span></h2>
    <p class="note">業績がいい×割安×財務が安全×まだ売買が少ない会社。「◎×動き出し」は過去5年で3か月後に市場より約+4.6%。</p><div id="tbl"></div></div>`;
  table($("#tbl", el), [
    { h: "", f: r => starBtn(r.c), l: 1 },
    { h: "ランク", k: "ランク", l: 1 }, { h: "コード", k: "c", l: 1 },
    { h: "銘柄名", f: r => `<div class="nm-cell">${esc(r.銘柄名)}</div>`, l: 1 }, { h: "市場", f: r => mk(r.市場), l: 1 },
    { h: "株価", k: "株価", f: r => n(r.株価) }, ...nowCols.slice(1),
    { h: "時価総額(億)", k: "時価総額(億円)", f: r => n(r["時価総額(億円)"]) },
    { h: "売上の伸び", k: "売上の伸び(%)", f: r => pct(r["売上の伸び(%)"], 0) },
    { h: "営業利益の伸び", k: "営業利益の伸び(%)", f: r => pct(r["営業利益の伸び(%)"], 0) },
    { h: "PER", k: "PER", f: r => n(r.PER, 1) }, { h: "PBR", k: "PBR", f: r => n(r.PBR, 2) },
    { h: "自己資本比率", k: "自己資本比率(%)", f: r => n(r["自己資本比率(%)"], 0) + "%" },
    { h: "直近四半期", k: "直近四半期", l: 1 },
  ], rows, { sort: null });
};

views.surge = el => {
  const rows = (D.surges || []).map(r => ({ ...r, now: byCode[r.c] }));
  el.innerHTML = `<div class="panel"><h2>急騰（1日で+15%以上・直近30日）<span class="pill">${rows.length}</span></h2>
    <p class="note">「その後」は急騰した日の終値から今日までの動き。</p><div id="tbl"></div></div>`;
  table($("#tbl", el), [
    { h: "", f: r => starBtn(r.c), l: 1 },
    { h: "急騰した日", k: "d", l: 1 }, { h: "コード", k: "c", l: 1 },
    { h: "銘柄名", f: r => `<div class="nm-cell">${esc(r.n)}</div>`, l: 1 }, { h: "市場", f: r => mk(r.mk), l: 1 },
    { h: "その日の終値", k: "close", f: r => n(r.close) }, { h: "その日の上げ", k: "chg", f: r => chgBox(r.chg) },
    { h: "出来高（ふだんの何倍）", k: "vr", f: r => times(r.vr) },
    { h: "その後", k: "after", f: r => `<span class="${cls(r.after)}">${pct(r.after, 1)}</span>` },
    { h: "20日推移", f: r => r.now ? spark(r.now.spark) : "" },
  ], rows, { sort: "d" });
};

views.ir = el => {
  const tags = ["", ...new Set((D.ir || []).map(r => r.tag))];
  const days = [...new Set((D.ir || []).map(r => r.d))];
  const st = { tag: "", day: days[0] || "", mine: false };
  el.innerHTML = `<div class="panel"><h2>適時開示（TDnet・直近7日）</h2>
    <p class="note">31日分は各銘柄の個別画面で見られます。赤い「注意」は 下方修正・調査委員会・特別損失 などの言葉が入ったもの。</p>
    <div class="bar-row"><select id="day">${days.map(d => `<option>${d}</option>`).join("")}<option value="">7日分すべて</option></select>
    ${tags.map(t => `<button class="chip" data-t="${t}">${t || "すべて"}</button>`).join("")}
    <button class="chip" id="mine">★監視・合図・逆三尊・埋もれ株だけ</button></div><div id="tbl"></div></div>
    <div class="panel"><h2>海外の機関投資家の大量保有報告書（EDINET・直近14日）</h2>
    <p class="note">${(D.frn || []).length ? "保有が増えた（新しく5%超え・買い増し）は点数+、減ったは点数−。" : "まだ読めていません（このパソコンの EDINETの鍵.txt に鍵を貼ると、次の更新から出ます）。"}</p><div id="frn"></div></div>`;
  if ((D.frn || []).length) table($("#frn", el), [
    { h: "日付", k: "d", l: 1 }, { h: "コード", k: "code", l: 1 },
    { h: "会社名", f: r => `<div class="nm-cell">${esc(byCode[r.c] ? byCode[r.c].n : "")}</div>`, l: 1 },
    { h: "海外の投資家", f: r => esc(r.filer), l: 1 },
    { h: "保有", f: r => r.now == null ? esc(r.kind) : `${r.prev == null ? "" : r.prev.toFixed(2) + "% → "}<b>${r.now.toFixed(2)}%</b>`, l: 1 },
    { h: "", f: r => r.now != null && r.prev != null ? (r.now > r.prev ? '<span class="tag">増</span>' : r.now < r.prev ? '<span class="tag warn">減</span>' : "") : "", l: 1 },
    { h: "書類", f: r => `<a href="${esc(r.url)}" target="_blank" rel="noopener">開く</a>`, l: 1 },
    { h: "前日比", f: r => byCode[r.c] ? chgBox(byCode[r.c].chg) : "" },
  ], D.frn.map(r => ({ ...r, code: r.c, c: byCode[r.c] ? r.c : "" })), { sort: null, page: 200 });
  const mine = c => watch.has(c) || (byCode[c] && byCode[c].tags.some(t => t !== "開示"));
  const draw = () => {
    let rows = (D.ir || []).filter(r => (!st.day || r.d === st.day) && (!st.tag || r.tag === st.tag) && (!st.mine || mine(r.c)));
    el.querySelectorAll(".chip[data-t]").forEach(b => b.classList.toggle("on", b.dataset.t === st.tag));
    $("#mine", el).classList.toggle("on", st.mine);
    table($("#tbl", el), [
      { h: "日付", k: "d", l: 1 }, { h: "時刻", k: "t", l: 1 }, { h: "コード", k: "code", l: 1 },
      { h: "会社名", f: r => `<div class="nm-cell">${esc(r.n)}</div>`, l: 1 },
      { h: "分類", f: r => `<span class="tag">${esc(r.tag)}</span>${r.warn ? '<span class="tag warn">注意</span>' : ""}`, l: 1 },
      { h: "見出し", f: r => `<a href="${esc(r.url.startsWith("http") ? r.url : "https://www.release.tdnet.info/inbs/" + r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`, l: 1 },
      { h: "前日比", f: r => byCode[r.c] ? chgBox(byCode[r.c].chg) : "" },
    ], rows.map(r => ({ ...r, code: r.c, c: byCode[r.c] ? r.c : "" })), { sort: null, page: 200 });
  };
  $("#day", el).onchange = e => { st.day = e.target.value; draw(); };
  el.querySelectorAll(".chip[data-t]").forEach(b => b.onclick = () => { st.tag = b.dataset.t; draw(); });
  $("#mine", el).onclick = () => { st.mine = !st.mine; draw(); };
  draw();
};

views.check = el => {
  const s = (D.summary || []).filter(r => r["件数"] > 0);
  el.innerHTML = `<div class="panel"><h2>合図の答え合わせ</h2>
    <p class="note">合図を出したあと、本当に上がったか。「全銘柄との差」がプラスなら市場に勝っている。</p><div id="t1"></div></div>
    <div class="panel"><h2>日経予想</h2><pre class="txt">${esc(D.nkText || "（まだありません）")}</pre><div id="t2" style="margin-top:10px"></div></div>`;
  const p = k => ({ h: k.replace("(%)", ""), k, f: r => r[k] == null ? "—" : `<span class="${k.includes("差") || k.includes("平均") ? cls(r[k]) : ""}">${n(r[k], 1)}${k.includes("%") ? "%" : ""}</span>` });
  table($("#t1", el), [{ h: "合図", k: "合図", l: 1 }, { h: "点数帯", k: "点数帯", l: 1 }, { h: "件数", k: "件数" },
    p("1週間後の平均(%)"), p("1か月後がわかった件数"), p("1か月後の平均(%)"), p("1か月後に上がった割合(%)"),
    p("全銘柄との差(%)"), p("損切りに当たった割合(%)"), p("目標に届いた割合(%)")], s, { sort: null });
  const nk = (D.nk || []).slice().reverse();
  table($("#t2", el), Object.keys(nk[0] || {}).map(k => ({ h: k, k, l: k === "方法" || k === "予想の向き" })), nk, { sort: null });
};

// ---------- 個別 ----------
let current = null, period = 120;
window.__stock = s => { current = s; if (location.hash.startsWith("#detail")) views.detail($("#view")); };
function openStock(c) { location.hash = "#detail/" + c; }
function loadStock(c) {
  if (current && current.c === c) return true;
  const sc = document.createElement("script");
  sc.src = `data/s/${c}.js?${D.updated || ""}`;
  sc.onerror = () => { $("#view").innerHTML = `<div class="panel empty">${esc(c)} のデータがありません。</div>`; };
  document.body.appendChild(sc);
  return false;
}

views.detail = el => {
  const c = location.hash.split("/")[1] || [...watch][0] || (D.rows[0] || {}).c;
  if (!c) { el.innerHTML = `<div class="panel empty">上の検索で銘柄を選んでください。</div>`; return; }
  if (!loadStock(c)) { el.innerHTML = `<div class="panel empty">読み込み中…</div>`; return; }
  const s = current, r = byCode[c] || {}, last = s.cl.length - 1;
  const f = s.fund || {}, memoKey = "memo:" + c;
  const kv = obj => `<div class="kv">${Object.entries(obj).map(([k, v]) => `<span>${esc(k)}</span><span>${v}</span>`).join("")}</div>`;
  const rsi = rsiCalc(s.cl, 14);
  const hs = s.hs, gem = s.gem;
  el.innerHTML = `<div class="detail"><div class="panel">
    <div class="dhead"><div><div class="code">${esc(c)}　${mk(s.mk)}　${esc(s.ind)}</div><div class="title">${esc(s.n)}</div></div>
    <div><div class="price">${n(s.cl[last])}<span style="font-size:13px">円</span></div><div>${chgBox(r.chg)}</div></div></div>
    <div class="ohlc">${esc(s.t[last])}　始 ${n(s.o[last])}　高 ${n(s.h[last])}　安 ${n(s.l[last])}　終 ${n(s.cl[last])}　出来高 ${n(s.v[last])}</div>
    <div class="bar-row" style="justify-content:space-between"><div class="legend">
      <span><i style="background:${C.ma5}"></i>5日線</span><span><i style="background:${C.ma25}"></i>25日線</span><span><i style="background:${C.ma75}"></i>75日線</span>
      ${hs ? `<span><i style="background:#6a4ce2;height:0;border-top:2px dashed #6a4ce2"></i>ネックライン ${n(hs.ネックライン)}</span>` : ""}</div>
      <div>${[60, 120, 250].map(p => `<button class="btn ${p === period ? "on" : ""}" data-p="${p}">${p}日</button>`).join(" ")}</div></div>
    <canvas id="chart"></canvas>
    <div class="legend" style="margin-top:6px"><span>RSI(14) 今 ${n(rsi[last], 1)}（70以上=買われすぎ／30以下=売られすぎ）</span></div>
    <canvas id="rsi"></canvas>
    </div>
    <div class="panel side">
      <h3>監視・リンク</h3>
      <div class="bar-row"><button class="btn ${watch.has(c) ? "on" : ""}" id="w">${watch.has(c) ? "★ 監視中" : "☆ 監視に入れる"}</button>${links(c)}</div>
      <h3>メモ</h3><textarea id="memo" placeholder="気づいたこと・次に確かめることを書く（このブラウザに保存）">${esc(localStorage.getItem(memoKey) || "")}</textarea>
      <h3>テクニカル</h3>${kv({
        "25日線から": pct(r.dev25), "1年高値から": pct(r.hi52, 1), "出来高 5日÷20日": times(r.vr),
        "売買代金": n(r.tv, 2) + " 億円", "RSI(14)": n(rsi[last], 1) })}
      <h3>業績・割安さ</h3>${kv({
        "時価総額": n(r.cap) + " 億円", "PER": n(f.PER ?? r.per, 1), "PBR": n(f.PBR ?? r.pbr, 2), "ROE": pct(f["ROE(%)"], 1),
        "自己資本比率": pct(f["自己資本比率(%)"], 0), "売上の伸び": pct(f["売上の伸び(%)"], 1), "営業利益の伸び": pct(f["営業利益の伸び(%)"], 1),
        "直近四半期": esc(f.直近四半期 || "—") })}
      ${s.years && s.years.length ? `<h3>年ごとの数字（億円）</h3><div class="tablewrap"><table><thead><tr><th class="l">年</th>${Object.keys(s.years[0]).filter(k => k !== "y").map(k => `<th>${esc(k)}</th>`).join("")}</tr></thead>
        <tbody>${s.years.map(y => `<tr><td class="l">${esc(y.y)}</td>${Object.keys(y).filter(k => k !== "y").map(k => `<td class="${cls(y[k] < 0 ? -1 : 0)}">${n(y[k], 1)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
      ${hs ? `<h3>逆三尊</h3>${kv({ "状態": esc(hs.状態), "本物/だまし": esc(hs["本物/だまし"]), "点数": hs.形の点数, "ネックライン": n(hs.ネックライン), "損切り": n(hs["損切り(右肩の安値)"]), "目標": n(hs.目標株価) })}` : ""}
      ${gem ? `<h3>埋もれ株</h3>${kv({ "ランク": esc(gem.ランク), "出来高の目覚め": n(gem["出来高の目覚め(5日÷60日)"], 2) + "倍" })}` : ""}
      <h3>適時開示（31日）</h3><div class="irlist">${(s.ir || []).map(i => `<div>${esc(i.d.slice(5))} ${esc(i.t)} ${i.warn ? '<span class="tag warn">注意</span>' : `<span class="tag">${esc(i.tag)}</span>`}<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a></div>`).join("") || '<div style="color:#999">なし</div>'}</div>
    </div></div>`;
  $("#w", el).onclick = () => { toggleWatch(c); views.detail(el); };
  $("#memo", el).oninput = e => localStorage.setItem(memoKey, e.target.value);
  el.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { period = +b.dataset.p; views.detail(el); });
  drawCandles($("#chart", el), s, rsi, hs);
};

function ma(a, k) { return a.map((_, i) => i < k - 1 ? null : a.slice(i - k + 1, i + 1).reduce((x, y) => x + y, 0) / k); }
function rsiCalc(a, k) {
  const out = a.map(() => null); let g = 0, l = 0;
  for (let i = 1; i < a.length; i++) {
    const d = a[i] - a[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += up / k; l += dn / k; if (i === k) out[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
    else { g = (g * (k - 1) + up) / k; l = (l * (k - 1) + dn) / k; out[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
  }
  return out;
}

function setupCanvas(cv, h) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px";
  const g = cv.getContext("2d"); g.scale(dpr, dpr); g.font = "11px system-ui, sans-serif";
  return [g, w];
}

function drawCandles(cv, s, rsi, hs) {
  const all = s.cl.length, from = Math.max(0, all - period), N = all - from;
  const m5 = ma(s.cl, 5), m25 = ma(s.cl, 25), m75 = ma(s.cl, 75);
  const H = 380, PH = 270, VH = 70, right = 56;
  const paint = hover => {
    const [g, W] = setupCanvas(cv, H), pw = W - right, bw = pw / N;
    let lo = Infinity, hi = -Infinity;
    for (let i = from; i < all; i++) { lo = Math.min(lo, s.l[i]); hi = Math.max(hi, s.h[i]); }
    if (hs && hs.ネックライン) { lo = Math.min(lo, hs.ネックライン); hi = Math.max(hi, hs.ネックライン); }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const y = v => 8 + (hi - v) / (hi - lo) * (PH - 16);
    const vmax = Math.max(...s.v.slice(from)) || 1;
    // 目盛り
    g.strokeStyle = C.grid; g.fillStyle = C.axis; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const v = lo + (hi - lo) * k / 4, yy = Math.round(y(v)) + .5;
      g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke(); g.fillText(n(v), pw + 6, yy + 4);
    }
    const step = Math.ceil(N / 6);
    for (let i = from; i < all; i += step) g.fillText(s.t[i].slice(5).replace("-", "/"), (i - from) * bw, H - 2);
    // ろうそく足と出来高
    for (let i = from; i < all; i++) {
      const x = (i - from) * bw, cx = x + bw / 2, upd = s.cl[i] >= s.o[i];
      g.strokeStyle = g.fillStyle = upd ? C.upFill : C.downFill;
      g.beginPath(); g.moveTo(Math.round(cx) + .5, y(s.h[i])); g.lineTo(Math.round(cx) + .5, y(s.l[i])); g.stroke();
      const top = y(Math.max(s.o[i], s.cl[i])), bh = Math.max(1, Math.abs(y(s.o[i]) - y(s.cl[i])));
      g.fillRect(x + bw * .15, top, Math.max(1, bw * .7), bh);
      const vh = s.v[i] / vmax * (VH - 6);
      g.globalAlpha = .45; g.fillRect(x + bw * .15, PH + VH - vh, Math.max(1, bw * .7), vh); g.globalAlpha = 1;
    }
    // 移動平均
    [[m5, C.ma5], [m25, C.ma25], [m75, C.ma75]].forEach(([a, col]) => {
      g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); let st = false;
      for (let i = from; i < all; i++) { if (a[i] == null) continue; const xx = (i - from) * bw + bw / 2; st ? g.lineTo(xx, y(a[i])) : g.moveTo(xx, y(a[i])); st = true; }
      g.stroke();
    });
    if (hs && hs.ネックライン) {
      g.setLineDash([5, 4]); g.strokeStyle = "#6a4ce2"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, y(hs.ネックライン)); g.lineTo(pw, y(hs.ネックライン)); g.stroke(); g.setLineDash([]);
    }
    // 今の値
    const yc = y(s.cl[all - 1]);
    g.fillStyle = s.cl[all - 1] >= s.cl[all - 2] ? C.up : C.down; g.fillRect(pw + 2, yc - 8, right - 2, 16);
    g.fillStyle = "#fff"; g.fillText(n(s.cl[all - 1]), pw + 6, yc + 4);
    // 十字線
    if (hover != null) {
      const xx = (hover - from) * bw + bw / 2;
      g.strokeStyle = "#888"; g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, PH + VH); g.stroke(); g.setLineDash([]);
    }
    drawRsi($("#rsi"), rsi, from, all, right, hover);
    return bw;
  };
  let bw = paint(null);
  const tip = $("#tip");
  cv.onmousemove = e => {
    const rect = cv.getBoundingClientRect(), i = from + Math.floor((e.clientX - rect.left) / bw);
    if (i < from || i >= all) { tip.hidden = true; return; }
    bw = paint(i);
    const ch = i > 0 ? (s.cl[i] / s.cl[i - 1] - 1) * 100 : null;
    tip.innerHTML = `<b>${s.t[i]}</b><br>始 ${n(s.o[i])}　高 ${n(s.h[i])}<br>安 ${n(s.l[i])}　終 <b>${n(s.cl[i])}</b> <span class="${cls(ch)}">${pct(ch)}</span><br>出来高 ${n(s.v[i])}<br>
      <span style="color:${C.ma5}">━</span> 5日 ${n(m5[i])}　<span style="color:${C.ma25}">━</span> 25日 ${n(m25[i])}　<span style="color:${C.ma75}">━</span> 75日 ${n(m75[i])}<br>RSI ${n(rsi[i], 1)}`;
    tip.hidden = false;
    const tx = e.clientX + 16 + 230 > innerWidth ? e.clientX - 246 : e.clientX + 16;
    tip.style.left = tx + "px"; tip.style.top = (e.clientY + 12) + "px";
  };
  cv.onmouseleave = () => { tip.hidden = true; bw = paint(null); };
  window.onresize = () => { if (cv.isConnected) bw = paint(null); };
}

function drawRsi(cv, rsi, from, all, right, hover) {
  if (!cv) return;
  const [g, W] = setupCanvas(cv, 80), pw = W - right, N = all - from, bw = pw / N, y = v => 4 + (100 - v) / 100 * 72;
  g.fillStyle = "#f6f7f9"; g.fillRect(0, y(70), pw, y(30) - y(70));
  g.strokeStyle = C.grid; g.fillStyle = C.axis;
  [30, 70].forEach(v => { g.beginPath(); g.moveTo(0, y(v) + .5); g.lineTo(pw, y(v) + .5); g.stroke(); g.fillText(v, pw + 6, y(v) + 4); });
  g.strokeStyle = "#6a4ce2"; g.lineWidth = 1.6; g.beginPath(); let st = false;
  for (let i = from; i < all; i++) { if (rsi[i] == null) continue; const x = (i - from) * bw + bw / 2; st ? g.lineTo(x, y(rsi[i])) : g.moveTo(x, y(rsi[i])); st = true; }
  g.stroke();
  if (hover != null) { const x = (hover - from) * bw + bw / 2; g.strokeStyle = "#888"; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 80); g.stroke(); g.setLineDash([]); }
}

// ---------- 検索 ----------
const sInput = $("#search"), sList = $("#searchList");
sInput.oninput = () => {
  const q = sInput.value.trim().toLowerCase();
  if (!q) { sList.hidden = true; return; }
  const hits = D.rows.filter(r => r.c.toLowerCase().startsWith(q) || r.n.toLowerCase().includes(q)).slice(0, 30);
  sList.innerHTML = hits.map(r => `<div data-c="${r.c}"><span class="code">${r.c}</span>　${esc(r.n)}　${mk(r.mk)}　<span class="${cls(r.chg)}">${pct(r.chg)}</span></div>`).join("") || '<div style="color:#999">見つかりません</div>';
  sList.hidden = false;
};
sList.onclick = e => { const d = e.target.closest("[data-c]"); if (d) { sList.hidden = true; sInput.value = ""; openStock(d.dataset.c); } };
document.addEventListener("click", e => { if (!e.target.closest(".top")) sList.hidden = true; });

// ---------- 切り替え ----------
function route() {
  const tab = (location.hash.slice(1).split("/")[0]) || "all";
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  $("#market").hidden = !["all", "watch"].includes(tab);
  $("#tip").hidden = true;
  (views[tab] || views.all)($("#view"));
  window.scrollTo(0, 0);
}
document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => {
  if (b.dataset.tab === "detail" && current) location.hash = "#detail/" + current.c; else location.hash = "#" + b.dataset.tab;
});
window.onhashchange = route;
$("#updated").textContent = "更新 " + (D.updated || "—");
$("#watchCount").textContent = watch.size;
drawMarket();
route();
