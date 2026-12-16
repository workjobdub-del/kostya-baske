"use strict";

const SERIES_COLORS = ["#5fa8a0", "#f07a2a", "#8ab4c8"];
const FONT = "Oswald, sans-serif";

const state = { game: null, trend: null, news: "2014", newsShown: 5, newsReady: false, section: "", lastY: 0, chartPoints: [] };
let data = null;
let newsData = null;

const TAB_PAGES = [
  { id: "profile", href: "index.html" },
  { id: "mama", href: "mama.html" },
  { id: "career", href: "career.html" },
  { id: "development", href: "development.html" },
  { id: "team", href: "team.html" },
];

const DEV_LOGS_2526 = ["u12", "pm2526"];
const DEV_LOGS_2627 = ["mos2627", "u14circ2627"];
const TAB_SWIPE_MIN_DX = 60;
const TAB_SWIPE_MAX_MS = 800;
const TAB_SWIPE_EDGE_PX = 12;
const TAB_SWIPE_SLOPE = 1.3;
const TAB_SWIPE_ANIM_MS = 200;
const TAB_SWIPE_MOVE_COMMIT_PX = 16;
const TAB_SWIPE_EXPLICIT =
  "#trend-panel, .table-scroll, svg.points, .chart-scroll, .segmented, .news-list, [data-noswipe]";
const TAB_SWIPE_ROOT_TAGS = new Set(["HTML", "BODY", "MAIN"]);

const MONTHS_CHIP = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

const MONTHS = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatAvg(value) {
  return Number(value).toFixed(1).replace(".", ",");
}

function formatPlain(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return esc(value);
  if (Number.isInteger(number)) return String(number);
  return formatAvg(number);
}

function formatCell(value, average) {
  if (average) return esc(formatAvg(value));
  if (typeof value === "number") return formatPlain(value);
  return esc(value);
}

function formatPlusMinus(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const sign = num > 0 ? "+" : "";
  return `${sign}${formatPlain(num)}`;
}

const PLUS_MINUS_HINT =
  "+/− — на сколько очков команда выиграла или проиграла, пока Костя был на площадке";

function plusMinusClass(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return "is-even";
  return num > 0 ? "is-pos" : "is-neg";
}

function formatPlusMinusCell(value) {
  if (value == null) return "—";
  const cls = plusMinusClass(value);
  return `<span class="plus-minus ${cls}">${formatPlusMinus(value)}</span>`;
}

function formatPlusMinusPlaque(value) {
  if (value == null) return `<b>${esc("—")}</b>`;
  const cls = plusMinusClass(value);
  return `<b class="plus-minus ${cls}">${esc(formatPlusMinus(value))}</b>`;
}

function normOppName(text) {
  return String(text || "").toLowerCase().replace(/ё/g, "е").trim();
}

function sameKpiMatch(a, b) {
  if (!a || !b) return false;
  if (a.gameId && b.gameId) return a.gameId === b.gameId;
  return a.date === b.date && normOppName(a.opponent) === normOppName(b.opponent);
}

function isMvpMatch(row) {
  const mvp = data.kpi && data.kpi.mvp;
  if (!mvp || !row) return false;
  return sameKpiMatch(mvp, row);
}

function mvpBadgeHtml() {
  return '<span class="match-mvp">🏅 MVP матча</span>';
}

function safeUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch (error) {
    return "";
  }
  return "";
}

function streamUrlForFixture(item) {
  if (!item) return "";
  const direct = item.streamUrl && safeUrl(item.streamUrl);
  if (direct) return direct;
  const gameId = item.gameId;
  if (gameId == null || !data.manualStreams) return "";
  const manual = data.manualStreams[String(gameId)] ?? data.manualStreams[gameId];
  return manual && safeUrl(manual) ? safeUrl(manual) : "";
}

function gameStreamLinkHtml(item) {
  const href = streamUrlForFixture(item);
  if (!href) return "";
  return `<p class="card-link"><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">📺 Трансляция</a></p>`;
}

function heading(id) {
  const item = data.nav.find((entry) => entry.id === id);
  return item ? item.label : id;
}

function term(label, shown) {
  const text = String(shown || label);
  const hit = (data.glossary || []).find((item) => item.term === String(label));
  if (!hit) return esc(text);
  return `<abbr class="term" tabindex="0" role="button" aria-expanded="false" data-term="${esc(hit.text)}">${esc(text)}</abbr>`;
}

function objectTable(columns, rows, extraClass) {
  const head = columns
    .map((column) => {
      const extra = column.key === "scored" || column.key === "conceded" ? " col-extra" : "";
      return `<th class="${extra}" scope="col">${term(column.label)}</th>`;
    })
    .join("");
  const body = rows
    .map((row, index) => {
      const cells = columns
        .map((column) => {
          const extra = column.key === "scored" || column.key === "conceded" ? " col-extra" : "";
          let value;
          if (column.key === "score") value = scoreHtml(row[column.key]);
          else if (column.key === "plusMinus" || column.key === "plusMinusPerGame") value = formatPlusMinusCell(row[column.key]);
          else if (column.key === "kpi" || column.key === "kpiPerGame") value = row[column.key] == null ? "—" : formatPlain(row[column.key]);
          else if (column.key === "opponent") value = oppButton(row[column.key], tableTour(extraClass));
          else if (column.key === "team" && extraClass && extraClass.includes("standings")) value = standingName(row, tableTour(extraClass));
          else value = formatCell(row[column.key], column.average);
          const mvp =
            column.key === "opponent" && isMvpMatch(row) ? ` ${mvpBadgeHtml()}` : "";
          return `<td class="${extra}">${value}${mvp}</td>`;
        })
        .join("");
      const effRow = gameEfficiencyStrip(row)
        ? `<tr class="review-fold"><td colspan="${columns.length}">${gameEfficiencyStrip(row)}</td></tr>`
        : "";
      const fold = row.aiReview
        ? `<tr class="review-fold"><td colspan="${columns.length}"><button type="button" data-fold="review-${index}">Читать разбор</button><p class="game-review" hidden>${esc(row.aiReview)}</p></td></tr>`
        : "";
      return `<tr class="${row.highlight ? "highlight" : ""}">${cells}</tr>${effRow}${fold}`;
    })
    .join("");
  const cls = extraClass ? ` ${extraClass}` : "";
  const hint = extraClass && extraClass.includes("standings") ? `<p class="scroll-hint only-phone">Листайте таблицу вбок.</p>` : "";
  return `${hint}<div class="table-scroll${cls}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function tableTour(extraClass) {
  const text = String(extraClass || "");
  if (text.includes("standings-u14")) return "МЛБЛ U14";
  if (text.includes("standings-mos")) return "Первенство Москвы";
  return "";
}

function standingName(row, tour) {
  const raw = String(row.team || "");
  const match = raw.match(/^(\d+)\.\s+(.+)$/);
  const name = match ? match[2] : raw;
  const prefix = match ? `${esc(match[1])}. ` : "";
  if (row.highlight || isRostokTeamLabel(name)) return `${prefix}${rostokTeamNameHtml(name)}`;
  return `${prefix}${oppButton(name, tour)}`;
}

function arrayTable(columns, rows) {
  const head = columns
    .map((column) => `<th scope="col">${term(column, column === "Старт" ? "В стартовой пятёрке" : column)}</th>`)
    .join("");
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`)
    .join("");
  return `<div class="table-scroll only-desk"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function phoneStat(label, value) {
  const raw = String(value ?? "");
  if (String(label).startsWith("Подб") && raw.includes("(")) {
    const match = raw.match(/(\d+)\s*\((\d+)\)/);
    if (match) return `${match[1]}, из них ${match[2]} в нападении`;
  }
  const shot = raw.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (shot) return `${shot[1]} из ${shot[2]}`;
  return raw;
}

const SCORE_RANK_LABELS = {
  Очки: "points",
  "Подб (нап)": "rebounds",
  Пер: "assists",
  Потери: "turnovers",
};

function statRankHtml(ranks, key) {
  const text = ranks && key && ranks[key];
  return text ? `<small class="stat-rank">${esc(text)}</small>` : "";
}

function scoreCards(columns, rows, logRow) {
  const row = rows[0] || [];
  const ranks = (logRow && logRow.teamRanks) || null;
  const groups = [
    ["Атака", ["Очки", "2-очк.", "Штраф"]],
    ["Борьба", ["Подб (нап)", "Перехв"]],
    ["Мяч", ["Пер", "Потери"]],
    ["Прочее", ["Старт", "Мин", "Фолы"]],
  ];
  const byLabel = new Map(columns.map((label, index) => [label, row[index]]));
  const blocks = groups
    .map(([title, labels]) => {
      const cards = labels
        .filter((label) => byLabel.has(label))
        .map((label) => {
          const shown = label === "Старт" ? "В стартовой пятёрке" : label;
          const valueText = phoneStat(label, byLabel.get(label));
          const wide = valueText.length > 16 || shown.length > 16 ? " is-wide" : "";
          const rank = statRankHtml(ranks, SCORE_RANK_LABELS[label]);
          return `<div class="stat-card${wide}"><b>${esc(valueText)}</b>${rank}<span>${term(label, shown)}</span></div>`;
        })
        .join("");
      return cards ? `<section class="score-group"><h3>${esc(title)}</h3><div class="stat-cards">${cards}</div></section>` : "";
    })
    .join("");
  return `<div class="only-phone">${blocks}</div>`;
}

function glossaryText(termName) {
  const hit = (data.glossary || []).find((item) => item.term === termName);
  return hit ? hit.text : "";
}

function termHintLabel(label, hintText) {
  if (!hintText) return term(label, label);
  return `<span class="stat-hint-label">${term(label, label)} <abbr class="term kpi-hint" tabindex="0" role="button" aria-expanded="false" data-term="${esc(hintText)}">?</abbr></span>`;
}

function formatPctCell(value) {
  if (value == null || value === "") return "—";
  return `${String(formatPlain(value)).replace(".", ",")}%`;
}

function formatAstToDisplay(value, assists, turnovers) {
  if (value != null && value !== "") return String(formatPlain(value)).replace(".", ",");
  if (Number(turnovers) === 0 && Number(assists) > 0) return "нет потерь";
  return "—";
}

function formatAstToPlaque(value, assists, turnovers) {
  const ast = Number(assists);
  const to = Number(turnovers);
  if (to === 0 && ast > 0) return "∞";
  if (value != null && value !== "") return String(formatPlain(value)).replace(".", ",");
  return "—";
}

function logRowByGameId(gameId) {
  if (gameId == null) return null;
  for (const tournament of (data.gameLogs && data.gameLogs.tournaments) || []) {
    const row = (tournament.rows || []).find((entry) => entry.gameId === gameId);
    if (row) return row;
  }
  return null;
}

function efficiencySource(item) {
  if (!item) return null;
  if (item.kpi != null || item.plusMinus != null || item.tsPct != null || item.efgPct != null) return item;
  if (item.gameId != null) return logRowByGameId(item.gameId);
  return null;
}

function activeSeasonKpiAvg() {
  const metrics = (data.kpi && data.kpi.metrics) || [];
  const hit = metrics.find((metric) => metric.id === "kpiGame");
  return hit && hit.value != null ? Number(hit.value) : null;
}

function efficiencyCards(block, row) {
  const src = block && (block.kpi != null || block.plusMinus != null) ? { ...efficiencySource(row), ...block } : efficiencySource(row);
  if (!src || (src.kpi == null && src.plusMinus == null && src.tsPct == null && src.efgPct == null)) return "";
  const ranks = { ...(row && row.teamRanks), ...(block && block.teamRanks) };
  const seasonKpi = activeSeasonKpiAvg();
  let kpiHint =
    src.kpiSource === "formula"
      ? "Очки + подборы + передачи + перехваты + блоки + фолы на тебе − промахи с игры − промахи штрафных − потери − твои фолы (формула ФИБА)."
      : glossaryText("КПИ") || "Комплексная польза за матч.";
  if (seasonKpi != null && Number.isFinite(seasonKpi)) {
    kpiHint += ` Среднее за сезон ≈ ${String(formatPlain(seasonKpi)).replace(".", ",")}.`;
  }
  const pmHint = "Насколько команда выиграла или проиграла, пока ты был на площадке. Плюс — хорошо.";
  const efgHint =
    glossaryText("eFG%") ||
    "Точность бросков с игры с учётом того, что трёхочковый стоит больше.";
  const astHint =
    glossaryText("A/TO") || "Сколько передач приходится на одну потерю. Больше — спокойнее с мячом. Нет потерь при передачах — ∞.";
  const kpi10Hint = "КПИ на каждые 10 минут на площадке — удобно сравнивать, когда играл по-разному.";
  const assists = src.assists != null ? src.assists : row?.assists;
  const turnovers = src.turnovers != null ? src.turnovers : row?.turnovers;
  const items = [
    { label: "+/−", valueHtml: formatPlusMinusPlaque(src.plusMinus), hint: pmHint, rankKey: "plusMinus" },
    {
      label: "КПИ",
      value: src.kpi != null ? formatPlain(src.kpi) : "—",
      hint: kpiHint,
      rankKey: "kpi",
    },
    { label: "TS%", value: formatPctCell(src.tsPct), hint: glossaryText("TS%"), rankKey: "tsPct" },
    { label: "eFG%", value: formatPctCell(src.efgPct), hint: efgHint, rankKey: "efgPct" },
    {
      label: "A/TO",
      value: formatAstToPlaque(src.astTo, assists, turnovers),
      hint: astHint,
      rankKey: "astTo",
    },
    {
      label: "КПИ/10 мин",
      value: src.kpiPer10 != null ? formatPlain(src.kpiPer10) : "—",
      hint: kpi10Hint,
      rankKey: "kpiPer10",
    },
  ];
  const cards = items
    .map((item) => {
      const body = item.valueHtml || `<b>${esc(String(item.value))}</b>`;
      const rank = statRankHtml(ranks, item.rankKey);
      return `<div class="stat-card">${body}${rank}<span>${termHintLabel(item.label, item.hint)}</span></div>`;
    })
    .join("");
  return `<section class="score-group efficiency-group"><h3>Эффективность</h3><div class="stat-cards">${cards}</div></section>`;
}

function gameEfficiencyStrip(item) {
  const src = efficiencySource(item);
  if (!src || (src.kpi == null && src.plusMinus == null)) return "";
  const bits = [];
  if (src.plusMinus != null) bits.push(`${formatPlusMinusCell(src.plusMinus)} ${term("+/−")}`);
  if (src.kpi != null) bits.push(`${term("КПИ")} ${formatPlain(src.kpi)}`);
  if (src.tsPct != null) bits.push(`${term("TS%")} ${formatPctCell(src.tsPct)}`);
  return `<p class="game-eff">${bits.join(" · ")}</p>`;
}

function gameCards(tournament) {
  const pointsCol = tournament.columns.find((column) => column.key === "points");
  const cards = tournament.rows
    .map((row) => {
      const title = tournament.columns
        .slice(0, 2)
        .map((column) => {
          if (row[column.key] == null || row[column.key] === "") return "";
          if (column.key === "opponent") return oppButton(row[column.key], tourLabel(tournament));
          return esc(row[column.key]);
        })
        .filter(Boolean)
        .join(" · ");
      const points = pointsCol ? formatCell(row.points, false) : "";
      const rest = tournament.columns
        .map((column) => {
          const plain = column.key === "score" ? String(row[column.key] ?? "") : phoneStat(column.label, row[column.key] ?? "");
          const value = column.key === "score" ? scoreHtml(row[column.key]) : column.key === "opponent" ? oppButton(row[column.key], tourLabel(tournament)) : esc(plain);
          const wide = plain.length > 18 ? " is-wide" : "";
          return `<div class="${wide.trim()}"><dt>${term(column.label)}</dt><dd>${value}</dd></div>`;
        })
        .join("");
      const review = row.aiReview ? `<p class="game-review">${esc(row.aiReview)}</p>` : "";
      const limited = row.minutes == null && row.fg2 == null ? `<p class="caption">Других цифр в протоколе этой лиги нет.</p>` : "";
      const mvp = isMvpMatch(row) ? ` ${mvpBadgeHtml()}` : "";
      return `<details class="game-card"><summary><span>${title}${mvp}</span><b>${points}</b></summary><dl>${rest}</dl>${gameEfficiencyStrip(row)}${ratioLine(row)}${shareLine(row)}${signalRow(row, tournament)}${limited}${review}</details>`;
    })
    .join("");
  return `<div class="game-cards only-phone">${cards}</div>`;
}

function paragraphs(list) {
  if (!list || !list.length) return "";
  return `<div class="prose">${list.map((text) => `<p>${esc(text)}</p>`).join("")}</div>`;
}

function factValue(item) {
  if (!/\d+\s*:\s*\d+/.test(String(item.value || ""))) return esc(item.value);
  return matchResultBlock(item.value);
}

function facts(items, tour) {
  const cards = items
    .map((item) => {
      const wide = String(item.value).length > 24 ? " is-wide" : "";
      const value = item.label === "Матч" ? linkOppInText(item.value, tour) : factValue(item);
      return `<div class="fact${wide}"><dt>${esc(item.label)}</dt><dd>${value}</dd></div>`;
    })
    .join("");
  return `<dl class="facts">${cards}</dl>`;
}

function linkOppInText(text, tour) {
  const source = String(text || "");
  const names = ((data.opponents && data.opponents.teams) || [])
    .map((team) => team.name)
    .filter((name) => name && name.length >= 3)
    .sort((a, b) => b.length - a.length);
  let rest = source;
  let html = "";
  while (rest) {
    let at = -1;
    let found = "";
    names.forEach((name) => {
      const idx = rest.toLowerCase().indexOf(name.toLowerCase());
      if (idx >= 0 && (at < 0 || idx < at)) {
        at = idx;
        found = name;
      }
    });
    if (at < 0) {
      html += esc(rest);
      break;
    }
    html += esc(rest.slice(0, at)) + oppButton(rest.slice(at, at + found.length), tour);
    rest = rest.slice(at + found.length);
  }
  return html;
}

function axisMax(value) {
  if (!Number.isFinite(value) || value <= 1) return 1;
  if (value <= 5) return Math.ceil(value);
  if (value <= 10) return Math.ceil(value);
  return Math.ceil(value / 2) * 2;
}

function tickStep(top) {
  if (top <= 6) return 1;
  if (top <= 12) return 2;
  return Math.ceil(top / 5);
}

function formatTick(value) {
  if (Number.isInteger(value)) return String(value);
  return formatAvg(value);
}

function chartFrame(className, width, height, body, label) {
  return `<div class="chart-scroll"><svg class="${className}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">${body}</svg></div>`;
}

function boxWidth(el, max) {
  if (!el || el.clientWidth < 40) return Math.min(max, 320);
  const style = getComputedStyle(el);
  const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  return Math.max(240, Math.min(max, Math.floor(el.clientWidth - pad)));
}

function pointsChart(tournament) {
  const chart = tournament.chart;
  if (!chart) return "";
  const points = tournament.rows.map((row) => {
    const rawLabel = String(row[chart.labelKey] ?? "");
    const prefix = chart.labelPrefix;
    const label = prefix ? rawLabel.slice(0, prefix) : rawLabel;
    const value = Number(row[chart.valueKey]);
    const score = String(row.score || "");
    return {
      label,
      date: rawLabel,
      opponent: String(row.opponent || ""),
      score,
      loss: score.includes("поражение"),
      value: Number.isFinite(value) ? value : 0,
      display: formatPlain(row[chart.valueKey]),
      review: row.aiReview || "",
    };
  });
  const fire = fireStreak(points);
  const mean = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  const host = document.getElementById("game-panel");
  const width = boxWidth(host, 1040);
  const height = fire ? 256 : 240;
  const pad = { top: fire ? 42 : 26, right: 8, bottom: 32, left: 28 };
  const plotH = height - pad.top - pad.bottom;
  const plotW = width - pad.left - pad.right;
  const top = axisMax(Math.max(...points.map((point) => point.value), 0));
  const step = tickStep(top);
  const slot = plotW / points.length;
  const barW = Math.max(6, Math.min(28, slot - 10));
  let shapes = `<defs><linearGradient id="fire-fill" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5a1f"></stop><stop offset="0.55" stop-color="#ffb21f"></stop><stop offset="1" stop-color="#fff1b8"></stop></linearGradient></defs>`;

  for (let tick = 0; tick <= top + 0.001; tick += step) {
    const y = pad.top + plotH - (tick / top) * plotH;
    const grid = tick === 0 ? "#c5c4bd" : "#e0dfda";
    shapes += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="${grid}"></line>`;
    shapes += `<text x="${pad.left - 6}" y="${y + 4}" text-anchor="end" fill="#7a7a74" font-size="12" font-family="${FONT}">${formatTick(tick)}</text>`;
  }

  if (fire) {
    const left = pad.left + fire.start * slot + (slot - barW) / 2;
    const right = pad.left + fire.end * slot + (slot + barW) / 2;
    shapes += `<path class="fire-bracket" d="M${left} 30 V24 H${right} V30" fill="none" stroke="#ff7a2a" stroke-width="2"></path>`;
    shapes += `<text class="fire-label" x="${(left + right) / 2}" y="18" text-anchor="middle" fill="#ffb21f" font-size="13" font-weight="700" font-family="${FONT}" letter-spacing="1.5">В ОГНЕ</text>`;
  }

  const showEvery = slot < 36 ? 2 : 1;
  points.forEach((point, index) => {
    const barH = top === 0 ? 0 : (point.value / top) * plotH;
    const x = pad.left + index * slot + (slot - barW) / 2;
    const y = pad.top + plotH - barH;
    const hot = fire && index >= fire.start && index <= fire.end;
    const kind = hot ? "fire" : point.loss ? "loss" : "win";
    const color = hot ? "url(#fire-fill)" : point.loss ? "#9aa3ad" : "#5fa8a0";
    if (barH > 0) {
      const radius = Math.min(4, barW / 2, barH);
      shapes += `<path class="bar is-${kind}" style="--d:${index * 45}ms" d="M${x} ${y + barH} V${y + radius} Q${x} ${y} ${x + radius} ${y} H${x + barW - radius} Q${x + barW} ${y} ${x + barW} ${y + radius} V${y + barH} Z" fill="${color}"></path>`;
    }
    shapes += `<text class="bar-value" style="--d:${index * 45 + 260}ms" x="${x + barW / 2}" y="${Math.max(pad.top - 4, y - 5)}" text-anchor="middle" fill="#141414" font-size="13" font-weight="700" font-family="${FONT}">${esc(point.display)}</text>`;
    if (index % showEvery === 0) {
      shapes += `<text x="${x + barW / 2}" y="${height - 10}" text-anchor="middle" fill="#7a7a74" font-size="12" font-family="${FONT}">${esc(point.label)}</text>`;
    }
    shapes += `<rect class="bar-hit" data-bar="${index}" x="${pad.left + index * slot}" y="${pad.top}" width="${slot}" height="${plotH}" fill="transparent"></rect>`;
  });

  if (top > 0) {
    const meanY = pad.top + plotH - (mean / top) * plotH;
    shapes += `<line class="mean-line" x1="${pad.left}" y1="${meanY}" x2="${width - pad.right}" y2="${meanY}" stroke="#f07a2a" stroke-width="1.5" stroke-dasharray="5 4"></line>`;
    shapes += `<text x="${width - pad.right}" y="${meanY - 5}" text-anchor="end" fill="#7a7a74" font-size="12" font-family="${FONT}">среднее ${formatAvg(mean)}</text>`;
  }

  state.chartPoints = points;
  const summary = points.map((point) => `${point.label}: ${point.display}`).join(", ");
  const legend = `<ul class="legend chart-key"><li><span class="swatch" style="background:#5fa8a0"></span>Победа</li><li><span class="swatch" style="background:#9aa3ad"></span>Поражение</li><li><span class="swatch swatch-mean"></span>Пунктир — среднее за турнир</li>${
    fire ? `<li><span class="swatch swatch-fire"></span>${term("В ОГНЕ")}</li>` : ""
  }</ul>`;
  const readout = `<p class="chart-readout" id="chart-readout" aria-live="polite">Нажмите на столбец — покажу соперника и счёт.</p>`;
  return `${legend}${chartFrame("points", width, height, shapes, `Очки по играм. ${summary}`)}${readout}`;
}

function fireStreak(points) {
  if (points.length < 3) return null;
  const mean = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  if (mean <= 0) return null;
  let best = null;
  let start = -1;
  points.forEach((point, index) => {
    if (point.value >= mean * 2) {
      if (start < 0) start = index;
      const length = index - start + 1;
      if (length >= 3 && (!best || length > best.end - best.start + 1)) best = { start, end: index };
    } else {
      start = -1;
    }
  });
  return best;
}

function showBar(index) {
  const point = state.chartPoints && state.chartPoints[index];
  const out = document.getElementById("chart-readout");
  if (!point || !out) return;
  const cut = point.review ? (point.review.length > 140 ? `${point.review.slice(0, 140).trim()}…` : point.review) : "";
  out.textContent = `${point.date} · ${point.opponent} · ${point.score} · ${ruCount(point.display, "очко", "очка", "очков")}${cut ? `. ${cut}` : ""}`;
  document.querySelectorAll("svg.points .bar-hit").forEach((rect) => {
    rect.classList.toggle("is-picked", rect.getAttribute("data-bar") === String(index));
  });
}

function groupedChart(view) {
  const host = document.getElementById("trend-panel") || document.getElementById("trend");
  const width = boxWidth(host, 560);
  const height = 260;
  const pad = { top: 24, right: 8, bottom: 36, left: 32 };
  const valueSize = 13;
  const labelSize = width < 420 ? 12 : 14;
  const plotH = height - pad.top - pad.bottom;
  const plotW = width - pad.left - pad.right;
  const categories = view.categories;
  const series = view.series;
  const flat = series.flatMap((item) => item.values.map((v) => Number(v)));
  const minValue = view.signed ? Math.min(...flat, 0) : 0;
  const maxValue = Math.max(...flat, 0);
  const span = maxValue - minValue || 1;
  const top = view.signed ? span : axisMax(maxValue);
  const step = tickStep(top);
  const groupW = plotW / categories.length;
  const barW = Math.min(28, (groupW - 24) / series.length);
  let shapes = "";

  const zeroY = view.signed ? pad.top + plotH - ((0 - minValue) / span) * plotH : pad.top + plotH;
  for (let tick = minValue; tick <= maxValue + 0.001; tick += step) {
    const y = view.signed
      ? pad.top + plotH - ((tick - minValue) / span) * plotH
      : pad.top + plotH - (tick / top) * plotH;
    const grid = Math.abs(tick) < 0.001 ? "#c5c4bd" : "#e0dfda";
    shapes += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="${grid}"></line>`;
    shapes += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#7a7a74" font-size="12" font-family="${FONT}">${formatTick(tick)}</text>`;
  }

  categories.forEach((category, categoryIndex) => {
    const groupX = pad.left + categoryIndex * groupW;
    const barsWidth = series.length * barW + (series.length - 1) * 8;
    const start = groupX + (groupW - barsWidth) / 2;
    series.forEach((item, seriesIndex) => {
      const value = Number(item.values[categoryIndex]);
      const safe = Number.isFinite(value) ? value : 0;
      let barH;
      let y;
      if (view.signed) {
        barH = (Math.abs(safe) / span) * plotH;
        y = safe >= 0 ? zeroY - barH : zeroY;
      } else {
        barH = top === 0 ? 0 : (safe / top) * plotH;
        y = pad.top + plotH - barH;
      }
      const x = start + seriesIndex * (barW + 8);
      const color = SERIES_COLORS[seriesIndex % SERIES_COLORS.length];
      if (barH > 0) {
        const radius = Math.min(5, barW / 2, barH);
        const delay = (categoryIndex * series.length + seriesIndex) * 60;
        shapes += `<path class="bar" style="--d:${delay}ms" d="M${x} ${y + barH} V${y + radius} Q${x} ${y} ${x + radius} ${y} H${x + barW - radius} Q${x + barW} ${y} ${x + barW} ${y + radius} V${y + barH} Z" fill="${color}"></path>`;
      }
      const textDelay = (categoryIndex * series.length + seriesIndex) * 60 + 260;
      shapes += `<text class="bar-value" style="--d:${textDelay}ms" x="${x + barW / 2}" y="${Math.max(12, y - 6)}" text-anchor="middle" fill="#141414" font-size="${valueSize}" font-weight="700" font-family="${FONT}">${formatAvg(safe)}</text>`;
    });
    shapes += `<text x="${groupX + groupW / 2}" y="${height - 14}" text-anchor="middle" fill="#7a7a74" font-size="${labelSize}" font-family="${FONT}">${esc(category)}</text>`;
  });

  const summary = series
    .map((item) => `${item.name}: ${item.values.map((value) => formatAvg(value)).join(", ")}`)
    .join(". ");
  const legend = `<ul class="legend">${series
    .map(
      (item, index) =>
        `<li><span class="swatch" style="background:${SERIES_COLORS[index % SERIES_COLORS.length]}"></span>${esc(item.name)}</li>`
    )
    .join("")}</ul>`;
  const heads = series.map((item) => `<th>${esc(item.name)}</th>`).join("");
  const body = categories
    .map((category, index) => {
      const cells = series.map((item) => `<td>${formatAvg(item.values[index])}</td>`).join("");
      return `<tr><th scope="row">${esc(category)}</th>${cells}</tr>`;
    })
    .join("");
  const hidden = `<div class="sr-only"><table><caption>${esc(view.label)}</caption><thead><tr><th>Показатель</th>${heads}</tr></thead><tbody>${body}</tbody></table></div>`;
  return `${legend}${chartFrame("groups", width, height, shapes, `${view.label}. ${categories.join(", ")}. ${summary}`)}${hidden}`;
}

function segmented(options, current, attr, label) {
  const buttons = options
    .map(
      (option) =>
        `<button type="button" aria-pressed="${option.id === current}" data-${attr}="${esc(option.id)}">${esc(option.label)}</button>`
    )
    .join("");
  return `<div class="segmented" role="group" aria-label="${esc(label)}" data-noswipe>${buttons}</div>`;
}

function profileValue(label) {
  const item = data.profile.items.find((entry) => entry.label === label);
  return item ? item.value : "";
}

function ruCount(value, one, few, many) {
  const raw = typeof value === "string" ? Number(String(value).replace(",", ".")) : Number(value);
  const n = Math.abs(raw);
  let word = many;
  if (Number.isFinite(n) && !Number.isInteger(n)) word = few;
  else if (Number.isFinite(n)) {
    const n10 = n % 10;
    const n100 = n % 100;
    word = n10 === 1 && n100 !== 11 ? one : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? few : many;
  }
  const shown = typeof value === "number" && Number.isFinite(value) && !Number.isInteger(value) ? formatAvg(value) : value;
  return `${shown} ${word}`;
}

function fullDate(short) {
  const match = String(short).match(/^(\d{2})\.(\d{2})\.(\d{2})$/);
  return match ? `${match[1]}.${match[2]}.20${match[3]}` : String(short);
}

function formatNewsDate(iso) {
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return String(iso);
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : String(iso);
}

function findLogRow(date) {
  for (const tournament of data.gameLogs.tournaments) {
    const row = tournament.rows.find((item) => item.date === date || item.key === date);
    if (row) return row;
  }
  return null;
}

function scoreNumsFromText(text) {
  const t = String(text || "");
  let m = t.match(/счёт\s*(\d+)\s*:\s*(\d+)/i);
  if (m) return m;
  m = t.match(/(\d+)\s*:\s*(\d+)\s*,\s*(?:победа|поражение)/i);
  if (m) return m;
  const all = [...t.matchAll(/(\d+)\s*:\s*(\d+)/gi)];
  for (const hit of all) {
    const left = Number(hit[1]);
    const right = Number(hit[2]);
    if (left > 23 || right > 23) return hit;
    if (left <= 23 && right < 60) continue;
  }
  return null;
}

function scoreParts(score) {
  const text = String(score || "");
  const nums = scoreNumsFromText(text);
  let kind = "";
  if (text.includes("победа")) kind = "win";
  else if (text.includes("поражение")) kind = "loss";
  else if (nums) {
    const left = Number(nums[1]);
    const right = Number(nums[2]);
    kind = left > right ? "win" : left < right ? "loss" : left === right ? "draw" : "";
  }
  const clean = nums ? `${nums[1]}:${nums[2]}` : text.replace(/,\s*победа|,\s*поражение/gi, "").trim();
  const word = kind === "win" ? "Победа" : kind === "loss" ? "Поражение" : kind === "draw" ? "Ничья" : "Счёт";
  return { kind, clean, word, team: nums ? Number(nums[1]) : null };
}

function matchResultParts(score, weWon) {
  const parts = scoreParts(score);
  if (typeof weWon === "boolean") {
    parts.kind = weWon ? "win" : "loss";
    parts.word = weWon ? "Победа" : "Поражение";
  }
  return parts;
}

function matchResultBlock(score, weWon) {
  const parts = matchResultParts(score, weWon);
  if (!parts.clean || !/^\d+:\d+$/.test(parts.clean)) return "";
  const fromText = scoreNumsFromText(score);
  if (!fromText && typeof weWon !== "boolean") return "";
  if (!parts.kind && typeof weWon !== "boolean") return "";
  const kind = parts.kind || "draw";
  const pillKind = kind === "draw" ? "draw" : kind;
  return `<span class="match-result" role="status">
    <span class="match-result-pill is-${pillKind}">${esc(parts.word)}</span>
    <span class="match-result-score">${esc(parts.clean)}</span>
  </span>`;
}

function resultBadge(kind, word) {
  if (kind !== "win" && kind !== "loss" && kind !== "draw") return "";
  const pillKind = kind === "draw" ? "draw" : kind;
  return `<span class="match-result-pill is-${pillKind}">${esc(word)}</span>`;
}

function scoreHtml(score) {
  return matchResultBlock(score);
}

function shareLine(row) {
  const parts = scoreParts(row.score);
  const points = Number(row.points);
  if (!Number.isFinite(points) || parts.team == null || parts.team <= 0) return "";
  const pct = Math.round((points / parts.team) * 100);
  return `<p class="share">${esc(String(points))} из ${parts.team} очков команды (${pct}%)</p>`;
}

function ratioLine(row) {
  if (row.assists == null || row.turnovers == null) return "";
  const ok = Number(row.assists) >= Number(row.turnovers);
  return `<p class="ratio ${ok ? "is-good" : "is-bad"}">Передачи/потери: ${esc(String(row.assists))} : ${esc(String(row.turnovers))}${ok ? " ✓" : ""}</p>`;
}

function seasonFor(tournament) {
  const seasons = data.tournamentStats.seasons;
  if (!tournament) return seasons.find((season) => season.highlight) || null;
  if (tournament.id === "u12") {
    return (
      seasons.find((season) => String(season.name).includes("МЛБЛ")) ||
      seasons.find((season) => String(season.name).includes("U12")) ||
      null
    );
  }
  if (tournament.id === "pm2526") {
    return seasons.find((season) => season.id === "pm2526" || String(season.name).includes("Первенство Москвы")) || null;
  }
  if (tournament.id === "fb") return seasons.find((season) => season.name.includes("Быстрый")) || null;
  if (tournament.id === "mu") return seasons.find((season) => season.name.includes("Движение")) || null;
  if (tournament.id === "mos2627") return seasons.find((season) => season.id === "mos2627") || null;
  if (tournament.id === "u14circ2627") return seasons.find((season) => season.id === "mos2627") || null;
  return null;
}

function signalRow(row, tournament) {
  const season = seasonFor(tournament);
  if (!season) return "";
  const bits = [
    ["Очки", "Очки", row.points, season.points, false],
    ["Подб", "Подборы", row.rebounds, season.rebounds, false],
    ["Пер", "Передачи", row.assists, season.assists, false],
    ["Перехв", "Перехваты", row.steals, season.steals, false],
    ["Потери", "Потери", row.turnovers, season.turnovers, true],
    ["Фолы", "Фолы", row.fouls, season.fouls, true],
  ];
  const marks = bits
    .filter((item) => item[2] != null && item[3] != null)
    .map(([label, shown, value, avg, invert]) => {
      const current = Number(value);
      const base = Number(avg);
      if (!Number.isFinite(current) || !Number.isFinite(base) || base === 0) return "";
      const ratio = current / base;
      let state = "even";
      if (ratio >= 1.2) state = "up";
      else if (ratio <= 0.8) state = "down";
      const good = invert ? state === "down" : state === "up";
      const bad = invert ? state === "up" : state === "down";
      const mark = state === "up" ? "▲" : state === "down" ? "▼" : "≈";
      const cls = good ? "is-good" : bad ? "is-bad" : "is-even";
      return `<span class="signal ${cls}"><b>${mark}</b> ${term(label, shown)} ${esc(formatPlain(current))}</span>`;
    })
    .filter(Boolean);
  return marks.length ? `<p class="signals">${marks.join("")}</p>` : "";
}

function mamaFacts(row) {
  const parts = scoreParts(row.score);
  const bits = [];
  if (row.points != null) bits.push(ruCount(row.points, "очко", "очка", "очков"));
  const shots = String(row.fg2 || "").match(/(\d+)\s*\/\s*(\d+)/);
  if (shots && row.fg2 != null) {
    bits.push(`${shots[1]} из ${shots[2]} двухочковых`);
  }
  if (row.rebounds != null) bits.push(ruCount(row.rebounds, "подбор", "подбора", "подборов"));
  if (row.assists != null) bits.push(ruCount(row.assists, "передача", "передачи", "передач"));
  if (row.steals != null) bits.push(ruCount(row.steals, "перехват", "перехвата", "перехватов"));
  if (row.turnovers != null) bits.push(ruCount(row.turnovers, "потеря", "потери", "потерь"));
  const minutes = row.minutes ? ` На площадке ${row.minutes}.` : "";
  const tail = bits.length ? ` ${bits.join(", ")}.` : "";
  return `${parts.word} ${parts.clean}.${minutes}${tail}`;
}

function renderNav() {
  const nav = document.getElementById("nav");
  if (!nav) return;
  nav.hidden = true;
  nav.innerHTML = "";
}

function seasonProtocolGames(season) {
  if (!season) return 0;
  const games = String(season.games || "").match(/(\d+)\s*\((\d+)\)/);
  if (games) return Number(games[1]);
  const n = Number(season.protocolGames);
  return Number.isFinite(n) ? n : 0;
}

function seasonYearPrefixFromName(name) {
  const match = String(name || "").match(/^(\d{4}\/\d{2})/);
  return match ? match[1] : "";
}

function currentSeasonYearPrefix() {
  const active = data.kpi && data.kpi.activeLabel;
  if (active) return String(active);
  const seasons = data.tournamentStats.seasons || [];
  let best = "";
  seasons.forEach((season) => {
    const prefix = seasonYearPrefixFromName(season.name);
    if (!prefix || seasonProtocolGames(season) <= 0) return;
    if (!best || prefix > best) best = prefix;
  });
  if (best) return best;
  const highlighted = seasons.find((season) => season.highlight);
  if (highlighted) return seasonYearPrefixFromName(highlighted.name);
  const last = seasons[seasons.length - 1];
  return last ? seasonYearPrefixFromName(last.name) : "";
}

function seasonsInCurrentYear() {
  const prefix = currentSeasonYearPrefix();
  if (!prefix) return [];
  return (data.tournamentStats.seasons || []).filter((season) => String(season.name || "").startsWith(prefix));
}

function weightedSeasonStat(seasons, key) {
  let weight = 0;
  let sum = 0;
  seasons.forEach((season) => {
    const games = seasonProtocolGames(season);
    if (games <= 0) return;
    const value = Number(season[key]);
    if (!Number.isFinite(value)) return;
    sum += value * games;
    weight += games;
  });
  return weight > 0 ? sum / weight : null;
}

/** Сводка за весь текущий сезон (все турниры с тем же годом в name) для шапки Профиля */
function heroAggregatedSeason() {
  const prefix = currentSeasonYearPrefix();
  const seasons = seasonsInCurrentYear().filter((season) => seasonProtocolGames(season) > 0);
  if (!prefix || !seasons.length) return null;
  const totalGames = seasons.reduce((count, season) => count + seasonProtocolGames(season), 0);
  if (totalGames <= 0) return null;
  return {
    prefix,
    totalGames,
    name: `Сезон ${prefix} · в среднем за игру · ${ruCount(totalGames, "игра", "игры", "игр")}`,
    points: weightedSeasonStat(seasons, "points"),
    rebounds: weightedSeasonStat(seasons, "rebounds"),
    assists: weightedSeasonStat(seasons, "assists"),
    steals: weightedSeasonStat(seasons, "steals"),
  };
}

/** Одна строка tournamentStats — турнир; для шапки не использовать (см. heroAggregatedSeason) */
function currentSeason() {
  const seasons = data.tournamentStats.seasons;
  const live = seasons.find((season) => {
    if (season.id !== "mos2627") return false;
    const games = Number(String(season.games).split(" ")[0]);
    return games > 0;
  });
  return live || seasons.find((season) => season.highlight) || seasons[seasons.length - 1];
}

function parseBody(text) {
  const height = String(text || "").match(/(\d+)\s*см/);
  const weight = String(text || "").match(/(\d+)\s*кг/);
  return {
    height: height ? Number(height[1]) : null,
    weight: weight ? Number(weight[1]) : null,
  };
}

function heightLabel() {
  const parsed = parseBody(profileValue("Рост и вес"));
  if (!parsed.height) return "";
  return parsed.weight ? `${parsed.height} см · ${parsed.weight} кг` : `${parsed.height} см`;
}

function updatedLine(compact) {
  const when = data.updated ? `Обновлено: ${esc(formatNewsDate(data.updated))}` : "Статистика";
  const pageBar = compact ? "" : " sync-bar--page";
  return `<div class="sync-bar${pageBar}">
      <p class="updated">${when}</p>
      <div class="sync-actions">
        <button type="button" class="sync-refresh" data-sync="refresh" aria-label="Обновить">${ICON_REFRESH}<span>Обновить</span></button>
        <button type="button" class="sync-settings" data-sync="settings" aria-label="Настройки">${ICON_GEAR}</button>
      </div>
      <p class="sync-status" data-sync-status role="status"></p>
    </div>`;
}

function heroStats() {
  const season = heroAggregatedSeason();
  if (!season) return updatedLine();
  const cells = [
    ["Очки", season.points],
    ["Подборы", season.rebounds],
    ["Передачи", season.assists],
    ["Перехваты", season.steals],
  ]
    .map(
      ([label, value]) =>
        `<div class="hero-stat"><b>${esc(formatAvg(value))}</b><span>${esc(label)}</span></div>`
    )
    .join("");
  const bits = [];
  const height = heightLabel();
  if (height) bits.push(`<button type="button" class="body-chip" data-edit-body>${esc(height)}</button>`);
  if (season.name) bits.push(`<span>${esc(season.name)}</span>`);
  return `<div class="hero-stats" aria-label="Средние за сезон">${cells}</div>
    <p class="hero-sub">${bits.join('<span class="hero-dot"> · </span>')}</p>
    ${updatedLine()}`;
}

function heroSeasonHeadlineStats() {
  const season = heroAggregatedSeason();
  if (!season) return "";
  const cells = [
    ["Очки", season.points],
    ["Подборы", season.rebounds],
    ["Пасы", season.assists],
  ]
    .map(
      ([label, value]) =>
        `<div class="hero-stat hero-stat--headline"><b>${esc(formatAvg(value))}</b><span>${esc(label)}</span></div>`
    )
    .join("");
  const scope = season.name ? `<p class="hero-season-tag">${esc(season.name)}</p>` : "";
  return `${scope}<div class="hero-stats hero-stats--headline" aria-label="Ключевые средние за сезон">${cells}</div>`;
}

const ASSET_V = "2026-12-05-03";
const ICON_GEAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`;
const ICON_REFRESH = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path><path d="M16 16h5v5"></path></svg>`;
const ICON_PENCIL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;

function isRostokTeamLabel(text) {
  const clean = String(text || "").trim();
  return /^росток(-2014)?$/i.test(clean);
}

function rostokTeamLogoHtml(size = 20) {
  return `<img class="rostok-team-logo" src="assets/rostok-logo.webp?v=${ASSET_V}" width="${size}" height="${size}" alt="Росток" decoding="async" loading="lazy">`;
}

function rostokTeamNameHtml(name) {
  const clean = String(name || "").trim();
  if (!isRostokTeamLabel(clean)) return esc(clean);
  return `<span class="rostok-team-name">${rostokTeamLogoHtml()}<span>${esc(clean)}</span></span>`;
}

function rostokTeamNameInText(text) {
  const source = String(text || "");
  const match = source.match(/^(Росток-2014)([\s\S]*)$/i);
  if (!match) return esc(source);
  return `${rostokTeamNameHtml(match[1])}${esc(match[2])}`;
}

function matchTitleHtml(title, tour) {
  const raw = String(title || "").trim();
  const home = raw.match(/^(Росток-2014)\s*([—–-])\s*(.+)$/i);
  if (home) return `${rostokTeamNameHtml(home[1])}<span class="match-title-sep"> ${esc(home[2])} </span>${oppButton(home[3].trim(), tour)}`;
  const away = raw.match(/^(.+?)\s*([—–-])\s*(Росток-2014)$/i);
  if (away) return `${oppButton(away[1].trim(), tour)}<span class="match-title-sep"> ${esc(away[2])} </span>${rostokTeamNameHtml(away[3])}`;
  return esc(raw);
}

function siteLogoMark() {
  return `<div class="player-logo"><img src="logo.png?v=${ASSET_V}" width="384" height="377" alt="Костя Д. №7"></div>`;
}

function heroPlayerArt() {
  return `<img class="hero-athlete" src="assets/hero-player.webp?v=${ASSET_V}" width="397" height="690" alt="" decoding="async">`;
}

function kpiFormatMetric(metric) {
  const value = metric.value;
  if (value == null || value === "") return "—";
  if (metric.id === "ts") return `${Math.round(Number(value) * 100)}%`;
  if (metric.id === "astTo") return formatAvg(value);
  if (metric.id === "plusMinus") return formatPlusMinus(value);
  return formatPlain(value);
}

function kpiFormatWas(metric) {
  const value = metric.was;
  if (value == null || value === "") return "";
  if (metric.id === "ts") return `${Math.round(Number(value) * 100)}%`;
  if (metric.id === "plusMinus") return formatPlusMinus(value);
  return formatPlain(value);
}

function kpiDelta(metric) {
  if (metric.was == null || metric.value == null) return "";
  const cur = Number(metric.value);
  const was = Number(metric.was);
  if (!Number.isFinite(cur) || !Number.isFinite(was) || cur === was) return "";
  const improved = metric.higher ? cur > was : cur < was;
  const worse = metric.higher ? cur < was : cur > was;
  if (improved) return '<span class="kpi-delta is-up" aria-hidden="true">▲</span>';
  if (worse) return '<span class="kpi-delta is-down" aria-hidden="true">▼</span>';
  return "";
}

function renderKpiMatchBadge(match, isMvp) {
  if (!match) return "";
  const title = isMvp || match.mvp ? "🏅 MVP матча" : "🏅 Лучший игрок матча по КПИ";
  const href = safeUrl(match.href);
  const link = href
    ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">Страница матча</a>`
    : "";
  return `<article class="kpi-match-badge">
    <p class="kpi-match-title">${esc(title)}</p>
    <p><strong>${esc(match.date)}</strong> · ${esc(match.opponent)} · ${esc(match.score)}${match.result ? `, ${esc(match.result)}` : ""}</p>
    <p>${esc(match.tournament || "")}</p>
    <p>${esc(match.line || "")}</p>
    ${link}
  </article>`;
}

function renderKpiBlock() {
  const block = data.kpi;
  if (!block || !block.metrics || !block.metrics.length) return "";
  const badges = [];
  if (block.mvp) badges.push(renderKpiMatchBadge(block.mvp, true));
  if (block.best && !sameKpiMatch(block.best, block.mvp)) badges.push(renderKpiMatchBadge(block.best, false));
  const tiles = block.metrics
    .map((metric) => {
      const was = kpiFormatWas(metric);
      const scope = metric.scope ? `<p class="kpi-scope">${esc(metric.scope)}</p>` : "";
      const team =
        metric.team != null && metric.team !== ""
          ? `<span class="kpi-team">в среднем по команде: ${esc(String(metric.id === "ts" ? `${metric.team}%` : metric.team))}${
              metric.teamScope ? ` (${esc(metric.teamScope)})` : ""
            }</span>`
          : "";
      const wasLine = was
        ? `<p class="kpi-was">было ${esc(was)}${metric.wasScope ? ` · ${esc(metric.wasScope)}` : ""}</p>`
        : "";
      return `<article class="kpi-tile stat-row">
        <div class="stat-row-copy">
          <h3 class="stat-row-label">${term(metric.label, metric.label)} ${metric.hint ? `<abbr class="term kpi-hint" tabindex="0" role="button" aria-expanded="false" data-term="${esc(metric.hint)}">?</abbr>` : ""}</h3>
          ${scope}
          ${wasLine}
          ${team}
        </div>
        <p class="stat-row-pill kpi-value">${kpiFormatMetric(metric)} ${kpiDelta(metric)}</p>
      </article>`;
    })
    .join("");
  const tour =
    block.tournaments && block.tournaments.length
      ? `<p class="kpi-split">${block.tournaments
          .map((item) => {
            const kpi20 =
              item.kpi20 != null ? `, КПИ/20 ${formatPlain(item.kpi20)}` : "";
            return `${esc(item.label)}: КПИ ${formatPlain(item.kpiGame)} (${item.games} игр${kpi20})${
              item.scope ? ` · ${esc(item.scope)}` : ""
            }`;
          })
          .join(" · ")}</p>`
      : "";
  const headlineScope = block.scopeHeadline
    ? `<p class="kpi-scope-headline">${esc(block.scopeHeadline)}</p>`
    : "";
  return `<section class="block" id="kpi">
    <h2>Ключевые показатели (КПИ)</h2>
    ${block.caption ? `<p class="caption">${esc(block.caption)}</p>` : ""}
    ${headlineScope}
    ${badges.join("")}
    <div class="kpi-profile-grid">${tiles}</div>
    ${tour}
  </section>`;
}

const TILE_GO = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"></path><path d="M9 7h8v8"></path></svg>`;

function renderHeroQuickNav() {
  return `<nav class="tile-nav" aria-label="Быстрые переходы">
    <a class="tile-nav-card" href="team.html"><span>Матчи</span><span class="tile-nav-go" aria-hidden="true">${TILE_GO}</span></a>
    <a class="tile-nav-card" href="development.html"><span>План</span><span class="tile-nav-go" aria-hidden="true">${TILE_GO}</span></a>
    <a class="tile-nav-card" href="mama.html"><span>Для мамы</span><span class="tile-nav-go" aria-hidden="true">${TILE_GO}</span></a>
  </nav>`;
}

function fixtureAnchorId(item) {
  if (item.gameId != null) return `fixture-${item.gameId}`;
  if (item.stamp) return `fixture-${item.stamp}`;
  return `fixture-${oppKey(item.opponent)}`;
}

function fixtureChipAriaLabel(item) {
  const bits = [];
  if (item.date) bits.push(`${item.date.getDate()} ${MONTHS[item.date.getMonth()]}`);
  if (item.time) bits.push(item.time);
  const opp = String(item.opponent || "").trim();
  if (opp) bits.push(opp);
  return `Перейти к игре ${bits.join(", ")}`;
}

function renderFixtureDateChips(items, interactive) {
  const dated = items.filter((item) => item.date);
  if (!dated.length) return "";
  const chips = dated
    .map((item, index) => {
      const day = item.date.getDate();
      const month = MONTHS_CHIP[item.date.getMonth()];
      const time = item.time ? `<span class="fixture-chip-time">${esc(item.time)}</span>` : "";
      const cls = `fixture-chip${index === 0 ? " is-active" : ""}`;
      const body = `<b>${day}</b><small>${esc(month)}</small>${time}`;
      if (interactive) {
        const anchor = fixtureAnchorId(item);
        return `<button type="button" class="${cls}" role="listitem" data-fixture-jump="${esc(anchor)}" aria-label="${esc(fixtureChipAriaLabel(item))}">${body}</button>`;
      }
      return `<span class="${cls}" role="listitem">${body}</span>`;
    })
    .join("");
  return `<div class="fixture-chips"><div class="fixture-chip-grid" role="list">${chips}</div></div>`;
}

function renderHero() {
  const player = data.player;
  const body = heightLabel();
  return `<section class="player-card player-card--compact player-card--athlete player-card--light player-card--profile-hero" id="top" data-number="${esc(player.number)}">
    <span class="hero-display-bg hero-display-bg--word" aria-hidden="true">Костя</span>
    <div class="hero-top">
      <div class="player-card-copy">
        <h1><span class="player-name">${esc(player.name)}</span><span class="num">№${esc(player.number)}</span></h1>
        <p class="hero-meta"><span class="team">${rostokTeamNameHtml(player.team)}</span><span class="pos">${esc(player.position)}</span></p>
        ${body ? `<p class="hero-sub"><button type="button" class="body-chip" data-edit-body aria-label="Изменить рост и вес">${esc(body)}</button></p>` : ""}
      </div>
      <div class="hero-art-stage" aria-hidden="true">
        <span class="hero-display-bg hero-display-bg--number">7</span>
        ${heroPlayerArt()}
      </div>
    </div>
    ${heroSeasonHeadlineStats()}
    ${renderHeroQuickNav()}
    ${updatedLine(true)}
    <div id="notify-hero" class="notify notify--hero" hidden></div>
  </section>`;
}

function pageHead(title, lede, ledeHtml) {
  const ledeBlock = ledeHtml ? `<p class="lede">${ledeHtml}</p>` : lede ? `<p class="lede">${esc(lede)}</p>` : "";
  return `<header class="page-head" id="top">
    <h1>${esc(title)}</h1>
    ${ledeBlock}
  </header>`;
}

function isSeason2627(season) {
  if (!season) return false;
  if (season.id === "mos2627" || season.id === "u14circ2627") return true;
  return String(season.name || "").startsWith("2026/27");
}

function isCurrentTournament(tournament) {
  if (!tournament) return false;
  const id = tournament.id || "";
  if (id === "mos2627" || id === "u14circ2627") return true;
  return /2026\/27|26\/27/.test(`${tournament.label || ""} ${tournament.mamaTitle || ""}`);
}

const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const WEEKDAYS_SHORT = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

function seasonStartYear() {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

function russianDateStamp(text) {
  const months = ["январ", "феврал", "март", "апрел", "мая", "июн", "июл", "август", "сентябр", "октябр", "ноябр", "декабр"];
  const source = String(text || "");
  const numeric = source.match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
  if (numeric) {
    const year = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
    return new Date(year, Number(numeric[2]) - 1, Number(numeric[1])).getTime();
  }
  const match = source.match(/(\d{1,2})\s+([а-яё]+)(?:\s+(20\d{2}))?/i);
  if (!match) return 0;
  const month = months.findIndex((name) => match[2].toLowerCase().startsWith(name));
  if (month < 0) return 0;
  // Сезон идёт с сентября по август: «9 января» без года — это январь следующего года.
  const year = match[3] ? Number(match[3]) : seasonStartYear() + (month <= 7 ? 1 : 0);
  return new Date(year, month, Number(match[1])).getTime();
}

function scheduleParts(detail) {
  const text = String(detail || "");
  const stamp = russianDateStamp(text);
  const date = stamp ? new Date(stamp) : null;
  const time = (text.match(/(\d{1,2}:\d{2})/) || [])[1] || "";
  const arena = (text.match(/зал «([^»]+)»/i) || [])[1] || "";
  return { date, time, arena, stamp };
}

function normalizeArenaKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function venueForArena(arena) {
  const key = normalizeArenaKey(arena);
  if (!key) return null;
  const entries = (data.venues && data.venues.entries) || [];
  for (const entry of entries) {
    const address = String(entry.address || "").trim();
    if (!address) continue;
    const patterns = [].concat(entry.match || []).concat(entry.aliases || []);
    for (const pattern of patterns) {
      const needle = normalizeArenaKey(pattern);
      if (!needle) continue;
      if (key === needle || key.includes(needle) || needle.includes(key)) {
        return { address };
      }
    }
  }
  return null;
}

function yandexMapsUrl(address) {
  return `https://yandex.ru/maps/?text=${encodeURIComponent(String(address || "").trim())}`;
}

function venueAddressHtml(arena) {
  const address = (venueForArena(arena) || {}).address;
  if (!address) return "";
  return `<p class="fixture-address"><a href="${esc(yandexMapsUrl(address))}" target="_blank" rel="noopener noreferrer">${esc(address)}</a></p>`;
}

function upcomingVenueAddressHtml(arena) {
  return venueAddressHtml(arena);
}

function fixtureVenueHtml(item) {
  if (!item.arena) return "";
  const hall = `<p class="fixture-venue">зал «${esc(item.arena)}»</p>`;
  if (!isUpcomingFixture(item)) return hall;
  return `${hall}${upcomingVenueAddressHtml(item.arena)}`;
}

function opponentFromTitle(title) {
  const parts = String(title || "").split(" — ").map((item) => item.trim()).filter(Boolean);
  if (parts.length < 2) return String(title || "");
  const our = /росток-2014/i;
  if (our.test(parts[0]) && !our.test(parts[1])) return parts[1];
  if (our.test(parts[1])) return parts[0];
  return parts[1];
}

function tourLabel(tournament) {
  if (!tournament) return "";
  const id = tournament.id || "";
  const text = `${id} ${tournament.label || ""} ${tournament.mamaTitle || ""}`;
  if (/u14/i.test(text)) return "МЛБЛ U14";
  if (id === "mos2627" || (/первенство москвы/i.test(text) && /2026|26\/27/.test(text))) return "Первенство Москвы";
  return "";
}

const OPP_GENERIC = new Set([
  "basket",
  "baskets",
  "баскет",
  "academy",
  "академия",
  "сшор",
  "школа",
  "центр",
  "sport",
  "sports",
  "club",
  "клуб",
  "team",
  "юниор",
  "юноши",
]);

function oppKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"]/g, "")
    .replace(/\bu14\b/g, " ")
    .replace(/швсм/g, " ")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .replace(/\b(2013|2014|2015|2016)\s+\d+\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function oppTokens(text) {
  return oppKey(text)
    .split(" ")
    .filter((token) => token && !OPP_GENERIC.has(token));
}

function tokensCompatible(left, right) {
  const years = (list) => list.filter((token) => /^20\d\d$/.test(token));
  const signal = (list) => list.filter((token) => !/^20\d\d$/.test(token) && token.length >= 2);
  const leftYears = years(left);
  const rightYears = years(right);
  if (leftYears.length && rightYears.length && !leftYears.some((token) => rightYears.includes(token))) return false;
  const a = signal(left);
  const b = signal(right);
  if (!a.length || !b.length || a.length !== b.length) return false;
  return a.every((token) => b.includes(token));
}

function findOpponent(name, tour) {
  const teams = (data.opponents && data.opponents.teams) || [];
  const key = oppKey(name);
  const exact = teams.filter((team) => oppKey(team.name) === key);
  if (!exact.length) return null;
  if (tour) {
    const inTour = exact.filter((team) => team.tournament === tour);
    if (inTour.length === 1) return inTour[0];
    if (inTour.length > 1) return null;
  }
  return exact.length === 1 ? exact[0] : null;
}

const OPP_BADGE_STOP = new Set(["2012", "2013", "2014", "2015", "2016", "2017", "2018", "1", "2", "3", "u14", "u12"]);

function oppInitials(name) {
  const raw = String(name || "").trim();
  if (!raw) return "?";
  if (/росток/i.test(raw)) return "Р";
  const tokens = oppKey(raw)
    .split(" ")
    .filter((token) => token && !OPP_BADGE_STOP.has(token) && !/^20\d\d$/.test(token));
  if (!tokens.length) {
    const letters = raw.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "");
    return (letters.slice(0, 2) || raw.slice(0, 2)).toUpperCase();
  }
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return (tokens[0][0] + tokens[1][0]).toUpperCase();
}

function oppBadgeColor(name) {
  const raw = String(name || "");
  if (/росток/i.test(raw)) return "#d96516";
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) hash = (hash * 33 + raw.charCodeAt(i)) >>> 0;
  const hue = hash % 360;
  if (hue >= 45 && hue <= 70) return `hsl(${hue}, 70%, 34%)`;
  if (hue >= 80 && hue <= 150) return `hsl(${hue}, 48%, 32%)`;
  return `hsl(${hue}, 52%, 36%)`;
}

function oppBadgeHtml(name) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  const initials = oppInitials(clean);
  const color = oppBadgeColor(clean);
  return `<span class="opp-badge" style="--opp-badge:${esc(color)}" aria-hidden="true">${esc(initials)}</span>`;
}

function oppNameHtml(name, tour) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  if (/^росток-2014$/i.test(clean) || !findOpponent(clean, tour)) return `<span class="opp-name">${esc(clean)}</span>`;
  const label = `Кратко о сопернике ${clean}`;
  return `<button type="button" class="opp-link" data-opp="${esc(clean)}" data-tour="${esc(tour || "")}" aria-label="${esc(label)}">${esc(clean)}</button>`;
}

function oppButton(name, tour) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  return `<span class="opp-chip">${oppBadgeHtml(clean)}${oppNameHtml(clean, tour)}</span>`;
}

function fixtureDayEqual(a, b) {
  if (!a || !b || !a.stamp || !b.stamp) return false;
  const da = new Date(a.stamp);
  const db = new Date(b.stamp);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

function fixturesSameDayAndOpponent(left, right) {
  if (left.tour !== right.tour) return false;
  if (!tokensCompatible(oppTokens(left.opponent), oppTokens(right.opponent))) return false;
  return fixtureDayEqual(left, right);
}

function normalizeFixture(match, tour) {
  const when = scheduleParts(match.detail);
  const scored = /победа|поражение|\d+\s*:\s*\d+/i.test(String(match.detail || ""));
  const venue = venueForArena(when.arena);
  return {
    ...match,
    tour,
    ...when,
    opponent: opponentFromTitle(match.title),
    scored,
    venueAddress: venue ? venue.address : "",
  };
}

function collectFixtures() {
  const items = [];
  ((data.season && data.season.matches) || []).forEach((match) => {
    items.push({ ...match, tour: "Первенство Москвы" });
  });
  ((data.u14Schedule && data.u14Schedule.matches) || []).forEach((match) => {
    items.push({ ...match, tour: "МЛБЛ U14" });
  });
  const official = items.map((match) => normalizeFixture(match, match.tour));
  const manual = (data.manualUpcoming || [])
    .map((match) =>
      normalizeFixture(
        {
          ...match,
          status: match.status || "Ещё не сыгран",
          manualAnnouncement: true,
          sourceNote: match.sourceNote || "по анонсу клуба",
        },
        match.tour || "Первенство Москвы"
      )
    )
    .filter((match) => isUpcomingFixture(match))
    .filter((match) => !official.some((row) => fixturesSameDayAndOpponent(row, match)));
  return [...official, ...manual];
}

function seasonMatchesMerged() {
  const rows = [...((data.season && data.season.matches) || [])];
  collectFixtures()
    .filter((item) => item.manualAnnouncement && item.tour === "Первенство Москвы")
    .forEach((item) => {
      rows.push({
        title: item.title,
        detail: item.detail,
        status: item.status,
        manualAnnouncement: true,
        sourceNote: item.sourceNote,
      });
    });
  return rows.sort((a, b) => (scheduleParts(a.detail).stamp || 0) - (scheduleParts(b.detail).stamp || 0));
}

function isUpcomingFixture(item) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!item.date) return item.status === "Ещё не сыгран" && !item.scored;
  if (item.date.getTime() < today.getTime()) return false;
  if (item.scored && item.status !== "Ещё не сыгран") return false;
  return true;
}

function fixtureWhen(item, short) {
  if (!item.date) return item.time || "";
  const day = item.date.getDate();
  const month = MONTHS[item.date.getMonth()];
  const week = short ? WEEKDAYS_SHORT[item.date.getDay()] : WEEKDAYS[item.date.getDay()];
  return `${week}, ${day} ${month}`;
}

function upcomingFixtures() {
  return collectFixtures().filter(isUpcomingFixture).sort((a, b) => (a.stamp || 0) - (b.stamp || 0));
}

function playedFixtures() {
  return collectFixtures().filter((item) => !isUpcomingFixture(item)).sort((a, b) => (b.stamp || 0) - (a.stamp || 0));
}

function fixtureLine(item, short) {
  const bits = [fixtureWhen(item, short), item.time, item.opponent].filter(Boolean);
  return `${item.tour}: ${bits.join(", ")}`;
}

function renderUpcomingCard(item) {
  const note = item.manualAnnouncement ? `<span class="chip chip--note">${esc(item.sourceNote || "по анонсу клуба")}</span>` : "";
  const venue = item.arena ? fixtureVenueHtml(item) : "";
  return `<article class="fixture" id="${esc(fixtureAnchorId(item))}">
    <p class="fixture-when"><b>${esc(fixtureWhen(item, false))}</b>${item.time ? `<span>${esc(item.time)}</span>` : ""}</p>
    <p class="fixture-us">${rostokTeamNameHtml("Росток-2014")}</p>
    <p class="fixture-opp">${oppButton(item.opponent, item.tour)}</p>
    <p class="fixture-meta"><span class="chip">${esc(item.tour)}</span>${note}</p>
    ${venue}
    ${gameStreamLinkHtml(item)}
  </article>`;
}

function renderSeasonMatchCard(match) {
  const tour = "Первенство Москвы";
  const item = normalizeFixture(match, tour);
  if (!isUpcomingFixture(item) && item.scored) return renderPlayedMatch(item);
  const manual = match.manualAnnouncement || /анонсу клуба/i.test(String(match.status || ""));
  const status = manual
    ? `<span class="status status--note">${esc(match.sourceNote || "по анонсу клуба")}</span>`
    : match.status
      ? `<span class="status">${esc(match.status)}</span>`
      : "";
  const venueExtra = item.arena ? upcomingVenueAddressHtml(item.arena) : "";
  return `<article class="match-row">
        <div class="match-row-main">
          <h3>${oppButton(item.opponent, tour)}</h3>
          <p>${esc(fixtureWhen(item, false))}${item.time ? `, ${esc(item.time)}` : ""}</p>
          ${venueExtra}
          ${match.aiReview ? `<p class="game-review">${esc(match.aiReview)}</p>` : ""}
          ${gameStreamLinkHtml(item)}
        </div>
        ${status}
      </article>`;
}

function renderUpcomingBlock(limitOrOpts) {
  let limit = null;
  let chipsInteractive = false;
  if (typeof limitOrOpts === "number") limit = limitOrOpts;
  else if (limitOrOpts && typeof limitOrOpts === "object") {
    limit = limitOrOpts.limit ?? null;
    chipsInteractive = Boolean(limitOrOpts.chipsInteractive);
  }
  const items = upcomingFixtures();
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length) {
    if (limit) return "";
    return `<section class="block block--first" id="upcoming"><h2>Ближайшие игры</h2><p class="caption">Новые игры в расписании пока не опубликованы.</p></section>`;
  }
  const cards = shown.map(renderUpcomingCard).join("");
  const chips = renderFixtureDateChips(shown, chipsInteractive);
  return `<section class="block block--first" id="upcoming"><h2>Ближайшие игры</h2>${chips}<div class="fixture-list">${cards}</div></section>`;
}

function renderUpcomingLine() {
  const items = upcomingFixtures().slice(0, 2);
  if (!items.length) return "";
  const bits = items
    .map((item) => {
      const when = [fixtureWhen(item, true), item.time].filter(Boolean).join(", ");
      return `${esc(item.tour)}: ${esc(when)}, ${oppButton(item.opponent, item.tour)}`;
    })
    .join(" · ");
  return `<p class="next-line">${bits}</p>`;
}

function standingSummary(label, standings, playedInCalendar) {
  const rows = (standings && standings.rows) || [];
  const ours = rows.find((row) => row.highlight);
  if (!ours) return label;
  const place = String(ours.team || "").match(/^(\d+)\./);
  const balance = `${ours.wins}В–${ours.losses}П`;
  if (Number(ours.played) === 0 && playedInCalendar) return `${label} — в официальной таблице ещё 0 игр`;
  if (Number(ours.played) === 0) return `${label} — в таблице пока 0 игр`;
  return `${label} — ${place ? `${place[1]}-е место` : "место"} · ${balance}`;
}

function standingPlaceNumber(row) {
  const match = String((row && row.team) || "").match(/^(\d+)\./);
  return match ? Number(match[1]) : null;
}

function tournamentStandings(rulesId) {
  if (rulesId === "moscow") return data.season && data.season.standings;
  if (rulesId === "u14") return data.u14Schedule && data.u14Schedule.standings;
  return null;
}

function tournamentTeamCountLine(rulesId) {
  const standings = tournamentStandings(rulesId);
  const n = standings && standings.rows ? standings.rows.length : 0;
  if (!n) return "";
  const teams = ruCount(n, "команда", "команды", "команд");
  if (rulesId === "moscow") return `В твоей группе А — ${teams}.`;
  if (rulesId === "u14") return `В дивизионе U14 играют ${teams}.`;
  return "";
}

function tournamentRostokLine(rulesId) {
  const standings = tournamentStandings(rulesId);
  const ours = standings && standings.rows && standings.rows.find((row) => row.highlight);
  if (!ours) return "";
  const place = standingPlaceNumber(ours);
  const placeBit = place ? `${place}-е место` : "место в таблице";
  const bal = `${ruCount(ours.wins, "победа", "победы", "побед")}, ${ruCount(ours.losses, "поражение", "поражения", "поражений")}, ${ruCount(ours.points, "турнирное очко", "турнирных очка", "турнирных очков")}`;
  if (rulesId === "moscow") {
    return `Сейчас «Росток-2014» в группе А: ${placeBit}, ${bal}. В плей-офф попадают 1–2-е места в группе или лучшие команды с 3-го.`;
  }
  if (rulesId === "u14") {
    return `Сейчас «Росток-2014» в МЛБЛ U14: ${placeBit}, ${bal}. Чтобы попасть в топ-8 и плей-офф, нужно подняться в таблице.`;
  }
  return "";
}

function tournamentRulesBulletHtml(rulesId) {
  const block = data.tournamentRules && data.tournamentRules[rulesId];
  if (!block || !block.points || !block.points.length) return "";
  return block.points.map((item) => `<li>${esc(item.text)}</li>`).join("");
}

function renderTournamentRulesFold(rulesId) {
  const block = data.tournamentRules && data.tournamentRules[rulesId];
  if (!block || !block.points || !block.points.length) return "";
  const items = tournamentRulesBulletHtml(rulesId);
  const rosterHtml = "";
  const source = block.source
    ? `<p class="rules-source"><a href="${esc(block.source.url)}" target="_blank" rel="noopener noreferrer">Источник: ${esc(block.source.label)}</a></p>`
    : "";
  return `<details class="fold fold-rules fold-rules--nested"><summary>Как устроен турнир</summary><ul class="rules-list">${items}</ul>${rosterHtml}${source}</details>`;
}

function placeChartXs(count, padLeft, plotW) {
  if (count <= 1) return [padLeft + plotW / 2];
  return Array.from({ length: count }, (_, index) => padLeft + (plotW * index) / (count - 1));
}

function placeChartReadout(point) {
  if (!point) return "";
  if (point.kind === "now" || point.result === "now") {
    return `Сейчас в таблице — ${point.place}-е место.`;
  }
  const extra = point.score ? ` · ${point.score}` : "";
  return `${point.date || ""} · ${point.opponent || "соперник"}${extra} · ${point.place}-е место`;
}

function bindPlaceCharts() {
  document.querySelectorAll(".place-chart").forEach((chart) => {
    const readout = chart.querySelector(".place-chart-readout");
    const buttons = Array.from(chart.querySelectorAll("[data-place-ix]"));
    if (!buttons.length) return;
    const pick = (index) => {
      buttons.forEach((btn, i) => {
        const on = i === index;
        btn.classList.toggle("is-on", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
      chart.querySelectorAll(".place-chart-node").forEach((node) => {
        node.classList.toggle("is-on", Number(node.getAttribute("data-place-ix")) === index);
      });
      if (readout) readout.textContent = buttons[index].getAttribute("aria-label") || buttons[index].textContent;
    };
    buttons.forEach((btn, index) => {
      btn.addEventListener("click", () => pick(index));
    });
    chart.querySelectorAll(".place-chart-node").forEach((node) => {
      node.addEventListener("click", () => pick(Number(node.getAttribute("data-place-ix"))));
    });
    pick(buttons.length - 1);
  });
}

function renderPlaceHistoryChart(block) {
  if (!block || !block.points || !block.points.length) return "";
  const pts = block.points;
  const teams = Math.max(2, Number(block.totalTeams) || 8);
  const playoff = Math.max(1, Number(block.playoffLine) || 2);
  const width = 360;
  const height = 188;
  const pad = { top: 14, right: 8, bottom: 32, left: 26 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const yStep = plotH / Math.max(teams - 1, 1);
  const yFor = (place) => pad.top + (Number(place) - 1) * yStep;
  const playoffY = playoff < teams ? yFor(playoff) + yStep * 0.5 : pad.top + plotH;
  const xs = placeChartXs(pts.length, pad.left, plotW);
  const linePts = pts.map((point, index) => `${xs[index].toFixed(1)},${yFor(point.place).toFixed(1)}`).join(" ");
  const gameCount = pts.filter((point) => point.kind !== "now" && point.result !== "now").length;
  const lastGameIndex = pts.findIndex((point) => point.kind === "now" || point.result === "now") - 1;
  const solidLine =
    lastGameIndex >= 1
      ? pts
          .slice(0, lastGameIndex + 1)
          .map((point, index) => `${xs[index].toFixed(1)},${yFor(point.place).toFixed(1)}`)
          .join(" ")
      : linePts;
  const dashLine =
    lastGameIndex >= 0 && lastGameIndex < pts.length - 1
      ? pts
          .slice(lastGameIndex)
          .map((point, offset) => {
            const index = lastGameIndex + offset;
            return `${xs[index].toFixed(1)},${yFor(point.place).toFixed(1)}`;
          })
          .join(" ")
      : "";
  const dots = pts
    .map((point, index) => {
      const cx = xs[index];
      const cy = yFor(point.place);
      const isNow = point.kind === "now" || point.result === "now";
      const color = isNow ? "none" : point.result === "win" ? "var(--good)" : "#c45c4a";
      const stroke = isNow ? "var(--good)" : "var(--card)";
      const dateShort = esc(point.dateShort || point.label || point.date || "");
      const detail = esc(placeChartReadout(point));
      const hitR = 16;
      return `<g class="place-chart-node" data-place-ix="${index}">
        <circle class="place-chart-hit" cx="${cx}" cy="${cy}" r="${hitR}" fill="transparent" pointer-events="all"></circle>
        <circle class="place-chart-dot" cx="${cx}" cy="${cy}" r="5" fill="${color}" stroke="${stroke}" stroke-width="${isNow ? 2 : 1.5}"></circle>
        <text class="place-chart-place" x="${cx}" y="${cy - 10}" text-anchor="middle">${esc(String(point.place))}</text>
        <text class="place-chart-x" x="${cx}" y="${height - 10}" text-anchor="middle">${dateShort}</text>
        <title>${detail}</title>
      </g>`;
    })
    .join("");
  const yLabels = [1, teams].map((place) => {
    const y = yFor(place);
    return `<text class="place-chart-y" x="${pad.left - 6}" y="${y + 3}" text-anchor="end">${place}</text>`;
  }).join("");
  const list = pts
    .map((point, index) => {
      const dateShort = point.dateShort || point.label || point.date || "";
      const label =
        point.kind === "now" || point.result === "now"
          ? `Сейчас · ${point.place}-е место в таблице`
          : `${dateShort} · ${point.opponent} · ${point.score} · ${point.place}-е`;
      return `<li><button type="button" class="place-chart-row" data-place-ix="${index}" aria-label="${esc(placeChartReadout(point))}">${esc(label)}</button></li>`;
    })
    .join("");
  const context = block.contextNote ? `<p class="place-chart-context">${esc(block.contextNote)}</p>` : "";
  const caption = esc(block.caption || "");
  const readout = esc(placeChartReadout(pts[pts.length - 1]));
  return `<figure class="place-chart" aria-label="График места в таблице">
    <p class="place-chart-cap">${caption}</p>
    ${context}
    <svg class="place-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-hidden="true">
      <rect class="place-chart-zone" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${Math.max(0, playoffY - pad.top).toFixed(1)}"></rect>
      <line class="place-chart-playoff" x1="${pad.left}" y1="${playoffY}" x2="${width - pad.right}" y2="${playoffY}"></line>
      ${yLabels}
      <polyline class="place-chart-line" points="${solidLine}" fill="none"></polyline>
      ${dashLine ? `<polyline class="place-chart-line place-chart-line--dash" points="${dashLine}" fill="none"></polyline>` : ""}
      ${dots}
    </svg>
    <p class="place-chart-readout" aria-live="polite">${readout}</p>
    <ul class="place-chart-list">${list}</ul>
  </figure>`;
}

function renderStandingFold(id, summary, standings, rulesId) {
  if (!standings || !standings.rows || !standings.rows.length) return "";
  const kind = id === "standings-u14" ? "standings standings-u14" : "standings standings-mos";
  const rulesKey = rulesId || (id === "standings-u14" ? "u14" : "moscow");
  const guide = renderTournamentRulesFold(rulesKey);
  const history = data.placeHistory && data.placeHistory[rulesKey];
  const chart = renderPlaceHistoryChart(history);
  return `<details class="fold" id="${id}"><summary>${esc(summary)}</summary>${guide}${chart}${objectTable(standings.columns, standings.rows, kind)}</details>`;
}

function renderStandingsFolds() {
  const moscowPlayed = ((data.season && data.season.matches) || []).some((match) => !isUpcomingFixture({ ...match, ...scheduleParts(match.detail), scored: /победа|поражение|\d+\s*:\s*\d+/i.test(String(match.detail || "")) }));
  const u14Played = ((data.u14Schedule && data.u14Schedule.matches) || []).some((match) => !isUpcomingFixture({ ...match, ...scheduleParts(match.detail), scored: /победа|поражение|\d+\s*:\s*\d+/i.test(String(match.detail || "")) }));
  const moscow = renderStandingFold(
    "standings-moscow",
    standingSummary("Первенство Москвы, группа А", data.season && data.season.standings, moscowPlayed),
    data.season && data.season.standings,
    "moscow"
  );
  const u14 = renderStandingFold(
    "standings-u14",
    standingSummary("МЛБЛ U14", data.u14Schedule && data.u14Schedule.standings, u14Played),
    data.u14Schedule && data.u14Schedule.standings,
    "u14"
  );
  if (!moscow && !u14) return "";
  return `<section class="block" id="standings"><h2>Турнирные таблицы</h2>${moscow}${u14}</section>`;
}

function playedVenueBlock(item) {
  if (!item.arena) return "";
  return `<p class="fixture-venue">зал «${esc(item.arena)}»</p>${venueAddressHtml(item.arena)}`;
}

function renderPlayedMatch(item) {
  const review = item.aiReview ? `<p class="game-review">${esc(item.aiReview)}</p>` : "";
  const venue = playedVenueBlock(item);
  const result = matchResultBlock(item.detail);
  const aside = `<div class="match-row-aside">${result}<span class="chip">${esc(item.tour)}</span></div>`;
  return `<article class="match-row">
    <div class="match-row-main">
      <h3>${oppButton(item.opponent, item.tour)}</h3>
      <p>${esc(fixtureWhen(item, false))}${item.time ? `, ${esc(item.time)}` : ""}</p>
      ${venue}
      ${review}
      ${gameEfficiencyStrip(item)}
      ${gameStreamLinkHtml(item)}
    </div>
    ${aside}
  </article>`;
}

function renderPlayedBlock() {
  const items = playedFixtures();
  const visible = items.slice(0, 4);
  const hidden = items.slice(4);
  const more = hidden.length
    ? `<p class="more-row"><button type="button" class="quiet-button" id="show-played" data-count="${hidden.length}">Показать ещё (${hidden.length})</button></p><div id="all-played" hidden>${hidden.map(renderPlayedMatch).join("")}</div>`
    : "";
  const body = visible.length
    ? `<div class="match-list">${visible.map(renderPlayedMatch).join("")}</div>${more}`
    : `<p class="caption">Сыгранных матчей сезона 2026/27 в расписании пока нет.</p>`;
  return `<section class="block" id="played"><h2>Сыгранные матчи</h2>${body}</section>`;
}

function numberAttr() {
  const number = data.player.number;
  return number ? ` data-number="${esc(number)}"` : "";
}

function ticker() {
  const career = collectCareer();
  const items = [];
  if (data.player.number) items.push(`№ ${data.player.number}`);
  items.push(ruCount(career.games, "игра", "игры", "игр"));
  items.push(ruCount(career.points, "очко", "очка", "очков"));
  if (career.best) items.push(`Лучшая игра — ${ruCount(career.best.points, "очко", "очка", "очков")}`);
  const achievement = (data.achievements || [])[0];
  if (achievement) items.push(`${achievement.value}-е место`);
  if (career.latest) items.push(`${formatAvg(career.latest.steals)} перехвата за игру (${seasonYear(career.latest.name) || "сезон"})`);
  const run = items.map((item) => `<span>${esc(item)}</span>`).join("");
  return `<div class="ticker" aria-hidden="true"><div class="ticker-track">${run}${run}</div></div>`;
}

function collectCareer() {
  let games = 0;
  let points = 0;
  let best = null;
  data.gameLogs.tournaments.forEach((tournament) => {
    tournament.rows.forEach((row) => {
      const value = Number(row.points);
      if (!Number.isFinite(value)) return;
      games += 1;
      points += value;
      if (!best || value > best.points) {
        best = {
          points: value,
          opponent: row.opponent || "",
          tournament: tournament.label,
          when: row.date || row.stage || "",
        };
      }
    });
  });
  const seasons = data.tournamentStats.seasons;
  const peakPoints = seasons.reduce((bestSeason, season) =>
    season.points > bestSeason.points ? season : bestSeason
  );
  const peakSteals = seasons.reduce((bestSeason, season) =>
    season.steals > bestSeason.steals ? season : bestSeason
  );
  const latest = seasons.find((season) => season.highlight) || seasons[seasons.length - 1];
  const achievement = (data.achievements || [])[0];
  return { games, points, best, peakPoints, peakSteals, latest, achievement };
}

function trendValue(viewId, category, seriesName) {
  const view = data.trend.views.find((item) => item.id === viewId);
  if (!view) return null;
  const index = view.categories.indexOf(category);
  const series = view.series.find((item) => item.name === seriesName);
  if (index < 0 || !series) return null;
  return series.values[index];
}

function seasonYear(name) {
  const match = String(name).match(/\d{4}\/\d{2}/);
  return match ? match[0] : "";
}

function kpiCard(value, label, detail) {
  return `<article class="kpi">
    <b>${esc(value)}</b>
    <span>${esc(label)}</span>
    ${detail ? `<small>${esc(detail)}</small>` : ""}
  </article>`;
}

function renderCareerCards(career) {
  const assistsThen = trendValue("avg", "Передачи", "Быстрый прорыв, 2024/25");
  const reboundsThen = trendValue("avg", "Подборы", "Быстрый прорыв, 2024/25");
  const bestDetail = [career.best.opponent, career.best.when, career.best.tournament]
    .filter(Boolean)
    .join(" · ");
  const cards = [
    kpiCard(String(career.games), "Игры", "Все матчи из трёх турниров"),
    kpiCard(String(career.points), "Очков за карьеру (в базе)", "Сумма очков из журналов"),
    kpiCard(String(career.best.points), "Лучшая игра", bestDetail),
    kpiCard(
      career.achievement ? career.achievement.value : "—",
      "Место",
      career.achievement ? `${career.achievement.value}-е место · ${career.achievement.detail}` : ""
    ),
    kpiCard(formatAvg(career.peakPoints.points), "Лучшее среднее за турнир", `очка за игру · ${career.peakPoints.name}`),
    kpiCard(formatAvg(career.peakSteals.steals), "Лучшее среднее по перехватам", career.peakSteals.name),
    kpiCard(
      formatAvg(career.latest.rebounds),
      `Подборы, ${seasonYear(career.latest.name) || "сезон"}`,
      seasonYear(career.latest.name) === "2025/26" && reboundsThen !== null
        ? `Год назад было ${formatAvg(reboundsThen)}`
        : career.latest.name
    ),
    kpiCard(
      formatAvg(career.latest.assists),
      `Передачи, ${seasonYear(career.latest.name) || "сезон"}`,
      seasonYear(career.latest.name) === "2025/26" && assistsThen !== null
        ? `Год назад было ${formatAvg(assistsThen)}`
        : career.latest.name
    ),
  ];
  return `<div class="kpi-grid">${cards.join("")}</div>`;
}

function shotPhrase(label, value) {
  const match = String(value).match(/(\d+)\s*\/\s*(\d+)(?:,\s*(\d+)%)?/);
  if (!match) return `<span>${term(label)}: ${esc(value)}</span>`;
  const percent = match[3] ? ` (${match[3]}%)` : "";
  return `<span>${term(label)}: ${match[1]} из ${match[2]}${percent}</span>`;
}

function renderSeasonCards(seasons) {
  const list = seasons || data.tournamentStats.seasons;
  const cards = list
    .map((season) => {
      const games = String(season.games).match(/(\d+)\s*\((\d+)\)/);
      let gamesText;
      if (games && games[1] === "0") {
        gamesText = "личного протокола пока нет";
      } else if (games && games[1] === games[2]) {
        gamesText = `${games[1]} игр, все с протоколом KPI`;
      } else if (games) {
        gamesText = `${games[1]} игр, ${games[2]} в старте`;
      } else {
        gamesText = `${season.games} игр`;
      }
      const empty = Boolean(games && games[1] === "0");
      const pointsShown = empty ? "—" : esc(formatAvg(season.points));
      const current = season.highlight || isSeason2627(season);
      const meta = empty
        ? esc(gamesText)
        : `очка за игру · ${esc(gamesText)} · ${esc(season.minutes)} мин в среднем`;
      const stats = empty
        ? ""
        : `<ul>
          <li><b>${formatAvg(season.rebounds)}</b> ${term("Подб")}</li>
          <li><b>${formatAvg(season.assists)}</b> ${term("Пер")}</li>
          <li><b>${formatAvg(season.steals)}</b> ${term("Перехв")}</li>
          <li><b>${formatAvg(season.turnovers)}</b> ${term("Потери")}</li>
          ${season.kpiPerGame != null ? `<li><b>${formatPlain(season.kpiPerGame)}</b> ${term("КПИ")}</li>` : ""}
          ${season.plusMinusPerGame != null ? `<li>${formatPlusMinusCell(season.plusMinusPerGame)} <span class="plus-minus-label">${term("+/−")}</span></li>` : ""}
        </ul>
        <small class="shoot-lines">${shotPhrase("2-очк.", season.fg2)}${shotPhrase("3-очк.", season.fg3)}${shotPhrase("Штраф", season.ft)}</small>`;
      return `<article class="season-card${current ? " is-current" : ""}">
        <p>${esc(season.name)}</p>
        <strong>${pointsShown}</strong>
        <span>${meta}</span>
        ${stats}
      </article>`;
    })
    .join("");
  return `<div class="season-grid">${cards}</div>`;
}

function careerSeasonColumns() {
  const cols = (data.tournamentStats.averageColumns || []).slice();
  if (!cols.some((column) => column.key === "kpiPerGame")) {
    cols.push({ key: "kpiPerGame", label: "КПИ", average: true });
  }
  if (!cols.some((column) => column.key === "plusMinusPerGame")) {
    cols.push({ key: "plusMinusPerGame", label: "+/−", average: true });
  }
  return cols;
}

function renderMeters() {
  const seasons = data.tournamentStats.seasons;
  const metrics = [
    { key: "points", label: "Очки" },
    { key: "rebounds", label: "Подборы" },
    { key: "assists", label: "Передачи" },
    { key: "steals", label: "Перехваты" },
    { key: "plusMinusPerGame", label: "+/−", signed: true },
  ];
  return metrics
    .map((metric) => {
      const values = seasons.map((season) => Number(season[metric.key]));
      const max = metric.signed
        ? Math.max(...values.map((value) => (Number.isFinite(value) ? Math.abs(value) : 0)), 0.1)
        : Math.max(...values.filter((value) => Number.isFinite(value)), 0.1);
      const lines = seasons
        .map((season) => {
          const value = Number(season[metric.key]);
          const safe = Number.isFinite(value) ? value : 0;
          const width = max > 0 ? Math.max(safe === 0 && !metric.signed ? 0 : 6, (Math.abs(safe) / max) * 100) : 0;
          const valueHtml = metric.signed ? formatPlusMinusCell(season[metric.key]) : `<b>${formatAvg(safe)}</b>`;
          const barClass = metric.signed
            ? `meter ${plusMinusClass(safe)} ${season.highlight ? "is-current" : ""}`
            : `meter ${season.highlight ? "is-current" : ""}`;
          return `<div class="meter-line">
            <span title="${esc(season.name)}">${esc(season.name)}</span>
            <span class="${barClass}"><span style="width:${width.toFixed(1)}%"></span></span>
            ${metric.signed ? valueHtml : `<b>${formatAvg(safe)}</b>`}
          </div>`;
        })
        .join("");
      return `<section class="meter-block"><h3>${term(metric.label, metric.label)}</h3>${lines}</section>`;
    })
    .join("");
}

function renderBadges() {
  const pros = data.notes.pros.map((item) => `<li>${esc(item)}</li>`).join("");
  const cons = data.notes.cons.map((item) => `<li>${esc(item)}</li>`).join("");
  return `<div class="split">
    <section class="panel good">
      <h3>${esc(data.notes.prosHeading)}</h3>
      <ul class="badges">${pros}</ul>
    </section>
    <section class="panel work">
      <h3>${esc(data.notes.consHeading)}</h3>
      <ul class="badges">${cons}</ul>
    </section>
  </div>`;
}

function renderBioFold() {
  const bio = data.profile.items
    .map((item) => {
      const wide = item.label === "Рост и вес" || String(item.value).length > 24 ? "is-wide" : "";
      if (item.label === "Рост и вес") {
        return `<li class="${wide}"><span>${esc(item.label)}</span><strong class="body-line"><span>${esc(item.value)}</span><button type="button" class="icon-button" data-edit-body aria-label="Изменить рост и вес">${ICON_PENCIL}</button></strong></li>`;
      }
      return `<li class="${wide}"><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></li>`;
    })
    .join("");
  return `<details class="fold" id="bio"><summary>Коротко об игроке</summary><ul class="bio-strip">${bio}</ul></details>`;
}

function careerTotals() {
  let games = 0;
  let points = 0;
  let best = null;
  const seen = new Set();
  const noteBest = (value, opponent, tournament, when) => {
    if (!best || value > best.points) best = { points: value, opponent, tournament, when };
  };
  (data.gameLogs.tournaments || []).forEach((tournament) => {
    tournament.rows.forEach((row) => {
      const value = Number(row.points);
      if (!Number.isFinite(value)) return;
      games += 1;
      points += value;
      if (row.gameId != null) seen.add(String(row.gameId));
      noteBest(value, row.opponent || "", tournament.label || "", row.date || row.stage || "");
    });
  });
  let manualGames = 0;
  Object.values(data.manualGames || {}).forEach((game) => {
    if (game.gameId != null && seen.has(String(game.gameId))) return;
    const value = Number(game.points);
    if (!Number.isFinite(value)) return;
    games += 1;
    manualGames += 1;
    points += value;
    noteBest(value, opponentFromTitle(game.title), game.logId || "", game.date || "");
  });
  return { games, points, best, manualGames };
}

function logForSeason(season) {
  const logs = (data.gameLogs && data.gameLogs.tournaments) || [];
  const alias = { "mlbl-u12": "u12" };
  const id = alias[season.id] || season.id;
  const byId = id ? logs.find((item) => item.id === id) : null;
  if (byId) return byId;
  const name = season.name || "";
  if (/Движение/.test(name)) return logs.find((item) => item.id === "mu") || null;
  if (/Быстрый/.test(name)) return logs.find((item) => item.id === "fb") || null;
  return null;
}

function manualForSeason(season) {
  const log = logForSeason(season);
  const known = new Set((log ? log.rows : []).map((row) => String(row.gameId || "")));
  return Object.values(data.manualGames || {}).filter((game) => {
    if (season.id && game.logId && game.logId !== season.id) return false;
    if (!season.id && game.logId) return false;
    if (game.gameId != null && known.has(String(game.gameId))) return false;
    return Number.isFinite(Number(game.points));
  });
}

function tourTitle(season) {
  return String(season.name || "")
    .replace(/^\d{4}\/\d{2},?\s*/, "")
    .replace(/,?\s*(Росток(?:-2014)?|Зоркий).*$/i, "")
    .replace(/\(Мосбаскет\)/g, "")
    .replace(/,?\s*26\/27/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*$/, "")
    .trim();
}

function clubName(seasons) {
  const blob = seasons.map((season) => season.name).join(" ");
  if (/Зоркий/.test(blob) && !/Росток/.test(blob)) return "Зоркий";
  if (/Росток/.test(blob)) return "Росток-2014";
  return (data.player && data.player.team) || "";
}

function groupCareerSeasons() {
  const groups = new Map();
  (data.tournamentStats.seasons || []).forEach((season) => {
    const year = seasonYear(season.name) || "сезон";
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(season);
  });
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function formatStep(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return num < 0 ? formatPlusMinus(num) : formatAvg(num);
}

function trendStepBadges() {
  const view = ((data.trend && data.trend.views) || []).find((item) => item.id === "avg");
  if (!view) return [];
  const before = (view.series || []).find((item) => /Быстрый/.test(item.name));
  const after = (view.series || []).find((item) => /U12/.test(item.name) && /2025/.test(item.name));
  if (!before || !after) return [];
  return ["Подборы", "Передачи", "Перехваты", "КПИ"]
    .map((label) => {
      const index = view.categories.indexOf(label);
      if (index < 0) return "";
      return `${label} ${formatStep(before.values[index])} → ${formatStep(after.values[index])}`;
    })
    .filter(Boolean);
}

function seasonMilestones(year, seasons) {
  const badges = [];
  if (year === groupCareerSeasons()[groupCareerSeasons().length - 1][0]) badges.push("Первый сезон в базе");
  if (seasons.some((season) => season.id === "mos2627" || season.id === "u14circ2627")) {
    const texts = [];
    Object.values(data.manualGames || {}).forEach((game) => {
      if (game.aiReview) texts.push(game.aiReview);
      if (game.aiMama) texts.push(game.aiMama);
      if (Number.isFinite(Number(game.points))) {
        badges.push(`${game.points} очков против ${opponentFromTitle(game.title)} в Первенстве Москвы`);
      }
    });
    const u14 = (data.gameLogs.tournaments || []).find((item) => item.id === "u14circ2627");
    (u14 ? u14.rows : []).forEach((row) => {
      if (row.aiReview) texts.push(row.aiReview);
    });
    if (/перелом/i.test(texts.join(" "))) badges.unshift("Возвращение на паркет после перелома");
    if (u14 && u14.rows.length) badges.push("Дебют в МЛБЛ U14");
  }
  const achievement = (data.achievements || []).find((item) => String(item.detail || "").includes(year.slice(0, 4)) || /U12/.test(item.detail || ""));
  if (achievement && /2025\/26/.test(year)) badges.push(`${achievement.value}-е место · ${achievement.detail}`);
  if (/2025\/26/.test(year)) badges.push(...trendStepBadges());
  const rise = seasons.find((season) => /Движение/.test(season.name));
  if (rise) {
    const log = logForSeason(rise);
    const best = (log ? log.rows : []).reduce((top, row) => {
      const value = Number(row.points);
      if (!Number.isFinite(value)) return top;
      return !top || value > top.points ? row : top;
    }, null);
    if (best) badges.push(`Рекорд ${best.points} очков против ${best.opponent || "соперника"}`);
    badges.push(`${formatAvg(rise.points)} очка за игру`);
    badges.push(`${formatAvg(rise.steals)} перехвата`);
    const percent = String(rise.fg2 || "").match(/(\d+)%/);
    if (percent) badges.push(`${percent[1]}% двухочковых`);
  }
  return [...new Set(badges)].slice(0, 6);
}

function manualTournament(season, games) {
  return {
    id: season.id || "manual",
    label: tourTitle(season),
    columns: [
      { key: "date", label: "Дата" },
      { key: "opponent", label: "Соперник" },
      { key: "score", label: "Счёт" },
      { key: "points", label: "Очки" },
    ],
    rows: games.map((game) => {
      const score = (String(game.detail || "").match(/(\d+)\s*:\s*(\d+)/) || []).slice(1);
      return {
        date: game.date || "",
        opponent: opponentFromTitle(game.title),
        score: score.length ? `${score[0]}:${score[1]}` : "",
        points: Number(game.points),
        aiReview: game.aiReview || "",
        aiMama: game.aiMama || "",
      };
    }),
  };
}

function mergedTournament(season) {
  const log = logForSeason(season);
  const extra = manualForSeason(season);
  if (!extra.length) return log;
  const manual = manualTournament(season, extra);
  if (!log) return manual;
  return {
    ...log,
    rows: manual.rows.concat(log.rows),
  };
}

function timelineTourCard(season) {
  const games = String(season.games || "").match(/(\d+)\s*\((\d+)\)/);
  const protocolGames = games ? Number(games[1]) : Number(season.protocolGames || 0);
  const manual = manualForSeason(season);
  const manualPoints = manual.map((game) => Number(game.points)).filter((value) => Number.isFinite(value));
  const waiting = protocolGames === 0 && manualPoints.length > 0;
  const pointsShown = waiting ? String(manualPoints[0]) : protocolGames === 0 ? "—" : esc(formatAvg(season.points));
  const gamesText = waiting
    ? "учтённая игра без официального протокола"
    : protocolGames === 0
      ? "личного протокола пока нет"
      : games && games[1] === games[2]
        ? `${games[1]} игр, все с протоколом`
        : games
          ? `${games[1]} игр, ${games[2]} в старте`
          : `${season.games} игр`;
  const minutes = waiting || protocolGames === 0 || season.minutes === "—" ? "" : `${season.minutes} мин в среднем`;
  const stats = waiting || protocolGames === 0
    ? ""
    : `<ul class="tour-stats">
        <li><b>${formatAvg(season.rebounds)}</b> ${term("Подб")}</li>
        <li><b>${formatAvg(season.assists)}</b> ${term("Пер")}</li>
        <li><b>${formatAvg(season.steals)}</b> ${term("Перехв")}</li>
        <li><b>${formatAvg(season.turnovers)}</b> ${term("Потери")}</li>
        ${season.kpiPerGame != null ? `<li><b>${formatPlain(season.kpiPerGame)}</b> ${term("КПИ")}</li>` : ""}
        ${season.plusMinusPerGame != null ? `<li>${formatPlusMinusCell(season.plusMinusPerGame)} ${term("+/-")}</li>` : ""}
      </ul>
      <p class="shoot-lines">${shotPhrase("2-очк.", season.fg2)}${shotPhrase("3-очк.", season.fg3)}${shotPhrase("Штраф", season.ft)}</p>`;
  const tournament = mergedTournament(season);
  const count = tournament ? tournament.rows.length : 0;
  const matches = count
    ? `<details class="tour-matches"><summary>Матчи турнира · ${ruCount(count, "игра", "игры", "игр")}</summary>${gameCards(tournament)}${objectTable(tournament.columns, tournament.rows, "only-desk")}</details>`
    : "";
  const note = waiting ? `<p class="caption">${esc(manual[0].status || "Официального протокола пока нет.")}</p>` : "";
  return `<article class="tour-card${waiting ? " is-live" : ""}">
    <h3>${esc(tourTitle(season))}</h3>
    <strong>${pointsShown}</strong>
    <span>${esc(gamesText)}${minutes ? ` · ${esc(minutes)}` : ""}</span>
    ${note}
    ${stats}
    ${matches}
  </article>`;
}

function parseShotPair(text) {
  const part = String(text || "0/0").split(",")[0].replace(/\s/g, "");
  const bits = part.split("/");
  if (bits.length !== 2) return { made: 0, att: 0 };
  return { made: Number(bits[0]) || 0, att: Number(bits[1]) || 0 };
}

function parseRowMinutes(row) {
  const bits = String(row.minutes || "0:0").split(":");
  const m = Number(bits[0]) || 0;
  const s = Number(bits[1]) || 0;
  return m * 60 + s;
}

function formatRowClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatPct(made, att) {
  if (!att) return "—";
  return `${Math.round((made / att) * 1000) / 10}%`.replace(".", ",");
}

function devCurrentSeasonLogIds() {
  const logs = (data.gameLogs && data.gameLogs.tournaments) || [];
  const ids = logs.filter((t) => isCurrentTournament(t)).map((t) => t.id);
  if (ids.length) return ids;
  return DEV_LOGS_2627.slice();
}

function devSeasonStats(pack) {
  if (!pack) return null;
  return pack.season || pack.season2627 || null;
}

function devTournamentRows(logId) {
  const tournament = (data.gameLogs.tournaments || []).find((item) => item.id === logId);
  return (tournament && tournament.rows) || [];
}

function devRowsTagged(logIds) {
  return logIds.flatMap((logId) => devTournamentRows(logId).map((row) => ({ ...row, logId })));
}

function devStrongU12Row(row, cfg) {
  const opp = normOppName(row.opponent);
  const exclude = (cfg.strongU12Exclude || []).some((token) => opp.includes(String(token).toLowerCase()));
  if (exclude) return false;
  const suffix = cfg.strongU12SeasonSuffix;
  if (suffix) {
    const parts = String(row.date || "").match(/^(\d{2})\.(\d{2})\.(\d{2})$/);
    if (parts && parts[3] !== String(suffix)) return false;
  }
  return (cfg.strongU12Tokens || []).some((token) => opp.includes(String(token).toLowerCase()));
}

function devAggregateRows(rows) {
  if (!rows.length) return null;
  let seconds = 0;
  let points = 0;
  let fg2m = 0;
  let fg2a = 0;
  let fg3m = 0;
  let fg3a = 0;
  let ftm = 0;
  let fta = 0;
  let reb = 0;
  let ast = 0;
  let to = 0;
  let stl = 0;
  let pm = 0;
  let pmN = 0;
  rows.forEach((row) => {
    seconds += parseRowMinutes(row);
    points += Number(row.points) || 0;
    const fg2 = parseShotPair(row.fg2);
    fg2m += fg2.made;
    fg2a += fg2.att;
    const fg3 = parseShotPair(row.fg3);
    fg3m += fg3.made;
    fg3a += fg3.att;
    const ft = parseShotPair(row.ft);
    ftm += ft.made;
    fta += ft.att;
    reb += Number(row.rebounds) || 0;
    ast += Number(row.assists) || 0;
    to += Number(row.turnovers) || 0;
    stl += Number(row.steals) || 0;
    if (row.plusMinus != null) {
      pm += Number(row.plusMinus);
      pmN += 1;
    }
  });
  const n = rows.length;
  return {
    games: n,
    minutes: formatRowClock(seconds / n),
    minutesDec: seconds / n / 60,
    points: points / n,
    fg2Pct: fg2a ? (fg2m / fg2a) * 100 : null,
    fg2Line: `${fg2m}/${fg2a}`,
    fg3Line: `${fg3m}/${fg3a}`,
    ftLine: `${ftm}/${fta}`,
    rebounds: reb / n,
    assists: ast / n,
    turnovers: to / n,
    steals: stl / n,
    plusMinus: pmN ? pm / pmN : null,
    astTo: to ? ast / to : null,
  };
}

function devParseDateKey(dateStr) {
  const m = String(dateStr || "").match(/^(\d{2})\.(\d{2})\.(\d{2})$/);
  if (!m) return 0;
  return new Date(2000 + Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

function devLatestRow(logIds) {
  const rows = devRowsTagged(logIds)
    .map((row) => ({ row, t: devParseDateKey(row.date) }))
    .filter((item) => item.t)
    .sort((a, b) => b.t - a.t);
  return rows[0] ? rows[0].row : null;
}

function devMetricValue(metric, pack) {
  const season = devSeasonStats(pack);
  const legacy = pack && pack.u14;
  const src = season || legacy;
  if (!src) return null;
  if (metric === "turnoversU14") return src.turnovers;
  if (metric === "fg2PctU14") return src.fg2Pct;
  if (metric === "astToU14") return src.astTo;
  if (metric === "minutesU14") return src.minutesDec;
  return null;
}

function devFormatGoalValue(metric, value) {
  if (value == null) return "—";
  if (metric === "fg2PctU14") return `${formatPlain(Math.round(value * 10) / 10)}%`;
  if (metric === "astToU14") return formatPlain(value);
  if (metric === "minutesU14") return formatRowClock(value * 60);
  return formatPlain(value);
}

function devFg2OfTen(pct, goalPct) {
  const want = Math.round((goalPct || 35) / 10);
  if (pct == null) return "пока мало бросков с игры";
  const hits = Math.max(0, Math.round(pct / 10));
  if (pct < 8) return `из 10 бросков с игры пока почти ни одного — хочу около ${want}`;
  return `из 10 бросков с игры примерно ${hits} — хочу около ${want}`;
}

function devFg2GoalLine(goalPct) {
  const want = Math.round((goalPct || 35) / 10);
  return `примерно ${want} из 10 бросков с игры`;
}

function devPassKidLine(ratio) {
  if (ratio == null) return "пока мало данных";
  if (ratio >= 1) return "удачных передач больше, чем потерь";
  if (ratio >= 0.8) return "хороших передач почти столько же, сколько потерь";
  return "потерь пока больше, чем удачных передач — нужно наоборот";
}

function devKidTrend(metric, current, goal) {
  if (current == null) return { mark: "→", label: "следим" };
  if (metric === "turnoversU14") {
    if (current <= goal) return { mark: "↑", label: "стало лучше" };
    if (current <= goal + 0.5) return { mark: "→", label: "так же" };
    return { mark: "→", label: "тренируем дальше" };
  }
  if (metric === "fg2PctU14") {
    const hits = Math.round(current / 10);
    const want = Math.round((goal || 35) / 10);
    if (hits >= want) return { mark: "↑", label: "стало лучше" };
    if (hits >= want - 1) return { mark: "→", label: "так же" };
    return { mark: "→", label: "тренируем дальше" };
  }
  if (metric === "astToU14") {
    if (current >= 1) return { mark: "↑", label: "стало лучше" };
    if (current >= 0.8) return { mark: "→", label: "так же" };
    return { mark: "→", label: "тренируем дальше" };
  }
  if (metric === "minutesU14") {
    if (current >= goal) return { mark: "↑", label: "стало лучше" };
    if (current >= goal - 2) return { mark: "→", label: "так же" };
    return { mark: "→", label: "возвращаемся в игру" };
  }
  return { mark: "→", label: "так же" };
}

function devGoalTargetLabel(metric, goal) {
  if (goal == null) return "—";
  if (metric === "fg2PctU14") return `${formatPlain(Math.round(goal * 10) / 10)}%`;
  if (metric === "minutesU14") return formatRowClock(goal * 60);
  return String(formatPlain(goal)).replace(".", ",");
}

function devGoalCurrentShort(metric, current) {
  if (current == null) return "—";
  if (metric === "turnoversU14") return String(formatPlain(current)).replace(".", ",");
  if (metric === "fg2PctU14") return `${Math.round(current * 10) / 10}%`.replace(".", ",");
  if (metric === "astToU14") return String(formatPlain(current)).replace(".", ",");
  if (metric === "minutesU14") return formatRowClock(current * 60);
  return formatPlain(current);
}

function devGoalReached(metric, current, goal) {
  if (current == null || goal == null) return false;
  if (metric === "turnoversU14") return current <= goal;
  return current >= goal;
}

function devGoalProgressPct(metric, current, goal) {
  if (goal == null || goal <= 0) return null;
  if (current == null) return null;
  if (metric === "turnoversU14") {
    if (current <= goal) return 100;
    return Math.max(5, Math.min(100, Math.round((goal / current) * 100)));
  }
  if (metric === "fg2PctU14") {
    return Math.max(0, Math.min(100, Math.round((current / goal) * 100)));
  }
  if (metric === "astToU14" || metric === "minutesU14") {
    return Math.max(0, Math.min(100, Math.round((current / goal) * 100)));
  }
  return null;
}

function devGoalRingSvg(metric, current, goal) {
  const pct = devGoalProgressPct(metric, current, goal);
  const reached = devGoalReached(metric, current, goal);
  const ringClass = current == null ? "is-empty" : reached ? "is-reached" : "is-miss";
  const r = 38;
  const stroke = 9;
  const c = 2 * Math.PI * r;
  const track = c.toFixed(2);
  const filled = pct == null ? 0 : (pct / 100) * c;
  const dash = `${filled.toFixed(2)} ${track}`;
  const center = devGoalCurrentShort(metric, current);
  const target = devGoalTargetLabel(metric, goal);
  const aria =
    pct == null
      ? `Пока нет данных. Цель ${target}.`
      : reached
        ? `Цель достигнута: сейчас ${center}, цель ${target}.`
        : `Сейчас ${center}, цель ${target}, прогресс около ${pct} процентов.`;
  return `<div class="dev-goal-ring ${ringClass}" role="img" aria-label="${esc(aria)}">
    <svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true">
      <circle class="dev-ring-track" cx="50" cy="50" r="${r}" stroke-width="${stroke}" fill="none"></circle>
      <circle class="dev-ring-fill" cx="50" cy="50" r="${r}" stroke-width="${stroke}" fill="none" stroke-dasharray="${dash}" stroke-linecap="round" transform="rotate(-90 50 50)"></circle>
    </svg>
    <div class="dev-ring-center">
      <b>${esc(center)}</b>
      <small>цель ${esc(target)}</small>
    </div>
  </div>`;
}

function devKidGoalText(item, current) {
  if (item.goalMetric === "turnoversU14") {
    if (current == null) return "Держим мяч спокойнее — столько потерь за игру, сколько сможешь.";
    return `Сейчас в среднем ${ruCount(current, "потеря", "потери", "потерь")} за игру. Цель — не больше ${formatPlain(item.goalTo)}.`;
  }
  if (item.goalMetric === "fg2PctU14") {
    return current == null ? devFg2OfTen(null, item.goalTo) : devFg2OfTen(current, item.goalTo);
  }
  if (item.goalMetric === "astToU14") {
    return devPassKidLine(current);
  }
  if (item.goalMetric === "minutesU14") {
    if (current == null) return `Выходим на площадку не короче ${formatRowClock(item.goalTo * 60)} за матч.`;
    return `Сейчас в среднем ${formatRowClock(current * 60)} за игру — цель не меньше ${formatRowClock(item.goalTo * 60)}.`;
  }
  return item.why || "";
}

function renderDevKidGoals(priorities, pack) {
  const items = (priorities || []).slice(0, 3);
  if (!items.length) return "";
  const cards = items
    .map((item) => {
      const current = devMetricValue(item.goalMetric, pack);
      const trend = devKidTrend(item.goalMetric, current, item.goalTo);
      return `<article class="dev-kid-goal">
        ${devGoalRingSvg(item.goalMetric, current, item.goalTo)}
        <div class="dev-kid-body">
          <h3>${esc(item.title)}</h3>
          <p class="dev-kid-line">${esc(devKidGoalText(item, current))}</p>
          <p class="dev-kid-progress caption">${esc(trend.label)}</p>
        </div>
      </article>`;
    })
    .join("");
  return `<section class="block block--first" id="dev-goals"><h2>Три цели</h2><div class="dev-kid-goals">${cards}</div></section>`;
}

function newsIsFirstTeam2014(text) {
  const low = String(text || "").toLowerCase();
  if (!/2014/.test(low)) return false;
  if (/(2016|2015|2017|2018|2013)(?!\d)|набор\s+20(?!14)|\b20(16|15|17)\b/.test(low)) return false;
  if (/2014\s*[\(\[]?\s*2\s*[\)\]]?|2014-2|2014\(2\)|втор(ой|ого)\s+состав|росток-2014-2/.test(low)) return false;
  return true;
}

function newsPostsVisible(posts) {
  return (posts || []).filter((post) => post.tag !== "2014" || newsIsFirstTeam2014(`${post.title || ""} ${post.text || ""}`));
}

function devExerciseLine(ex, index, priorityId) {
  const text = typeof ex === "string" ? ex : ex.text || "";
  const video = ex && typeof ex === "object" ? ex.video : null;
  const youtubeId = video && video.youtubeId;
  if (!youtubeId) return `<li class="dev-exercise">${esc(text)}</li>`;
  const watchLabel = video.label ? `▶ Смотреть: ${video.label}` : "▶ Смотреть, как делать";
  const embedId = `dev-vid-${priorityId}-${index}`;
  const ytUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
  return `<li class="dev-exercise">${esc(text)}
    <p class="dev-video-actions">
      <button type="button" class="dev-video-btn" data-youtube-id="${esc(youtubeId)}" data-embed-target="${esc(embedId)}" data-closed-label="${esc(watchLabel)}" data-video-title="${esc(video.label || "Упражнение")}" aria-expanded="false">${esc(watchLabel)}</button>
      <a class="dev-video-link" href="${esc(ytUrl)}" target="_blank" rel="noopener noreferrer">Открыть на YouTube</a>
    </p>
    <div class="dev-video-panel" id="${esc(embedId)}" hidden></div>
  </li>`;
}

function onDevVideoToggle(button) {
  const youtubeId = button.getAttribute("data-youtube-id");
  const targetId = button.getAttribute("data-embed-target");
  const panel = targetId ? document.getElementById(targetId) : null;
  if (!youtubeId || !panel) return;
  const open = button.getAttribute("aria-expanded") === "true";
  const closedLabel = button.getAttribute("data-closed-label") || "▶ Смотреть, как делать";
  if (open) {
    panel.hidden = true;
    panel.innerHTML = "";
    button.setAttribute("aria-expanded", "false");
    button.textContent = closedLabel;
    return;
  }
  document.querySelectorAll(".dev-video-panel").forEach((node) => {
    if (node === panel) return;
    node.hidden = true;
    node.innerHTML = "";
  });
  document.querySelectorAll(".dev-video-btn[aria-expanded='true']").forEach((btn) => {
    btn.setAttribute("aria-expanded", "false");
    const label = btn.getAttribute("data-closed-label");
    if (label) btn.textContent = label;
  });
  if (navigator.onLine) {
    const title = button.getAttribute("data-video-title") || "Упражнение";
    panel.innerHTML = `<div class="dev-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0" title="${esc(title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.textContent = "Скрыть видео";
  }
}

function devGoalBlock(item, current) {
  const metric = item.goalMetric;
  const goal = item.goalTo;
  if (metric === "turnoversU14") {
    if (current == null) {
      return `<p class="dev-goal"><strong>Хочу:</strong> не больше ${formatPlain(goal)} потерь за игру в лиге U14.</p>`;
    }
    return `<p class="dev-goal"><strong>Сейчас:</strong> ${formatPlain(current)} потерь за игру.<br><strong>Хочу:</strong> не больше ${formatPlain(goal)}.</p>`;
  }
  if (metric === "fg2PctU14") {
    const pct = current;
    const goalLine = devFg2GoalLine(goal);
    if (pct == null) {
      return `<p class="dev-goal"><strong>Хочу:</strong> ${goalLine}.</p>`;
    }
    return `<p class="dev-goal"><strong>Сейчас:</strong> ${devFg2OfTen(pct, goal)}.<br><strong>Хочу:</strong> ${goalLine}.</p>`;
  }
  if (metric === "astToU14") {
    const now = devPassKidLine(current);
    const want = "больше хороших передач, чем потерь";
    if (current == null) {
      return `<p class="dev-goal"><strong>Хочу:</strong> ${want}.</p>`;
    }
    return `<p class="dev-goal"><strong>Сейчас:</strong> ${now}.<br><strong>Хочу:</strong> ${want}.</p>`;
  }
  if (metric === "minutesU14") {
    if (current == null) {
      return `<p class="dev-goal"><strong>Хочу:</strong> играть не меньше ${formatRowClock(goal * 60)} за матч.</p>`;
    }
    return `<p class="dev-goal"><strong>Сейчас:</strong> ${formatRowClock(current * 60)} за игру.<br><strong>Хочу:</strong> не меньше ${formatRowClock(goal * 60)}.</p>`;
  }
  return "";
}

function devBuildMetrics() {
  const cfg = data.development || {};
  const rows2526 = devRowsTagged(DEV_LOGS_2526);
  const strong2526 = rows2526.filter((row) => row.logId === "pm2526" || (row.logId === "u12" && devStrongU12Row(row, cfg)));
  const other2526 = rows2526.filter((row) => !strong2526.includes(row));
  const u14Rows = devTournamentRows("u14circ2627");
  const mosRows = devTournamentRows("mos2627");
  const currentLogIds = devCurrentSeasonLogIds();
  const seasonAgg = devAggregateRows(devRowsTagged(currentLogIds));
  const u12Season = data.gameLogs.tournaments.find((t) => t.id === "u12");
  const profileItems = (data.profile && data.profile.items) || [];
  const bodyItem = profileItems.find((item) => item.label === "Рост и вес");
  return {
    strong2526: devAggregateRows(strong2526),
    other2526: devAggregateRows(other2526),
    u12: devAggregateRows(devTournamentRows("u12")),
    pm2526: devAggregateRows(devTournamentRows("pm2526")),
    u14: devAggregateRows(u14Rows),
    mos2627: devAggregateRows(mosRows),
    season: seasonAgg,
    season2627: seasonAgg,
    latestU14: devLatestRow(["u14circ2627"]),
    u12Label: (u12Season && u12Season.label) || "МЛБЛ-Дети U12",
    body: bodyItem ? bodyItem.value : "",
  };
}

function devStatLine(label, value) {
  return `<li><span>${esc(label)}</span><strong>${esc(value)}</strong></li>`;
}

function devStatsGrid(stats, title) {
  if (!stats) return `<p class="caption">Пока нет игр, чтобы посчитать средние.</p>`;
  const fg2 =
    stats.fg2Pct != null
      ? `${stats.fg2Line} попали, это ${formatPlain(Math.round(stats.fg2Pct * 10) / 10)}%`
      : stats.fg2Line;
  return `<section class="dev-snapshot">
    <h3>${esc(title)}</h3>
    <ul class="dev-stats">
      ${devStatLine("Игр", String(stats.games))}
      ${devStatLine("Минут за игру", stats.minutes)}
      ${devStatLine("Очки", formatPlain(stats.points))}
      ${devStatLine("Броски с двух очков", fg2)}
      ${devStatLine("Трёхочковые", stats.fg3Line)}
      ${devStatLine("Штрафные", stats.ftLine)}
      ${devStatLine("Подборы", formatPlain(stats.rebounds))}
      ${devStatLine("Передачи", formatPlain(stats.assists))}
      ${devStatLine("Потери", formatPlain(stats.turnovers))}
      ${devStatLine("Перехваты", formatPlain(stats.steals))}
      ${devStatLine("Про пасы", devPassKidLine(stats.astTo))}
      ${devStatLine("Плюс-минус", stats.plusMinus != null ? formatPlusMinus(stats.plusMinus) : "—")}
    </ul>
  </section>`;
}

function renderDevelopmentPage() {
  const cfg = data.development || {};
  const sec = cfg.sections || {};
  const pack = devBuildMetrics();
  const latest = pack.latestU14;
  const latestNote = latest
    ? `В последней игре лиги U14 (${latest.date}): ${ruCount(latest.turnovers, "потеря", "потери", "потерь")} и ${ruCount(latest.assists, "удачная передача", "удачные передачи", "удачных передач")}. Держим мяч крепче.`
    : "";
  const strengths = [];
  const growth = [];
  if (pack.u12) {
    strengths.push(
      `В детской лиге U12 ты в среднем забираешь ${formatPlain(pack.u12.steals)} мяч перехватом и ${formatPlain(pack.u12.rebounds)} подборов за игру — это твоя сильная сторона.`
    );
  }
  if (pack.other2526) {
    strengths.push(
      `Против знакомых соперников (6 игр в прошлом сезоне): ${formatPlain(pack.other2526.points)} очка, ${pack.other2526.fg2Pct != null ? `попадаешь с игры ${formatPlain(Math.round(pack.other2526.fg2Pct))}%` : "бросаешь увереннее"}, ${formatPlain(pack.other2526.assists)} передачи за матч.`
    );
  }
  if (pack.strong2526) {
    growth.push(
      `Против сильных команд (9 игр): играешь ${pack.strong2526.minutes}, в среднем ${formatPlain(pack.strong2526.points)} очка и ${formatPlain(pack.strong2526.turnovers)} потери — тут добавим спокойствия с мячом.`
    );
  }
  if (pack.u14) {
    growth.push(
      `В лиге U14 сейчас: ${pack.u14.minutes} на площадке, ${ruCount(pack.u14.turnovers, "потеря", "потери", "потерь")} за игру, броски с двух: ${pack.u14.fg2Line}. ${devPassKidLine(pack.u14.astTo)}.`
    );
  }
  if (latest && Number(latest.turnovers) >= 4) {
    growth.push(`После игры ${latest.date} ${ruCount(latest.turnovers, "потеря", "потери", "потерь")} — на тренировках держим мяч и смотрим, где торопишься.`);
  }
  const priorities = (cfg.priorities || [])
    .map((item) => {
      const current = devMetricValue(item.goalMetric, pack);
      const exercises = (item.exercises || [])
        .map((line, index) => devExerciseLine(line, index, item.id))
        .join("");
      return `<article class="panel dev-priority" id="dev-${esc(item.id)}">
        <h3>${esc(item.title)}</h3>
        <p>${esc(item.why)}</p>
        ${devGoalBlock(item, current)}
        <p class="caption">${esc(item.frequency)}</p>
        <ul>${exercises}</ul>
      </article>`;
    })
    .join("");
  const phases = (cfg.phases || [])
    .map(
      (phase) => `<article class="dev-phase">
        <h3>${esc(phase.label)}</h3>
        <p>${esc(phase.focus)}</p>
        <p class="caption">${esc(phase.sessions)}</p>
      </article>`
    )
    .join("");
  const watch = (cfg.watchOnSite || [])
    .map((item) => `<li><strong>${esc(item.label)}.</strong> ${esc(item.hint)}</li>`)
    .join("");
  const coachNba = cfg.coachNba ? `<p class="callout-lead">${esc(cfg.coachNba)}</p>` : "";
  const kidGoals = renderDevKidGoals(cfg.priorities || [], pack);
  document.getElementById("app").innerHTML = `${pageHead(cfg.title || "Твой план", esc(cfg.lede || ""))}
    ${updatedLine()}
    ${kidGoals}
    <section class="block" id="dev-portrait">
      <h2>${esc(sec.portrait || "Как ты играешь")}</h2>
      <p class="caption">${esc(cfg.ageLabel || "")} · ${esc(data.player.position || "")}</p>
      <p class="callout-lead">${esc(cfg.injuryNote || "")}</p>
      <div class="split">
        <section class="panel good">
          <h3>${esc(sec.strengths || "У тебя получается")}</h3>
          <ul>${strengths.map((line) => `<li>${esc(line)}</li>`).join("") || "<li>Пока мало игр, чтобы сравнить.</li>"}</ul>
        </section>
        <section class="panel work">
          <h3>${esc(sec.growth || "Сейчас прокачиваем")}</h3>
          <ul>${growth.map((line) => `<li>${esc(line)}</li>`).join("") || "<li>Скоро появятся новые игры — и цифры обновятся.</li>"}</ul>
        </section>
      </div>
      ${latestNote ? `<p class="plaque">${esc(latestNote)}</p>` : ""}
    </section>
    <details class="fold dev-adult" id="dev-seasons">
      <summary>${esc(sec.stats || "Для взрослых · твои цифры по играм")}</summary>
      <div class="dev-grid">
        ${devStatsGrid(pack.strong2526, `Прошлый сезон · сильные команды (${pack.strong2526 ? ruCount(pack.strong2526.games, "игра", "игры", "игр") : "0 игр"})`)}
        ${devStatsGrid(pack.other2526, `Прошлый сезон · остальные соперники (${pack.other2526 ? ruCount(pack.other2526.games, "игра", "игры", "игр") : "0 игр"})`)}
        ${devStatsGrid(pack.season2627, "Этот сезон · все игры")}
        ${devStatsGrid(pack.u14, "Этот сезон · лига U14")}
      </div>
    </details>
    <section class="block" id="dev-priorities">
      <h2>${esc(sec.priorities || "Чем заниматься")}</h2>
      <div class="dev-priority-grid">${priorities}</div>
    </section>
    <section class="block" id="dev-phases">
      <h2>${esc(sec.phases || "Задания по месяцам")}</h2>
      <div class="dev-phase-grid">${phases}</div>
    </section>
    ${
      watch.length
        ? `<section class="block" id="dev-track">
      <h2>${esc(sec.track || "Где на сайте посмотреть")}</h2>
      <ul class="dev-watch">${watch}</ul>
    </section>`
        : ""
    }
  ${coachNba ? `<section class="block block--quiet" id="dev-coach">${coachNba}</section>` : ""}
    <p class="cross-link"><a href="career.html">Все игры — на вкладке «Карьера»</a> · <a href="index.html#trend">График — на «Профиле»</a></p>`;
}

function renderCareerPage() {
  const totals = careerTotals();
  const best = totals.best || { points: "—", opponent: "", tournament: "", when: "" };
  const achievement = (data.achievements || [])[0];
  const bestDetail = [best.opponent, best.tournament].filter(Boolean).join(" · ");
  const gamesDetail = totals.manualGames
    ? `${totals.games - totals.manualGames} в журналах и ${totals.manualGames} учтённая без протокола`
    : "Все матчи из журналов";
  const groups = groupCareerSeasons();
  const timeline = groups
    .map(([year, seasons], index) => {
      const current = index === 0;
      const milestones = seasonMilestones(year, seasons)
        .map((item) => `<li>${esc(item)}</li>`)
        .join("");
      return `<li class="timeline-season${current ? " is-now" : ""}">
        <div class="timeline-marker" aria-hidden="true"></div>
        <div class="timeline-body">
          ${current ? `<p class="timeline-kicker">Сейчас</p>` : ""}
          <h2>${esc(year)} · ${rostokTeamNameHtml(clubName(seasons))}</h2>
          ${milestones ? `<ul class="milestones">${milestones}</ul>` : ""}
          <div class="tour-list">${seasons.map(timelineTourCard).join("")}</div>
        </div>
      </li>`;
    })
    .join("");
  document.getElementById("app").innerHTML = `${pageHead("Карьера", "Сезоны сверху вниз.")}
    ${updatedLine()}
    <section class="block" id="kpis">
      <h2>Рекорды</h2>
      <div class="record-grid">
        ${kpiCard(String(totals.games), "Игры", gamesDetail)}
        ${kpiCard(String(totals.points), "Очки", "Сумма из журналов и учтённых игр")}
        ${kpiCard(String(best.points), "Лучшая игра", bestDetail)}
        ${kpiCard(achievement ? String(achievement.value) : "—", "Место", achievement ? `${achievement.value}-е место · ${achievement.detail}` : "")}
      </div>
    </section>
    <ol class="timeline" id="timeline">${timeline}</ol>
    ${renderBioFold()}
    ${renderSources()}`;
}

function renderTeamGamePhotos() {
  const links = [
    {
      title: "МЛБЛ-Москва | Дети — фотоальбомы ВКонтакте",
      href: "https://vk.ru/albums-200867637",
      note: "Фото туров МЛБЛ U14, альбом на весь игровой день",
    },
    {
      title: "МЛБЛ Kids — Telegram",
      href: "https://t.me/mlblkids",
      note: "Анонсы альбомов после тура",
    },
    {
      title: "Росток — Telegram",
      href: "https://t.me/rostokmsk",
      note: "Фото и новости школы, в т.ч. Первенство Москвы",
    },
    {
      title: "Росток — ВКонтакте",
      href: "https://vk.com/rostokmoskva",
      note: "",
    },
  ];
  const cards = links
    .map((link) => {
      const href = safeUrl(link.href);
      const body = `<strong>${esc(link.title)}</strong>${link.note ? `<span>${esc(link.note)}</span>` : ""}`;
      if (!href) return `<div class="source-card">${body}</div>`;
      return `<a class="source-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
    })
    .join("");
  return `<section class="block" id="game-photos">
    <h2>Фото с игр</h2>
    <p class="caption">Альбомы обычно появляются через несколько дней после игры.</p>
    <div class="sources">${cards}</div>
  </section>`;
}

function renderTeamPage() {
  document.getElementById("app").innerHTML = `${pageHead("Команда", null, `${rostokTeamNameHtml("Росток-2014")}<span class="lede-sep"> · </span>Первенство Москвы и МЛБЛ U14, сезон 2026/27`)}${renderUpcomingBlock()}${renderStandingsFolds()}${renderPlayedBlock()}${renderTeamGamePhotos()}${renderNewsSection()}<section class="block block--quiet" id="sync">${updatedLine()}</section>`;
  renderNewsPanel(false);
}

function newsIntro() {
  if (!newsData) {
    return `<p class="caption">Файл news.json не загрузился. Остальная страница на месте.</p>`;
  }
  const links = (newsData.sources || [])
    .map((source) => {
      const href = safeUrl(source.href);
      if (!href) return "";
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a>`;
    })
    .join("");
  return `<p class="caption">${esc(newsData.caption || "")}</p><p class="news-links">${links}</p>`;
}

function renderNewsSection() {
  return `<section class="block" id="news">
    <h2>Новости команды</h2>
    ${newsIntro()}
    <div id="news-panel"></div>
  </section>`;
}

function newsCard(post) {
  const href = safeUrl(post.link);
  const tag = post.tag === "2014" ? "Команда 2014" : post.tag === "клуб" ? "Клуб" : post.tag;
  const link = href
    ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">Пост в Telegram</a>`
    : "";
  return `<article class="news-card">
    <p class="news-meta"><span class="tag">${esc(tag)}</span><time datetime="${esc(post.date)}">${esc(formatNewsDate(post.date))}</time></p>
    <h3>${esc(post.title)}</h3>
    <p>${esc(post.text)}</p>
    ${link}
  </article>`;
}

function renderNewsPanel(restoreFocus) {
  const root = document.getElementById("news-panel");
  if (!root || !newsData) return;
  const filters = [
    { id: "2014", label: "Команда 2014" },
    { id: "all", label: "Все" },
    { id: "клуб", label: "Клуб" },
  ];
  const visiblePosts = newsPostsVisible(newsData.posts);
  const has2014 = visiblePosts.some((post) => post.tag === "2014");
  if (!state.newsReady) {
    state.news = has2014 ? "2014" : "all";
    state.newsShown = 5;
    state.newsReady = true;
  }
  if (!has2014 && state.news === "2014") state.news = "all";
  if (!filters.some((item) => item.id === state.news)) state.news = "all";
  const posts = visiblePosts
    .filter((post) => state.news === "all" || post.tag === state.news)
    .slice()
    .sort((a, b) => {
      if (a.date === b.date) return (b.sort || 0) - (a.sort || 0);
      return a.date < b.date ? 1 : -1;
    });
  const shown = posts.slice(0, state.newsShown || 5);
  const rest = posts.length - shown.length;
  const cards = shown.length
    ? shown.map(newsCard).join("")
    : `<p class="caption">Таких записей нет.</p>`;
  const more = rest > 0
    ? `<p class="more-row"><button type="button" class="quiet-button" id="news-more">Показать ещё (${rest})</button></p>`
    : "";
  root.innerHTML = `${segmented(filters, state.news, "news", "Какие новости показать")}<div class="news-list">${cards}</div>${more}`;
  if (restoreFocus) {
    const button = document.querySelector(`[data-news="${CSS.escape(state.news)}"]`);
    if (button) button.focus();
  }
}

function renderMamaGame(entry) {
  const row = findLogRow(entry.date);
  const title = row ? `${fullDate(entry.date)} · ${row.opponent}` : fullDate(entry.date);
  const facts = row ? mamaFacts(row) : "Этой строки нет в журнале матчей.";
  const plus = row && row.aiMama ? row.aiMama : entry.plus;
  return `<article class="review">
    <h3>${esc(title)}</h3>
    <p>${esc(facts)}</p>
    <p class="plus"><span>Плюс.</span> ${esc(plus)}</p>
  </article>`;
}

function gameStamp(tournament, row, index) {
  const match = String(row.date || "").match(/^(\d{2})\.(\d{2})\.(\d{2})$/);
  if (match) return new Date(2000 + Number(match[3]), Number(match[2]) - 1, Number(match[1])).getTime() + index;
  return (tournament.id === "u12" ? 20250000 : 20240000) + index;
}

function mamaArticle(tournament, row) {
  const parts = scoreParts(row.score);
  const who = oppButton(row.opponent, tourLabel(tournament));
  const title = row.date
    ? `${esc(fullDate(row.date))} · ${who}`
    : `${row.stage ? `${esc(row.stage)} · ` : ""}${who}`;
  const plus = row.aiMama || "";
  const limited = row.minutes == null && row.fg2 == null ? `<p class="caption">Других цифр в протоколе этой лиги нет.</p>` : "";
  const mvp = isMvpMatch(row) ? ` ${mvpBadgeHtml()}` : "";
  return `<article class="review">
    <h3>${title} ${matchResultBlock(row.score)}${mvp}</h3>
    <p>${esc(mamaFacts(row))}</p>
    ${shareLine(row)}
    ${limited}
    ${plus ? `<p class="plus"><span>Что порадовало:</span> ${esc(plus)}</p>` : ""}
  </article>`;
}

function pendingArticle(pending) {
  if (!pending || !pending.title) return "";
  const plus = pending.plus ? `<p class="plus"><span>Что порадовало:</span> ${esc(pending.plus)}</p>` : "";
  return `<article class="review"><h3>${linkOppInText(pending.title, "")}</h3><p>${esc(pending.text || "Личного протокола пока нет.")}</p>${plus}</article>`;
}

function mamaTokens(text) {
  return normOppName(text)
    .replace(/росток(?:а)?/g, " ")
    .replace(/\d+/g, " ")
    .split(/[^a-zа-я]+/i)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4);
}

function mamaMentioned(text, keyLists) {
  const tokens = mamaTokens(text);
  if (!tokens.length) return false;
  return keyLists.some((keys) => tokens.some((token) => keys.includes(token)));
}

function renderMamaPage() {
  const mama = data.mama;
  const freshCount = 4;
  const flat = [];
  data.gameLogs.tournaments.forEach((tournament) => {
    tournament.rows.forEach((row, index) => flat.push({ tournament, row, index, stamp: gameStamp(tournament, row, index), pending: null }));
  });
  const seen = flat.map((item) => mamaTokens(item.row && item.row.opponent));
  if (mama.pending && mama.pending.title && !mamaMentioned(mama.pending.title, seen)) {
    flat.push({
      tournament: { id: "pending" },
      row: null,
      index: -1,
      stamp: russianDateStamp(mama.pending.title) || russianDateStamp(mama.pending.text) || Date.UTC(2026, 10, 4),
      pending: mama.pending,
    });
    seen.push(mamaTokens(mama.pending.title));
  }
  ((data.season && data.season.matches) || []).forEach((match) => {
    const status = String(match.status || "");
    const unofficial = /протокол/i.test(status) && /нет/i.test(status);
    if (!unofficial && !match.aiMama) return;
    if (mamaMentioned(match.title, seen)) return;
    const when = (String(match.detail || "").split(",")[0] || "").trim();
    const who = String(match.title || "").replace(/^Росток-2014\s*[—–-]\s*/, "");
    flat.push({
      tournament: { id: "pending" },
      row: null,
      index: -1,
      stamp: russianDateStamp(match.detail) || russianDateStamp(match.title) || 0,
      pending: {
        title: when ? `${when} · ${who}` : who,
        text: status || "Личного протокола пока нет.",
        plus: match.aiMama || "",
      },
    });
    seen.push(mamaTokens(who));
  });
  flat.sort((a, b) => b.stamp - a.stamp);
  const latestItems = flat.slice(0, freshCount);
  const latestKeys = new Set(latestItems.filter((item) => item.row).map((item) => `${item.tournament.id}:${item.index}`));
  const latest = latestItems
    .map((item) => (item.pending ? pendingArticle(item.pending) : mamaArticle(item.tournament, item.row)))
    .join("");
  const hiddenCount = flat.length - latestItems.length;
  const hiddenPending = flat
    .slice(freshCount)
    .filter((item) => item.pending)
    .map((item) => pendingArticle(item.pending))
    .join("");
  const groups = data.gameLogs.tournaments
    .map((tournament) => {
      const cards = tournament.rows
        .map((row, index) => (latestKeys.has(`${tournament.id}:${index}`) ? "" : mamaArticle(tournament, row)))
        .join("");
      if (!cards) return "";
      return `<section class="mama-group"><h3>${esc(tournament.mamaTitle || tournament.label)}</h3>${cards}</section>`;
    })
    .join("");
  const list = (items) => (items || []).map((item) => `<li>${esc(item)}</li>`).join("");
  const more = hiddenCount
    ? `<p class="more-row"><button type="button" class="quiet-button" id="show-all-games" data-count="${hiddenCount}">Показать прошлые игры (${hiddenCount})</button></p><div id="all-mama-games" hidden>${hiddenPending}${groups}</div>`
    : "";
  document.getElementById("app").innerHTML = `${pageHead("Для мамы", esc(mama.summary || "Последние игры обычными словами."))}
    ${renderUpcomingBlock()}
    <section class="block" id="recent">
      <h2>Свежие игры</h2>
      <div class="reviews">${latest}</div>
      ${more}
    </section>
    <section class="block" id="mama-notes">
      <h2>Что видно по игре</h2>
      <div class="split">
        <section class="panel good">
          <h3>${esc(mama.goodHeading)}</h3>
          <ul>${list(mama.good)}</ul>
        </section>
        <section class="panel work">
          <h3>${esc(mama.workHeading)}</h3>
          <ul>${list(mama.work)}</ul>
        </section>
      </div>
      <aside class="callout"><p>${esc(mama.closing)}</p></aside>
    </section>
    <details class="fold" id="path">
      <summary>Весь путь коротко</summary>
      <p>${esc(mama.seasonSummary || "")}</p>
    </details>
    ${renderGlossary()}`;
}

function lastProtocolContext() {
  const block = data.lastMatch;
  if (!block) return null;
  const caption = `${block.caption || ""} ${(block.facts || []).map((item) => item.value).join(" ")}`;
  let best = null;
  data.gameLogs.tournaments.forEach((tournament) => {
    tournament.rows.forEach((row, index) => {
      const opponent = String(row.opponent || "");
      const mentioned = (row.date && (caption.includes(row.date) || caption.includes(fullDate(row.date)))) || (opponent && caption.includes(opponent));
      if (!mentioned) return;
      const stamp = gameStamp(tournament, row, index);
      if (!best || stamp > best.stamp) best = { row, tournament, stamp };
    });
  });
  return best;
}

function renderLast() {
  const block = data.lastMatch;
  const context = lastProtocolContext();
  const row = context ? context.row : null;
  const tournament = context ? context.tournament : null;
  return `<section class="block block--first" id="last">
    <h2>${esc(heading("last"))}</h2>
    ${block.notice ? `<p class="caption">${esc(block.notice)}</p>` : ""}
    <p class="caption">${esc(block.caption)}</p>
    ${facts(block.facts, tourLabel(tournament))}
    ${scoreCards(block.columns, block.rows, row)}
    ${efficiencyCards(block.efficiency, row)}
    ${arrayTable(block.columns, block.rows)}
    ${row ? ratioLine(row) : ""}
    ${row ? shareLine(row) : ""}
    ${row ? signalRow(row, tournament) : ""}
    ${row ? gameStreamLinkHtml({ gameId: row.gameId, streamUrl: row.streamUrl }) : ""}
    ${block.aiReview ? `<div class="prose"><p>${esc(block.aiReview)}</p></div>` : paragraphs(block.paragraphs)}
  </section>`;
}

function renderGuard() {
  const season = data.tournamentStats.seasons.find((item) => item.highlight) || data.tournamentStats.seasons[data.tournamentStats.seasons.length - 1];
  return `<section class="block" id="guard">
    <h2>Что важно для разыгрывающего</h2>
    <ul class="guard-list">
      <li>Передачи не меньше потерь. Сейчас в среднем ${esc(formatAvg(season.assists))} : ${esc(formatAvg(season.turnovers))}.</li>
      <li>Мало потерь: разыгрывающий держит мяч дольше всех.</li>
      <li>Перехваты и подборы — вклад в защиту.</li>
      <li>Очки — бонус, не главное.</li>
    </ul>
  </section>`;
}

function renderGlossary() {
  if (!data.glossary || !data.glossary.length) return "";
  const items = data.glossary
    .map((item) => `<article class="glossary-item"><h3>${esc(item.term)}</h3><p>${esc(item.text)}</p></article>`)
    .join("");
  return `<details class="fold" id="glossary"><summary>Что значат цифры?</summary><div class="glossary">${items}</div></details>`;
}

function renderProfile() {
  const block = data.profile;
  const cards = block.items
    .map((item) => {
      const wide = item.label === "Рост и вес" || String(item.value).length > 24 ? " is-wide" : "";
      if (item.label === "Рост и вес") {
        return `<div class="fact${wide}"><dt>${esc(item.label)}</dt><dd class="body-line"><span>${esc(item.value)}</span><button type="button" class="icon-button" data-edit-body aria-label="Изменить рост и вес">${ICON_PENCIL}</button></dd></div>`;
      }
      const value = item.label === "Команда" ? rostokTeamNameInText(item.value) : factValue(item);
      return `<div class="fact${wide}"><dt>${esc(item.label)}</dt><dd>${value}</dd></div>`;
    })
    .join("");
  return `<section class="block" id="profile">
    <h2>${esc(heading("profile"))}</h2>
    <dl class="facts">${cards}</dl>
    ${paragraphs(block.paragraphs)}
  </section>`;
}

function renderSeason() {
  const block = data.season;
  const matches = seasonMatchesMerged().map((match) => renderSeasonMatchCard(match)).join("");
  const u14 = data.u14Schedule;
  const u14Block =
    u14 && u14.matches && u14.matches.length
      ? `<section class="block u14-schedule" id="u14-schedule">
    <h3>${esc(u14.label || "МЛБЛ U14")}</h3>
    ${u14.caption ? `<p class="caption">${esc(u14.caption)}</p>` : ""}
    <div class="match-list">${u14.matches
      .map((match) => {
        const item = normalizeFixture(match, "МЛБЛ U14");
        if (!isUpcomingFixture(item) && item.scored) return renderPlayedMatch(item);
        const venueExtra = item.arena ? upcomingVenueAddressHtml(item.arena) : "";
        return `<article class="match-row">
        <div class="match-row-main">
          <h3>${matchTitleHtml(match.title, "МЛБЛ U14")}</h3>
          <p>${esc(fixtureWhen(item, false))}${item.time ? `, ${esc(item.time)}` : ""}</p>
          ${venueExtra}
          ${gameStreamLinkHtml(item)}
        </div>
        ${match.status ? `<span class="status">${esc(match.status)}</span>` : ""}
      </article>`;
      })
      .join("")}</div>
  </section>`
      : "";
  return `<section class="block" id="season">
    <h2>${esc(heading("season"))}</h2>
    <p class="caption">${esc(block.caption)}</p>
    <div class="match-list">${matches}</div>
    ${u14Block}
    ${block.plaque ? `<p class="plaque">${esc(block.plaque)}</p>` : ""}
    ${objectTable(block.standings.columns, block.standings.rows, "standings")}
  </section>`;
}

function renderStats() {
  const block = data.tournamentStats;
  return `<section class="block" id="stats">
    <h2>${esc(heading("stats"))}</h2>
    <p class="caption">${esc(block.caption)}</p>
    <div class="only-phone">${renderSeasonCards()}</div>
    ${objectTable(block.averageColumns, block.seasons, "only-desk")}
    ${objectTable(block.shootingColumns, block.seasons, "only-desk")}
    ${paragraphs(block.paragraphs)}
  </section>`;
}

function renderGamesSection() {
  return `<section class="block" id="games">
    <h2>Архив игр</h2>
    <p class="caption">Прошлые и текущие турниры. На телефоне матч раскрывается по нажатию.</p>
    <div id="game-panel"></div>
  </section>`;
}

function loggedOpponent(name) {
  const needle = normOppName(name);
  if (!needle) return false;
  return data.gameLogs.tournaments.some((tournament) =>
    isCurrentTournament(tournament) && tournament.rows.some((row) => {
      const opponent = normOppName(row.opponent);
      return opponent && (needle.includes(opponent) || opponent.includes(needle));
    })
  );
}

function compactLogCard(tournament, row) {
  const title = [row.date ? esc(row.date) : "", row.opponent ? oppButton(row.opponent, tourLabel(tournament)) : ""].filter(Boolean).join(" · ");
  const points = row.points == null ? "" : formatCell(row.points, false);
  const bits = [];
  if (row.minutes) bits.push(`${row.minutes} мин`);
  if (row.rebounds != null) bits.push(`${formatPlain(row.rebounds)} подб.`);
  if (row.assists != null) bits.push(`${formatPlain(row.assists)} пер.`);
  if (row.turnovers != null) bits.push(`${formatPlain(row.turnovers)} потер.`);
  const review = row.aiReview ? `<p class="game-review">${esc(row.aiReview)}</p>` : "";
  const mvp = isMvpMatch(row) ? ` ${mvpBadgeHtml()}` : "";
  return `<details class="game-card"><summary><span>${title}${mvp}</span><b>${points}</b></summary><p class="game-score">${scoreHtml(row.score)}</p><p class="caption">${esc(bits.join(" · "))}${tournament.label ? ` · ${esc(tournament.label)}` : ""}</p>${gameEfficiencyStrip(row)}${review}</details>`;
}

function renderCurrentSeason() {
  const seasons = data.tournamentStats.seasons.filter(isSeason2627);
  if (!seasons.length) return "";
  return `<section class="block" id="stats">
    <h2>Сезон 2026/27</h2>
    <p class="caption">Средние по двум турнирам: Первенство Москвы и МЛБЛ U14.</p>
    ${renderSeasonCards(seasons)}
  </section>`;
}

function renderCurrentGamesSection() {
  const cards = [];
  data.gameLogs.tournaments.forEach((tournament) => {
    if (!isCurrentTournament(tournament)) return;
    tournament.rows.forEach((row, index) => {
      cards.push({ stamp: gameStamp(tournament, row, index), html: compactLogCard(tournament, row) });
    });
  });
  ((data.season && data.season.matches) || []).forEach((match) => {
    const status = String(match.status || "");
    if (!(/протокол/i.test(status) && /нет/i.test(status))) return;
    const title = String(match.title || "");
    if (loggedOpponent(title)) return;
    const review = match.aiReview ? `<p class="game-review">${esc(match.aiReview)}</p>` : "";
    const plain = match.aiMama ? `<p class="plus"><span>Простыми словами.</span> ${esc(match.aiMama)}</p>` : "";
    cards.push({
      stamp: russianDateStamp(match.detail) || russianDateStamp(match.title) || 0,
      html: `<article class="game-card game-card--open"><h3>${esc(title)}</h3><p>${esc(match.detail || "")}</p><p class="caption">${esc(status)}</p>${review}${plain}</article>`,
    });
  });
  cards.sort((a, b) => b.stamp - a.stamp);
  const limit = 6;
  const visible = cards.slice(0, limit).map((item) => item.html).join("");
  const hidden = cards.slice(limit);
  const more = hidden.length
    ? `<p class="more-row"><button type="button" class="quiet-button" id="show-season-games" data-count="${hidden.length}">Показать все игры сезона (${hidden.length})</button></p><div id="all-season-games" hidden>${hidden.map((item) => item.html).join("")}</div>`
    : "";
  const body = cards.length ? `<div class="game-cards is-open">${visible}</div>${more}` : `<p class="caption">В сезоне 2026/27 пока нет игр в журнале.</p>`;
  return `<section class="block" id="games">
    <h2>Игры сезона 2026/27</h2>
    <p class="caption">Первенство Москвы и МЛБЛ U14. Прошлые сезоны — в «Карьере».</p>
    ${body}
  </section>`;
}

function renderTrendSection() {
  const block = data.trend;
  return `<section class="block" id="trend">
    <h2>Динамика</h2>
    <p class="caption">${esc(block.caption)}</p>
    <div id="trend-panel"></div>
  </section>`;
}

function renderNotes() {
  const block = data.notes;
  const list = (items) => items.map((item) => `<li>${esc(item)}</li>`).join("");
  return `<section class="block" id="notes">
    <h2>${esc(heading("notes"))}</h2>
    <div class="split">
      <section class="panel good">
        <h3>${esc(block.prosHeading)}</h3>
        <ul>${list(block.pros)}</ul>
      </section>
      <section class="panel work">
        <h3>${esc(block.consHeading)}</h3>
        <ul>${list(block.cons)}</ul>
      </section>
    </div>
    <aside class="callout">
      <p class="callout-lead">${esc(block.conclusionLead)}</p>
      <p>${esc(block.conclusion)}</p>
    </aside>
  </section>`;
}

function renderSources() {
  const cards = data.sources.links
    .map((link) => {
      const href = safeUrl(link.href);
      const body = `<strong>${esc(link.title)}</strong><span>${esc(link.site)}</span>${link.note ? `<small>${esc(link.note)}</small>` : ""}`;
      if (!href) return `<div class="source-card">${body}</div>`;
      return `<a class="source-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
    })
    .join("");
  return `<details class="fold" id="sources"><summary>Источники</summary><div class="sources">${cards}</div></details>`;
}

function renderGamePanel(restoreFocus) {
  const tournament =
    data.gameLogs.tournaments.find((item) => item.id === state.game) ||
    data.gameLogs.tournaments[0];
  state.game = tournament.id;
  document.getElementById("game-panel").innerHTML = `${segmented(
    data.gameLogs.tournaments,
    state.game,
    "game",
    "Турнир"
  )}${tournament.blurb ? `<p class="caption">${esc(tournament.blurb)}</p>` : ""}${pointsChart(tournament)}${gameCards(tournament)}${objectTable(tournament.columns, tournament.rows, "only-desk")}`;
  if (restoreFocus) {
    const button = document.querySelector(`[data-game="${CSS.escape(state.game)}"]`);
    if (button) button.focus();
  }
}

function renderTrendPanel(restoreFocus) {
  const view = data.trend.views.find((item) => item.id === state.trend) || data.trend.views[0];
  state.trend = view.id;
  document.getElementById("trend-panel").innerHTML = `${segmented(
    data.trend.views,
    state.trend,
    "trend",
    "Показатель"
  )}${view.hint ? `<p class="caption">${esc(view.hint)}</p>` : ""}${groupedChart(view)}`;
  if (restoreFocus) {
    const button = document.querySelector(`[data-trend="${CSS.escape(state.trend)}"]`);
    if (button) button.focus();
  }
}

function render() {
  const savedView = keepView ? captureView() : null;
  keepView = false;
  clearLoadState(document.getElementById("load-state"));
  const page = document.body.dataset.page;
  const titles = {
    career: `${data.player.name} — карьера`,
    development: "Костя — твой план",
    mama: `${data.player.name} — для мамы`,
    team: `${data.player.team} — команда`,
  };
  document.title = titles[page] || `${data.player.name} — профиль`;
  renderNav();
  if (page === "career") {
    renderCareerPage();
  } else if (page === "development") {
    renderDevelopmentPage();
  } else if (page === "mama") {
    renderMamaPage();
  } else if (page === "team") {
    renderTeamPage();
    bindPlaceCharts();
  } else {
    document.getElementById("app").innerHTML = [
      renderHero(),
      renderUpcomingBlock({ limit: 4, chipsInteractive: true }),
      renderLast(),
      renderCurrentSeason(),
      renderCurrentGamesSection(),
      renderTrendSection(),
      `<p class="cross-link"><a href="mama.html">Простым языком — на вкладке «Для мамы»</a></p>`,
      renderGlossary(),
      renderSources(),
    ].join("");
    document.getElementById("load-state").hidden = true;
    document.getElementById("app").hidden = false;
    renderTrendPanel(false);
  }
  document.getElementById("load-state").hidden = true;
  document.getElementById("app").hidden = false;
  if (page === "career" && document.getElementById("game-panel")) renderGamePanel(false);
  animateIn();
  try {
    renderNotify();
  } catch (error) {}
  syncChrome();
  if (savedView) restoreView(savedView);
  else scrollToHash();
  paintSyncStatus();
}

const REVEAL =
  ".block, .ticker, .kpi, .season-card, .timeline-season, .meter-block, .review, .news-card, .fact, .bio-strip li, .match-row, .source-card, .panel, .dev-snapshot, .dev-priority, .dev-phase";
const COUNT = ".kpi b, .shield strong, .season-card strong, .tour-card strong, .hero-stat b";
let revealer = null;

function motionOk() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function countUp(el) {
  if (el.dataset.counted) return;
  const final = el.textContent.trim();
  const match = final.match(/^(\d+)(?:,(\d+))?$/);
  if (!match) return;
  el.dataset.counted = "1";
  const decimals = match[2] ? match[2].length : 0;
  const target = Number(match[1] + (match[2] ? `.${match[2]}` : ""));
  const started = performance.now();
  const duration = 700;
  const frame = (now) => {
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = t < 1 ? (target * eased).toFixed(decimals).replace(".", ",") : final;
    if (t < 1) requestAnimationFrame(frame);
    else el.classList.add("is-landed");
  };
  el.textContent = (0).toFixed(decimals).replace(".", ",");
  requestAnimationFrame(frame);
}

function animateIn() {}

function phoneLayout() {
  return window.matchMedia("(max-width: 720px)").matches;
}

function syncChrome() {
  const toTop = document.getElementById("to-top");
  const y = window.scrollY;
  if (toTop) {
    const scrolled = y > window.innerHeight * 0.85;
    const scrollingUp = y < state.lastY - 4;
    toTop.hidden = !(scrolled && scrollingUp);
  }
  state.lastY = y;
}

function updateActiveNav() {
  if (!data || document.body.dataset.page !== "profile") return;
  const header = document.querySelector(".topbar");
  const nav = document.getElementById("nav");
  const headerH = header && !header.classList.contains("is-hidden") ? header.offsetHeight : 0;
  const navH = nav && nav.classList.contains("is-shown") ? nav.offsetHeight : 0;
  const offset = headerH + navH + 8;
  let current = data.nav[0].id;
  data.nav.forEach((item) => {
    const section = document.getElementById(item.id);
    if (section && section.getBoundingClientRect().top <= offset) current = item.id;
  });
  document.querySelectorAll("#nav a").forEach((link) => {
    link.classList.toggle("active", link.getAttribute("href") === `#${current}`);
  });
  if (current !== state.section && nav) {
    state.section = current;
    const link = nav.querySelector("a.active");
    if (link) {
      const left = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      nav.scrollTo({ left: Math.max(0, left), behavior: reduce ? "auto" : "smooth" });
    }
  }
}

function scrollToHash() {
  const hash = location.hash;
  if (!hash || hash.length > 40) return;
  let id = "";
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch (error) {
    return;
  }
  if (!/^[a-z0-9-]+$/i.test(id)) return;
  const node = document.getElementById(id);
  if (node) node.scrollIntoView();
}

function closeTerm() {
  const pop = document.getElementById("term-pop");
  if (pop) pop.hidden = true;
  document.querySelectorAll(".term[aria-expanded='true']").forEach((node) => node.setAttribute("aria-expanded", "false"));
}

function openTerm(node) {
  let pop = document.getElementById("term-pop");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "term-pop";
    pop.className = "term-pop";
    pop.setAttribute("role", "tooltip");
    document.body.appendChild(pop);
  }
  closeTerm();
  pop.textContent = node.getAttribute("data-term") || "";
  pop.hidden = false;
  node.setAttribute("aria-expanded", "true");
  const rect = node.getBoundingClientRect();
  const width = Math.min(280, window.innerWidth - 24);
  pop.style.width = `${width}px`;
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
  const popHeight = pop.offsetHeight || 72;
  let top = rect.bottom + 8;
  if (top + popHeight > window.innerHeight - 8) top = Math.max(8, rect.top - popHeight - 8);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

document.addEventListener(
  "click",
  (event) => {
    const opp = event.target.closest("[data-opp]");
    if (!opp) return;
    event.preventDefault();
    event.stopPropagation();
    openOpponent(opp.getAttribute("data-opp") || "", opp.getAttribute("data-tour") || "");
  },
  true
);

document.addEventListener("click", (event) => {
  const syncButton = event.target.closest("[data-sync]");
  if (syncButton) {
    event.preventDefault();
    onSyncClick(syncButton.getAttribute("data-sync"));
    return;
  }
  const devVideoBtn = event.target.closest(".dev-video-btn");
  if (devVideoBtn) {
    event.preventDefault();
    onDevVideoToggle(devVideoBtn);
    return;
  }
  const editBody = event.target.closest("[data-edit-body]");
  if (editBody) {
    event.preventDefault();
    openBodySheet();
    return;
  }
  const termNode = event.target.closest(".term");
  if (termNode) {
    event.preventDefault();
    if (termNode.getAttribute("aria-expanded") === "true") closeTerm();
    else openTerm(termNode);
    return;
  }
  if (!event.target.closest("#term-pop")) closeTerm();
  const fold = event.target.closest("[data-fold]");
  if (fold) {
    const text = fold.parentElement.querySelector(".game-review");
    if (text) text.hidden = !text.hidden;
    return;
  }
  if (event.target.closest("#show-all-games")) {
    const box = document.getElementById("all-mama-games");
    const button = document.getElementById("show-all-games");
    if (box && button) {
      box.hidden = !box.hidden;
      const count = button.getAttribute("data-count") || "";
      button.textContent = box.hidden ? `Показать прошлые игры (${count})` : "Скрыть прошлые игры";
    }
    return;
  }
  if (event.target.closest("#show-season-games")) {
    const box = document.getElementById("all-season-games");
    const button = document.getElementById("show-season-games");
    if (box && button) {
      box.hidden = !box.hidden;
      const count = button.getAttribute("data-count") || "";
      button.textContent = box.hidden ? `Показать все игры сезона (${count})` : "Скрыть остальные игры сезона";
    }
    return;
  }
  if (event.target.closest("#show-played")) {
    const box = document.getElementById("all-played");
    const button = document.getElementById("show-played");
    if (box && button) {
      box.hidden = !box.hidden;
      const count = button.getAttribute("data-count") || "";
      button.textContent = box.hidden ? `Показать ещё (${count})` : "Скрыть остальные матчи";
    }
    return;
  }
  if (event.target.closest("#news-more")) {
    state.newsShown = (state.newsShown || 5) + 5;
    renderNewsPanel(false);
    return;
  }
  const bar = event.target.closest("[data-bar]");
  if (bar) {
    showBar(Number(bar.getAttribute("data-bar")));
    return;
  }
  const gameButton = event.target.closest("[data-game]");
  if (gameButton) {
    state.game = gameButton.getAttribute("data-game");
    renderGamePanel(true);
    return;
  }
  const trendButton = event.target.closest("[data-trend]");
  if (trendButton) {
    state.trend = trendButton.getAttribute("data-trend");
    renderTrendPanel(true);
    return;
  }
  const newsButton = event.target.closest("[data-news]");
  if (newsButton) {
    state.news = newsButton.getAttribute("data-news");
    state.newsShown = 5;
    renderNewsPanel(true);
  }
});

document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse" || !event.target.closest) return;
  const bar = event.target.closest("[data-bar]");
  if (bar) showBar(Number(bar.getAttribute("data-bar")));
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeSheets();
    closeTerm();
  }
  const termNode = event.target.closest && event.target.closest(".term");
  if (termNode && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    if (termNode.getAttribute("aria-expanded") === "true") closeTerm();
    else openTerm(termNode);
  }
});

document.addEventListener("scroll", syncChrome, { passive: true });

const toTop = document.getElementById("to-top");
if (toTop) {
  toTop.addEventListener("click", () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });
}

let resizeTimer = 0;
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (!data || window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    if (document.getElementById("game-panel")) renderGamePanel(false);
    if (document.getElementById("trend-panel")) renderTrendPanel(false);
  }, 150);
});

const ONESIGNAL_APP_ID = "7a9c32d2-ee00-46aa-9cfd-009842e4dab4";
const notifySdk = { ready: null, state: "idle", detail: "" };
const NOTIFY_HINT_KEY = "kostya-notify-known";
const NOTIFY_FLASH_MS = 2400;
let notifyFlashUntil = 0;
const TAG_GAMES = "Игры";
const TAG_NEWS = "Новости команды";

function rememberNotifyEnabled(enabled) {
  try {
    sessionStorage.setItem(NOTIFY_HINT_KEY, enabled ? "1" : "0");
  } catch (error) {}
}

function rememberedNotifyEnabled() {
  try {
    return sessionStorage.getItem(NOTIFY_HINT_KEY) === "1";
  } catch (error) {
    return false;
  }
}

function notifyPermissionGranted() {
  try {
    return typeof Notification !== "undefined" && Notification.permission === "granted";
  } catch (error) {
    return false;
  }
}

function notificationsActive(OneSignal) {
  return pushOptedIn(OneSignal) && notifyPermissionGranted();
}

function notifySdkKnown() {
  return notifySdk.state === "ready" || notifySdk.state === "error" || notifySdk.state === "timeout";
}

function workerTarget() {
  const path = location.pathname;
  const marker = "/kostya-baske";
  const at = path.indexOf(marker);
  const scope =
    at >= 0 ? `${path.slice(0, at + marker.length)}/` : path.slice(0, path.lastIndexOf("/") + 1) || "/";
  const scopeNorm = scope.startsWith("/") ? scope : `/${scope}`;
  const rootPrefix = scopeNorm.replace(/^\//, "").replace(/\/$/, "");
  const serviceWorkerPath = rootPrefix ? `${rootPrefix}/sw.js` : "sw.js";
  return { scope: scopeNorm, serviceWorkerPath };
}

function siteBase() {
  const { scope } = workerTarget();
  return new URL(scope, location.origin).href;
}

function dataUrl(name) {
  return new URL(name, siteBase()).href;
}

function clearLoadState(status) {
  if (!status) return;
  status.hidden = true;
  status.classList.remove("error");
  status.textContent = "";
}

function loadErrorMessage(error) {
  if (location.protocol === "file:") {
    return "Не удалось загрузить data.json. Откройте страницу через локальный сервер или GitHub Pages, не как файл с диска.";
  }
  return "Не удалось загрузить данные с сайта. Проверьте интернет и обновите страницу (кнопка «Обновить» в плашке или Ctrl+F5).";
}

const LIVE_DATA_BASE = "https://workjobdub-del.github.io/kostya-baske/";

async function loadJson(name, attempts = 3) {
  const urls = [dataUrl(name)];
  if (location.protocol === "file:" && !urls[0].startsWith(LIVE_DATA_BASE)) {
    urls.push(new URL(name, LIVE_DATA_BASE).href);
  }
  let lastError = null;
  for (const url of urls) {
    for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const type = (response.headers.get("content-type") || "").toLowerCase();
      if (type && !type.includes("json") && !type.includes("text/plain")) {
        throw new Error(`unexpected type ${type}`);
      }
      const text = await response.text();
      return JSON.parse(text);
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await new Promise((resolve) => window.setTimeout(resolve, 300));
    }
    }
  }
  throw lastError;
}

function pushOptedIn(OneSignal) {
  try {
    return Boolean(OneSignal && OneSignal.User && OneSignal.User.PushSubscription && OneSignal.User.PushSubscription.optedIn);
  } catch (error) {
    return false;
  }
}

function applyNotifyTags(box, tags) {
  const tagMap = tags && typeof tags === "object" ? tags : {};
  const games = box.querySelector("[data-tag='games']");
  const news = box.querySelector("[data-tag='news']");
  const hasOurTags = Object.prototype.hasOwnProperty.call(tagMap, TAG_GAMES)
    || Object.prototype.hasOwnProperty.call(tagMap, TAG_NEWS);
  if (!hasOurTags) {
    if (games) games.checked = true;
    void saveNotifyTagsWithRetry().catch(() => {});
    return;
  }
  if (games && Object.prototype.hasOwnProperty.call(tagMap, TAG_GAMES)) {
    games.checked = tagMap[TAG_GAMES] === "1";
  }
  if (news && Object.prototype.hasOwnProperty.call(tagMap, TAG_NEWS)) {
    news.checked = tagMap[TAG_NEWS] === "1";
  }
}

function renderNotifySheet() {
  const box = document.getElementById("notify-sheet");
  if (!box) return;
  const OneSignal = window.oneSignal;
  const active = notifySdkKnown() ? notificationsActive(OneSignal) : pushOptedIn(OneSignal) && rememberedNotifyEnabled();
  if (!active) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.hidden = false;
  const gamesOn = box.querySelector("[data-tag='games']");
  const newsOn = box.querySelector("[data-tag='news']");
  const keepGames = gamesOn ? gamesOn.checked : true;
  const keepNews = newsOn ? newsOn.checked : false;
  box.innerHTML = `<h2>Уведомления</h2>
    <p>Игры приходят сразу, новости команды — если отметить вторую галочку.</p>
    <div class="notify-options">
      <label><input type="checkbox" data-tag="games" ${keepGames ? "checked" : ""}> Игры</label>
      <label><input type="checkbox" data-tag="news" ${keepNews ? "checked" : ""}> Новости команды</label>
    </div>
    <div class="notify-actions">
      <button type="button" class="is-off" data-notify="off">Выключить уведомления</button>
    </div>
    <p class="notify-note" data-notify-note hidden></p>`;
  if (OneSignal) {
    let tags = null;
    try {
      tags = OneSignal.User.getTags();
    } catch (error) {
      tags = null;
    }
    Promise.resolve(tags)
      .then((resolved) => {
        if (!box.isConnected) return;
        applyNotifyTags(box, resolved);
      })
      .catch(() => {});
  }
}

function renderNotifyHero() {
  const box = document.getElementById("notify-hero");
  if (!box || document.body.dataset.page !== "profile") return;
  const OneSignal = window.oneSignal;
  const known = notifySdkKnown();
  const active = known ? notificationsActive(OneSignal) : false;
  const remembered = rememberedNotifyEnabled();
  const flashing = notifyFlashUntil > Date.now();
  if (known) rememberNotifyEnabled(active);

  if (!known && remembered) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }

  if (active && !flashing) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }

  if (flashing) {
    box.hidden = false;
    box.innerHTML = `<p class="notify-flash" role="status">Уведомления включены</p>`;
    return;
  }

  box.hidden = false;
  box.innerHTML = `<p class="notify-hero-lead">Сообщения о матчах и новостях команды — по желанию.</p>
    <div class="notify-actions">
      <button type="button" class="is-on" data-notify="on">Включить уведомления</button>
    </div>
    <p class="notify-note" data-notify-note hidden></p>`;
}

function syncNotifySheetHint() {
  const hint = document.querySelector(".notify-sheet-hint");
  if (!hint) return;
  const OneSignal = window.oneSignal;
  const active = notifySdkKnown()
    ? notificationsActive(OneSignal)
    : rememberedNotifyEnabled();
  hint.hidden = active;
}

function renderNotify() {
  ensureSheets();
  renderNotifySheet();
  renderNotifyHero();
  syncNotifySheetHint();
}

function flashNotifyEnabled() {
  notifyFlashUntil = Date.now() + NOTIFY_FLASH_MS;
  renderNotifyHero();
  window.setTimeout(() => {
    if (notifyFlashUntil <= Date.now()) {
      notifyFlashUntil = 0;
      renderNotifyHero();
    }
  }, NOTIFY_FLASH_MS + 80);
}

async function saveNotifyTags() {
  const OneSignal = window.oneSignal;
  const box = document.getElementById("notify-sheet");
  if (!OneSignal || !box || box.hidden) return;
  const games = box.querySelector("[data-tag='games']").checked;
  const news = box.querySelector("[data-tag='news']").checked;
  if (games) await Promise.resolve(OneSignal.User.addTag(TAG_GAMES, "1"));
  else await Promise.resolve(OneSignal.User.removeTag(TAG_GAMES));
  if (news) await Promise.resolve(OneSignal.User.addTag(TAG_NEWS, "1"));
  else await Promise.resolve(OneSignal.User.removeTag(TAG_NEWS));
}

async function saveNotifyTagsWithRetry() {
  try {
    await saveNotifyTags();
  } catch (firstError) {
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    await saveNotifyTags();
  }
}

function waitForOptedIn(OneSignal, timeoutMs = 5000) {
  const sub = OneSignal.User.PushSubscription;
  if (sub.optedIn) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      sub.removeEventListener("change", onChange);
      window.clearInterval(poll);
      window.clearTimeout(timer);
      resolve(value);
    };
    const onChange = () => {
      if (sub.optedIn) finish(true);
    };
    sub.addEventListener("change", onChange);
    const started = Date.now();
    const poll = window.setInterval(() => {
      if (sub.optedIn) finish(true);
      else if (Date.now() - started >= timeoutMs) finish(false);
    }, 200);
    const timer = window.setTimeout(() => finish(Boolean(sub.optedIn)), timeoutMs);
  });
}

async function enableNotifications(OneSignal) {
  notifyNote("");
  try {
    await OneSignal.User.PushSubscription.optIn();
  } catch (error) {
    renderNotify();
    if (!OneSignal.User.PushSubscription.optedIn) {
      notifyNote("Не удалось включить уведомления.");
    }
    return;
  }
  const opted = await waitForOptedIn(OneSignal);
  if (!opted || !notificationsActive(OneSignal)) {
    renderNotify();
    notifyNote("Браузер не разрешил уведомления. Включите их в настройках сайта.");
    return;
  }
  rememberNotifyEnabled(true);
  try {
    await saveNotifyTagsWithRetry();
  } catch (error) {
    notifyNote(
      "Уведомления включены, но темы не сохранились. Переключите галочки «Игры» / «Новости» в настройках."
    );
  }
  flashNotifyEnabled();
  renderNotify();
}

function notifyNote(text) {
  const note =
    document.querySelector("#notify-hero [data-notify-note]") ||
    document.querySelector("#notify-sheet [data-notify-note]");
  if (!note) return;
  note.hidden = !text;
  note.textContent = text || "";
}

document.addEventListener("change", (event) => {
  const input = event.target.closest("[data-tag]");
  if (!input || !pushOptedIn(window.oneSignal)) return;
  saveNotifyTags().catch(() => notifyNote("Не удалось сохранить выбор тем."));
});

function notifyUnavailableHint() {
  if (notifySdk.state === "loading") {
    return "Подключаем уведомления — подождите пару секунд и нажмите снова.";
  }
  if (notifySdk.detail) return notifySdk.detail;
  return "Не удалось подключить уведомления. Обновите страницу или закройте и откройте приложение снова.";
}

async function oneSignalClient() {
  if (window.oneSignal) return window.oneSignal;
  if (notifySdk.ready) {
    await Promise.race([notifySdk.ready, new Promise((resolve) => window.setTimeout(resolve, 12000))]);
  }
  return window.oneSignal || null;
}

document.addEventListener("click", (event) => {
  const jump = event.target.closest("[data-fixture-jump]");
  if (jump) {
    const id = jump.getAttribute("data-fixture-jump");
    const target = id && document.getElementById(id);
    if (target) {
      event.preventDefault();
      target.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "start" });
      target.classList.remove("is-scroll-target");
      void target.offsetWidth;
      target.classList.add("is-scroll-target");
      window.setTimeout(() => target.classList.remove("is-scroll-target"), 2200);
    }
    return;
  }
  const button = event.target.closest("[data-notify]");
  if (!button) return;
  void (async () => {
    if (button.disabled) return;
    const action = button.getAttribute("data-notify");
    button.disabled = true;
    const OneSignal = await oneSignalClient();
    button.disabled = false;
    if (!OneSignal) {
      notifyNote(notifyUnavailableHint());
      return;
    }
    if (action === "off") {
      try {
        await Promise.resolve(OneSignal.User.PushSubscription.optOut());
        rememberNotifyEnabled(false);
        notifyFlashUntil = 0;
        renderNotify();
      } catch (error) {
        notifyNote("Не удалось выключить.");
      }
      return;
    }
    void enableNotifications(OneSignal);
  })();
});

function genuineWaiting(reg) {
  const waiting = reg && reg.waiting;
  if (!waiting || !navigator.serviceWorker.controller) return null;
  const active = reg.active && reg.active.scriptURL;
  if (active && active.includes("appId=") && !waiting.scriptURL.includes("appId=")) return null;
  return waiting;
}

function showUpdateBanner(reg) {
  if (document.getElementById("update-banner") || !genuineWaiting(reg)) return;
  const bar = document.createElement("div");
  bar.id = "update-banner";
  bar.className = "update-banner";
  bar.setAttribute("role", "status");
  bar.innerHTML = `<p>Доступно обновление</p><button type="button">Обновить</button>`;
  bar.querySelector("button").addEventListener("click", () => {
    const waiting = genuineWaiting(reg) || reg.waiting;
    if (!waiting) {
      bar.remove();
      return;
    }
    let done = false;
    const reloadOnce = () => {
      if (done) return;
      done = true;
      const token = waiting.scriptURL;
      if (sessionStorage.getItem("kostya-sw-reload") === token) return;
      sessionStorage.setItem("kostya-sw-reload", token);
      location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", reloadOnce, { once: true });
    waiting.postMessage({ type: "SKIP_WAITING" });
    window.setTimeout(reloadOnce, 1200);
  });
  document.body.appendChild(bar);
}

async function attachUpdateWatch() {
  if (!("serviceWorker" in navigator) || window.__kostyaSwWatch) return;
  const scopeUrl = new URL(workerTarget().scope, location.origin).href;
  let reg = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    reg = await navigator.serviceWorker.getRegistration(scopeUrl);
    if (reg) break;
    await new Promise((resolve) => window.setTimeout(resolve, 200));
  }
  if (!reg) return;
  window.__kostyaSwWatch = true;
  const arm = () => showUpdateBanner(reg);
  arm();
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed") arm();
    });
  });
  if (!navigator.serviceWorker.controller) {
    const worker = reg.installing || reg.waiting;
    if (worker) {
      const kick = () => {
        if (worker.state === "installed") worker.postMessage({ type: "SKIP_WAITING" });
      };
      worker.addEventListener("statechange", kick);
      kick();
    }
  }
}

function setupNotifications() {
  attachServiceWorkerReload();
  if (!window.OneSignalDeferred) window.OneSignalDeferred = [];
  if (notifySdk.ready) return notifySdk.ready;
  notifySdk.state = "loading";
  notifySdk.ready = new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (!window.oneSignal && notifySdk.state === "loading") {
        notifySdk.state = "timeout";
        notifySdk.detail =
          "Сервис уведомлений долго не отвечает. Проверьте интернет, обновите страницу или перезапустите приложение.";
      }
      resolve();
    };
    if (typeof window.OneSignal === "undefined") {
      const sdkScript = document.querySelector('script[src*="OneSignalSDK.page.js"]');
      if (!sdkScript) {
        notifySdk.state = "error";
        notifySdk.detail = "Модуль уведомлений не загрузился. Обновите страницу.";
        finish();
        return;
      }
    }
    window.OneSignalDeferred.push(async (OneSignal) => {
      const target = workerTarget();
      try {
        await OneSignal.init({
          appId: ONESIGNAL_APP_ID,
          serviceWorkerPath: target.serviceWorkerPath,
          serviceWorkerParam: { scope: target.scope },
          notifyButton: { enable: false },
          welcomeNotification: { disable: true },
          promptOptions: { slidedown: { prompts: [{ type: "push", autoPrompt: false }] } },
        });
        window.oneSignal = OneSignal;
        notifySdk.state = "ready";
        notifySdk.detail = "";
        OneSignal.User.PushSubscription.addEventListener("change", () => {
          rememberNotifyEnabled(notificationsActive(OneSignal));
          renderNotify();
        });
      } catch (error) {
        window.oneSignal = null;
        notifySdk.state = "error";
        notifySdk.detail =
          "Не удалось запустить уведомления. Обновите страницу; если не поможет — в Chrome: «Настройки сайта» → «Очистить данные».";
      }
      try {
        await attachUpdateWatch();
      } catch (error) {}
      renderNotify();
      finish();
    });
    window.setTimeout(finish, 12000);
  });
  return notifySdk.ready;
}

function tabPageIdFromPath() {
  const page = document.body.dataset.page;
  if (page) {
    const hit = TAB_PAGES.find((item) => item.id === page);
    if (hit) return hit.id;
  }
  const scope = workerTarget().scope.replace(/\/+$/, "");
  let path = location.pathname.replace(/\/+$/, "") || "/";
  if (scope && path.startsWith(scope)) {
    path = path.slice(scope.length) || "/";
  }
  const leaf = path === "/" ? "" : path.split("/").pop() || "";
  const file = (leaf || "index.html").toLowerCase();
  const map = {
    "": "profile",
    index: "profile",
    "index.html": "profile",
    career: "career",
    "career.html": "career",
    team: "team",
    "team.html": "team",
    mama: "mama",
    "mama.html": "mama",
    development: "development",
    "development.html": "development",
  };
  return map[file] || map[file.replace(/\.html$/, "")] || "profile";
}

function currentTabIndex() {
  const id = tabPageIdFromPath();
  const index = TAB_PAGES.findIndex((item) => item.id === id);
  return index >= 0 ? index : 0;
}

function tabPageHref(filename) {
  return new URL(filename, siteBase()).href;
}

function tabSwipeReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isSwipeLayoutRoot(el) {
  if (!el) return true;
  if (el.id === "content") return true;
  return TAB_SWIPE_ROOT_TAGS.has(el.tagName);
}

function isExplicitNoSwipe(el) {
  if (!(el instanceof Element)) return false;
  if (el.matches("input, select, textarea, canvas")) return true;
  if (el.hasAttribute("data-noswipe")) return true;
  if (el.closest(TAB_SWIPE_EXPLICIT)) return true;
  if (el.tagName === "SVG" && (el.closest("#trend-panel") || el.classList.contains("points"))) return true;
  return false;
}

function horizontalScrollerBlocks(el, dx) {
  const style = window.getComputedStyle(el);
  const ox = style.overflowX;
  if (!(ox === "auto" || ox === "scroll" || ox === "overlay")) return false;
  if (el.scrollWidth <= el.clientWidth + 4) return false;
  const max = el.scrollWidth - el.clientWidth;
  if (dx < 0) return el.scrollLeft > 2;
  if (dx > 0) return el.scrollLeft < max - 2;
  return true;
}

function isNoSwipeTarget(node, dx) {
  let el = node instanceof Element ? node : null;
  while (el) {
    if (isSwipeLayoutRoot(el)) break;
    if (isExplicitNoSwipe(el)) return true;
    if (horizontalScrollerBlocks(el, dx)) return true;
    el = el.parentElement;
  }
  return false;
}

function tabSwipeGestureOk(dx, dy, dt) {
  if (dt > TAB_SWIPE_MAX_MS) return false;
  if (Math.abs(dx) < TAB_SWIPE_MIN_DX) return false;
  if (Math.abs(dx) < TAB_SWIPE_SLOPE * Math.abs(dy)) return false;
  return true;
}

let tabSwipeNavigating = false;

function navigateTabSwipe(direction) {
  if (tabSwipeNavigating) return;
  const index = currentTabIndex();
  const nextIndex = direction === "next" ? index + 1 : index - 1;
  if (nextIndex < 0 || nextIndex >= TAB_PAGES.length) return;
  tabSwipeNavigating = true;
  const enter = direction === "next" ? "from-right" : "from-left";
  try {
    sessionStorage.setItem("tabSwipeEnter", enter);
  } catch (error) {}
  const reduced = tabSwipeReducedMotion();
  const content = document.getElementById("content");
  if (content && !reduced) {
    content.classList.add(direction === "next" ? "page-exit-to-left" : "page-exit-to-right");
  }
  const target = tabPageHref(TAB_PAGES[nextIndex].href);
  const go = () => {
    location.href = target;
  };
  if (reduced || !content) go();
  else window.setTimeout(go, TAB_SWIPE_ANIM_MS);
}

function applyTabSwipeEnter() {
  let enter = "";
  try {
    enter = sessionStorage.getItem("tabSwipeEnter") || "";
    sessionStorage.removeItem("tabSwipeEnter");
  } catch (error) {
    return;
  }
  if (!enter || tabSwipeReducedMotion()) return;
  const content = document.getElementById("content");
  if (!content) return;
  content.classList.add(enter === "from-right" ? "page-enter-from-right" : "page-enter-from-left");
  requestAnimationFrame(() => {
    content.classList.add("page-enter-active");
  });
  const clear = () => {
    content.classList.remove("page-enter-from-right", "page-enter-from-left", "page-enter-active");
  };
  content.addEventListener("animationend", clear, { once: true });
  window.setTimeout(clear, TAB_SWIPE_ANIM_MS + 80);
}

function commitTabSwipe(dx, dy, dt, target) {
  if (tabSwipeNavigating || !tabSwipeGestureOk(dx, dy, dt)) return false;
  if (isNoSwipeTarget(target, dx)) return false;
  if (dx < 0) navigateTabSwipe("next");
  else navigateTabSwipe("prev");
  return true;
}

function setupTabSwipe() {
  let start = null;

  const reset = () => {
    start = null;
  };

  document.addEventListener(
    "touchstart",
    (event) => {
      if (tabSwipeNavigating || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const w = window.innerWidth;
      if (touch.clientX < TAB_SWIPE_EDGE_PX || touch.clientX > w - TAB_SWIPE_EDGE_PX) {
        reset();
        return;
      }
      if (isExplicitNoSwipe(event.target)) {
        reset();
        return;
      }
      start = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
        target: event.target,
      };
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (event) => {
      if (!start || tabSwipeNavigating || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dt = Date.now() - start.time;
      if (Math.abs(dx) < TAB_SWIPE_MOVE_COMMIT_PX) return;
      if (commitTabSwipe(dx, dy, dt, start.target)) reset();
    },
    { passive: true }
  );

  document.addEventListener(
    "touchend",
    (event) => {
      if (!start || tabSwipeNavigating) {
        reset();
        return;
      }
      const touch = event.changedTouches[0];
      if (!touch) {
        reset();
        return;
      }
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dt = Date.now() - start.time;
      const target = start.target;
      reset();
      commitTabSwipe(dx, dy, dt, target);
    },
    { passive: true }
  );

  document.addEventListener("touchcancel", reset, { passive: true });
}

function attachServiceWorkerReload() {
  if (!("serviceWorker" in navigator) || window.__kostyaSwReload) return;
  window.__kostyaSwReload = true;
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    const token = sessionStorage.getItem("kostya-sw-reload");
    if (!token) return;
    sessionStorage.removeItem("kostya-sw-reload");
    location.reload();
  });
}

let sourceData = null;
let keepView = false;
const syncState = { text: "", kind: "", busy: false };
const TOKEN_KEY = "kostya-github-token";
const BODY_KEY = "kostya-manual-body";
const GH_REPO = "workjobdub-del/kostya-baske";
const GH_WORKFLOW = "update-stats.yml";
const GH_BRANCH = "main";
const RAW_ROOT = "https://raw.githubusercontent.com/workjobdub-del/kostya-baske/main/";

function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

function validBody(height, weight) {
  return Number.isInteger(height) && Number.isInteger(weight) && height >= 120 && height <= 220 && weight >= 25 && weight <= 120;
}

function bodyStamp(record) {
  if (!record) return 0;
  const time = Date.parse(record.updatedAt || "");
  return Number.isFinite(time) ? time : 0;
}

function readToken() {
  try {
    return (localStorage.getItem(TOKEN_KEY) || "").trim();
  } catch (error) {
    return "";
  }
}

function writeToken(value) {
  localStorage.setItem(TOKEN_KEY, value);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function readLocalBody() {
  try {
    const raw = localStorage.getItem(BODY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.reset === true && typeof parsed.updatedAt === "string") return { reset: true, updatedAt: parsed.updatedAt };
    const height = Number(parsed.height);
    const weight = Number(parsed.weight);
    if (!validBody(height, weight) || typeof parsed.updatedAt !== "string") return null;
    return { height, weight, updatedAt: parsed.updatedAt };
  } catch (error) {
    return null;
  }
}

function writeLocalBody(record) {
  try {
    localStorage.setItem(BODY_KEY, JSON.stringify(record));
  } catch (error) {}
}

function clearLocalBody() {
  try {
    localStorage.removeItem(BODY_KEY);
  } catch (error) {}
}

function normalizeServerBody(manual) {
  if (!manual || typeof manual !== "object") return null;
  if (manual.reset === true && typeof manual.updatedAt === "string") return { reset: true, updatedAt: manual.updatedAt };
  const height = Number(manual.height);
  const weight = Number(manual.weight);
  if (!validBody(height, weight) || typeof manual.updatedAt !== "string") return null;
  return { height, weight, updatedAt: manual.updatedAt };
}

function chooseBody(serverManual) {
  const local = readLocalBody();
  const server = normalizeServerBody(serverManual);
  if (server && server.reset) {
    if (local && !local.reset && bodyStamp(local) > bodyStamp(server)) return local;
    writeLocalBody({ reset: true, updatedAt: server.updatedAt });
    return null;
  }
  if (server) {
    if (local && !local.reset && bodyStamp(local) > bodyStamp(server)) return local;
    writeLocalBody({ height: server.height, weight: server.weight, updatedAt: server.updatedAt });
    return { height: server.height, weight: server.weight, updatedAt: server.updatedAt };
  }
  if (local && !local.reset) return local;
  return null;
}

function bodyParagraph(height, weight) {
  const tallest = 140;
  let lead;
  if (height > tallest) lead = `Из трёх разыгрывающих он самый высокий: ${height} см при ${weight} кг.`;
  else if (height === tallest) lead = `Из трёх разыгрывающих он делит самый высокий рост: ${height} см при ${weight} кг.`;
  else lead = `Из трёх разыгрывающих он не самый высокий: ${height} см при ${weight} кг.`;
  let compared;
  if (height > 149) compared = "Это выше среднего роста команды (около 149 см).";
  else if (height < 149) compared = "Это ниже среднего роста команды (около 149 см).";
  else compared = "Это как раз средний рост команды (около 149 см).";
  return `${lead} Двое других — 139 и 140 см. ${compared} Средний вес команды около 41 кг.`;
}

function paragraphOk(text, height, weight) {
  const centimeters = Array.from(String(text || "").matchAll(/(\d+)\s*см/g)).map((item) => Number(item[1]));
  const allowed = new Set([height, 139, 140, 149]);
  if (!centimeters.includes(height) || centimeters.some((item) => !allowed.has(item))) return false;
  if (height > 140) {
    if (text.includes("не самый высокий") || !text.includes("самый высокий")) return false;
  } else if (height < 140) {
    if (!text.includes("не самый высокий")) return false;
  } else if (!text.includes("делит") || text.includes("не самый высокий")) return false;
  if (text.includes("выше среднего") && height <= 149) return false;
  if (text.includes("ниже среднего") && height >= 149) return false;
  const weights = Array.from(String(text).matchAll(/при\s+(\d+)\s*кг/g)).map((item) => Number(item[1]));
  if (weights.some((item) => item !== weight)) return false;
  return true;
}

function applyBodyOverlay(target) {
  const chosen = chooseBody(target.manualBody);
  if (!chosen) return;
  const value = `${chosen.height} см, ${chosen.weight} кг`;
  const profile = target.profile || (target.profile = { items: [], paragraphs: [] });
  const items = profile.items || (profile.items = []);
  let found = false;
  items.forEach((item) => {
    if (item.label !== "Рост и вес") return;
    item.value = value;
    found = true;
  });
  if (!found) items.push({ label: "Рост и вес", value });
  const paragraph = bodyParagraph(chosen.height, chosen.weight);
  const paragraphs = profile.paragraphs || (profile.paragraphs = []);
  const index = paragraphs.findIndex((text) => /см/.test(text) && /разыгр/i.test(text));
  if (index >= 0) {
    if (!paragraphOk(paragraphs[index], chosen.height, chosen.weight)) paragraphs[index] = paragraph;
  } else paragraphs.unshift(paragraph);
}

function adoptPack(pack) {
  sourceData = pack.data;
  data = cloneData(pack.data);
  applyBodyOverlay(data);
  if (pack.news) newsData = pack.news;
  else if (pack.news === null) newsData = null;
  const games = (data.gameLogs && data.gameLogs.tournaments) || [];
  if (!games.some((item) => item.id === state.game)) {
    const current = games.find((item) => item.id === "u14circ2627" || item.id === "mos2627");
    state.game = (current && current.id) || (data.gameLogs && data.gameLogs.defaultId);
  }
  const views = (data.trend && data.trend.views) || [];
  if (!views.some((item) => item.id === state.trend)) state.trend = data.trend.defaultId;
}

function captureView() {
  const box = document.getElementById("all-mama-games");
  return {
    y: window.scrollY,
    mamaOpen: Boolean(box && !box.hidden),
    openDetails: Array.from(document.querySelectorAll("details[open]"))
      .map((node) => ((node.querySelector("summary") || {}).textContent || "").trim())
      .filter(Boolean),
  };
}

function restoreView(saved) {
  if (!saved) return;
  if (saved.mamaOpen) {
    const box = document.getElementById("all-mama-games");
    const button = document.getElementById("show-all-games");
    if (box) box.hidden = false;
    if (button) button.textContent = "Скрыть остальные игры";
  }
  if (saved.openDetails && saved.openDetails.length) {
    document.querySelectorAll("details").forEach((node) => {
      const title = ((node.querySelector("summary") || {}).textContent || "").trim();
      if (saved.openDetails.includes(title)) node.open = true;
    });
  }
  window.scrollTo(0, saved.y || 0);
}

function rerender() {
  keepView = true;
  render();
}

function humanError(error) {
  const text = error && error.message ? String(error.message) : "";
  if (!text || /failed to fetch|networkerror|load failed|нет сети/i.test(text)) {
    return "Нет сети. Проверьте интернет и попробуйте ещё раз.";
  }
  if (/^HTTP\s+\d+/.test(text) || text.startsWith("unexpected")) {
    return "Не удалось загрузить данные. Проверьте интернет и попробуйте ещё раз.";
  }
  if (/[А-Яа-яЁё]/.test(text)) return text;
  return "Не удалось обновить данные. Попробуйте ещё раз.";
}

function setSync(text, kind) {
  syncState.text = text || "";
  syncState.kind = kind || "";
  paintSyncStatus();
}

function paintSyncStatus() {
  const node = document.querySelector("[data-sync-status]");
  if (node) {
    node.textContent = syncState.text;
    node.className = `sync-status${syncState.kind ? ` is-${syncState.kind}` : ""}`;
  }
  document.querySelectorAll("[data-sync='refresh']").forEach((button) => {
    button.disabled = syncState.busy;
    button.classList.toggle("is-busy", syncState.busy);
    if (syncState.busy) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
  });
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isGithubPages() {
  return /(^|\.)github\.io$/i.test(location.hostname);
}

function contentStamp(payload, news) {
  if (!payload) return "";
  const logs = ((payload.gameLogs && payload.gameLogs.tournaments) || [])
    .map((item) => {
      const rows = item.rows || [];
      return `${item.id}:${rows.length}:${rows.map((row) => `${row.date || ""}|${row.points}|${row.score || ""}`).join(";")}`;
    })
    .join("/");
  const posts = (news && news.posts) || [];
  const newsKey = posts
    .map((post) => `${post.date || ""}|${post.link || ""}|${post.sort || 0}`)
    .sort()
    .join("/");
  const height = ((payload.profile && payload.profile.items) || []).find((item) => item.label === "Рост и вес");
  return [payload.updated || "", (payload.lastMatch && payload.lastMatch.caption) || "", logs, newsKey, JSON.stringify(payload.manualBody || null), (height && height.value) || ""].join("§");
}

async function fetchJsonNoStore(url) {
  const bust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
  const response = await fetch(bust, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (type && !type.includes("json") && !type.includes("text/plain") && !type.includes("octet-stream")) {
    throw new Error(`unexpected type ${type}`);
  }
  return JSON.parse(await response.text());
}

function newsRank(news) {
  const posts = (news && news.posts) || [];
  const newest = posts.reduce((best, post) => (String(post.date || "") > best ? String(post.date) : best), "");
  return `${String(posts.length).padStart(6, "0")}|${newest}`;
}

function bodyTime(payload) {
  const manual = payload && payload.manualBody;
  if (!manual) return 0;
  return bodyStamp(manual);
}

function pickNewerData(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  const localUpdated = String(local.updated || "");
  const remoteUpdated = String(remote.updated || "");
  if (remoteUpdated > localUpdated) return remote;
  if (localUpdated > remoteUpdated) return local;
  if (bodyTime(remote) > bodyTime(local)) return remote;
  if (bodyTime(local) > bodyTime(remote)) return local;
  return local;
}

async function loadFreshFiles() {
  let localData;
  try {
    localData = await fetchJsonNoStore(dataUrl("data.json"));
  } catch (error) {
    if (location.protocol !== "file:") throw error;
    localData = await fetchJsonNoStore(new URL("data.json", LIVE_DATA_BASE).href);
  }
  let localNews = null;
  try {
    localNews = await fetchJsonNoStore(dataUrl("news.json"));
  } catch (error) {
    if (location.protocol === "file:") {
      try {
        localNews = await fetchJsonNoStore(new URL("news.json", LIVE_DATA_BASE).href);
      } catch (fileError) {
        localNews = newsData;
      }
    } else localNews = newsData;
  }
  if (!isGithubPages()) return { data: localData, news: localNews };
  let remoteData = null;
  let remoteNews = null;
  try {
    remoteData = await fetchJsonNoStore(`${RAW_ROOT}data.json`);
  } catch (error) {
    remoteData = null;
  }
  try {
    remoteNews = await fetchJsonNoStore(`${RAW_ROOT}news.json`);
  } catch (error) {
    remoteNews = null;
  }
  const picked = pickNewerData(localData, remoteData);
  let pickedNews = localNews;
  if (picked === remoteData && remoteNews) pickedNews = remoteNews;
  else if (remoteNews && newsRank(remoteNews) > newsRank(localNews)) pickedNews = remoteNews;
  return { data: picked, news: pickedNews };
}

async function refreshServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((reg) => (reg.update ? reg.update().catch(() => {}) : Promise.resolve())));
}

function ghMessage(status, payload) {
  const msg = String((payload && payload.message) || "");
  if (status === 401) return "Токен GitHub не принят. Откройте настройки синхронизации и вставьте новый.";
  if (status === 403 && /rate limit/i.test(msg)) return "Лимит запросов GitHub исчерпан. Попробуйте через несколько минут.";
  if (status === 403) return "У токена нет нужных прав. Для репозитория kostya-baske нужно Actions: Read and write.";
  if (status === 404) return "Репозиторий или сценарий обновления не найдены. Токен должен видеть workjobdub-del/kostya-baske.";
  if (status === 422) return "GitHub не принял запуск. На этом устройстве цифры уже сохранены.";
  return "Не удалось связаться с GitHub. Проверьте токен и интернет.";
}

async function gh(token, path, options) {
  let response;
  try {
    response = await fetch(`https://api.github.com${path}`, {
      method: (options && options.method) || "GET",
      body: options && options.body,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options && options.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch (error) {
    throw new Error("Нет сети. Проверьте интернет и попробуйте ещё раз.");
  }
  if (response.status === 204) return null;
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch (error) {
      payload = { message: text };
    }
  }
  if (!response.ok) throw new Error(ghMessage(response.status, payload));
  return payload;
}

async function dispatchWorkflow(token, inputs) {
  const listed = await gh(token, `/repos/${GH_REPO}/actions/workflows/${GH_WORKFLOW}/runs?per_page=1`);
  const beforeId = listed && listed.workflow_runs && listed.workflow_runs[0] ? listed.workflow_runs[0].id : 0;
  const started = Date.now();
  await gh(token, `/repos/${GH_REPO}/actions/workflows/${GH_WORKFLOW}/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: GH_BRANCH, inputs }),
  });
  setSync("Запущен сбор протоколов…", "loading");
  let run = null;
  for (let attempt = 0; attempt < 15 && !run; attempt += 1) {
    await wait(2000);
    const page = await gh(token, `/repos/${GH_REPO}/actions/workflows/${GH_WORKFLOW}/runs?per_page=5`);
    const runs = (page && page.workflow_runs) || [];
    run = runs.find((item) => item.id > beforeId && Date.parse(item.created_at) >= started - 20000);
  }
  if (!run) throw new Error("Сбор запущен, но строка запуска в GitHub не появилась. Загляните в Actions через минуту.");
  const deadline = Date.now() + 12 * 60 * 1000;
  while (Date.now() < deadline) {
    const current = await gh(token, `/repos/${GH_REPO}/actions/runs/${run.id}`);
    if (current.status === "completed") {
      if (current.conclusion === "success") return current;
      if (current.conclusion === "cancelled") throw new Error("Сбор протоколов отменён.");
      throw new Error("Сбор протоколов завершился с ошибкой. Подробности — во вкладке Actions на GitHub.");
    }
    setSync(current.status === "queued" ? "Сбор протоколов в очереди…" : "Запущен сбор протоколов…", "loading");
    await wait(8000);
  }
  throw new Error("Сбор протоколов ещё идёт. Обновите страницу чуть позже — цифры подтянутся сами.");
}

async function pullFresh(previousStamp, waitForChange) {
  const attempts = waitForChange ? 8 : 1;
  let pack = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    pack = await loadFreshFiles();
    if (!waitForChange || contentStamp(pack.data, pack.news) !== previousStamp) return pack;
    if (attempt + 1 < attempts) await wait(4000);
  }
  return pack;
}

function finishRefresh(before, pack) {
  adoptPack(pack);
  rerender();
  if (contentStamp(pack.data, pack.news) !== before) setSync("Данные обновлены", "ok");
  else setSync("Проверено только что — новых протоколов пока нет", "ok");
}

async function refreshStats() {
  if (syncState.busy) return;
  syncState.busy = true;
  const before = contentStamp(sourceData || data, newsData);
  setSync("Проверяю свежие данные…", "loading");
  try {
    const token = readToken();
    if (token) {
      setSync("Запущен сбор протоколов…", "loading");
      await dispatchWorkflow(token, {
        test_push: "false",
        regen_ai: "false",
        height_cm: "",
        weight_kg: "",
        clear_manual_body: "false",
      });
      setSync("Загружаю обновлённые данные…", "loading");
      const pack = await pullFresh(before, true);
      await refreshServiceWorker();
      finishRefresh(before, pack);
    } else {
      const pack = await pullFresh(before, false);
      await refreshServiceWorker();
      finishRefresh(before, pack);
    }
  } catch (error) {
    setSync(humanError(error), "error");
  } finally {
    syncState.busy = false;
    paintSyncStatus();
  }
}

function ensureSheets() {
  if (document.getElementById("body-sheet")) return;
  const body = document.createElement("div");
  body.id = "body-sheet";
  body.className = "sheet";
  body.hidden = true;
  body.setAttribute("data-noswipe", "");
  body.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="body-sheet-title">
      <h2 id="body-sheet-title">Рост и вес</h2>
      <p class="caption">Цифры сразу сохраняются в этом браузере. Если в настройках есть токен GitHub, они запишутся и на сайт.</p>
      <form id="body-form">
        <label>Рост, см<input name="height" inputmode="numeric" autocomplete="off" required></label>
        <label>Вес, кг<input name="weight" inputmode="numeric" autocomplete="off" required></label>
        <p class="sheet-error" data-body-error hidden></p>
        <div class="sheet-actions">
          <button type="submit" class="is-on">Сохранить</button>
          <button type="button" class="is-off" data-body-reset>Сбросить локальную правку</button>
          <button type="button" class="is-off" data-body-clear hidden>Убрать ручные значения с сайта</button>
          <button type="button" class="is-off" data-sheet-close>Закрыть</button>
        </div>
      </form>
    </div>`;
  const sync = document.createElement("div");
  sync.id = "sync-sheet";
  sync.className = "sheet";
  sync.hidden = true;
  sync.setAttribute("data-noswipe", "");
  sync.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="sync-sheet-title">
      <h2 id="sync-sheet-title">Настройки</h2>
      <div id="notify-sheet" class="notify notify--in-sheet" hidden></div>
      <p class="caption notify-sheet-hint">Если уведомления выключены, включить их можно в шапке на вкладке «Профиль».</p>
      <details class="fold sheet-admin">
        <summary>Для администратора · синхронизация с GitHub</summary>
        <p class="caption">Нужно только владельцу. Обычным посетителям токен не требуется: кнопка «Обновить» и так проверяет свежие файлы.</p>
        <ol class="sheet-steps">
          <li>GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.</li>
          <li>Доступ только к репозиторию <strong>workjobdub-del/kostya-baske</strong>. Права: Actions → Read and write.</li>
          <li>Вставьте токен ниже. Он останется только в этом браузере и в файлы сайта не попадёт.</li>
        </ol>
        <form id="sync-form">
          <label>Токен<input name="token" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
          <p class="sheet-note" data-token-note></p>
          <p class="sheet-error" data-token-error hidden></p>
          <div class="sheet-actions">
            <button type="submit" class="is-on">Сохранить на этом устройстве</button>
            <button type="button" class="is-off" data-token-clear>Удалить токен</button>
          </div>
        </form>
      </details>
      <div class="sheet-actions">
        <button type="button" class="is-off" data-sheet-close>Закрыть</button>
      </div>
    </div>`;
  const opp = document.createElement("div");
  opp.id = "opp-sheet";
  opp.className = "sheet";
  opp.hidden = true;
  opp.setAttribute("data-noswipe", "");
  opp.innerHTML = `<div class="sheet-card sheet-card--opp" role="dialog" aria-modal="true" aria-labelledby="opp-sheet-title">
      <h2 id="opp-sheet-title">Соперник</h2>
      <p class="caption" data-opp-meta></p>
      <p data-opp-summary></p>
      <div class="opp-head" data-opp-head hidden></div>
      <div class="opp-block" data-opp-tips hidden></div>
      <div class="opp-block" data-opp-players hidden></div>
      <div class="opp-block" data-opp-h2h-wrap hidden></div>
      <div class="opp-block" data-opp-common hidden></div>
      <div class="sheet-actions">
        <button type="button" class="is-off" data-sheet-close>Закрыть</button>
      </div>
    </div>`;
  document.body.appendChild(body);
  document.body.appendChild(sync);
  document.body.appendChild(opp);
  body.addEventListener("click", (event) => {
    if (event.target === body) closeSheets();
  });
  sync.addEventListener("click", (event) => {
    if (event.target === sync) closeSheets();
  });
  opp.addEventListener("click", (event) => {
    if (event.target === opp) closeSheets();
  });
  document.getElementById("body-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void submitBody(event.target);
  });
  document.getElementById("sync-form").addEventListener("submit", (event) => {
    event.preventDefault();
    saveTokenFromForm(event.target);
  });
  body.querySelector("[data-body-reset]").addEventListener("click", () => {
    resetLocalEdit();
    closeSheets();
    setSync("Локальная правка сброшена. Показаны цифры из данных сайта.", "ok");
  });
  body.querySelector("[data-body-clear]").addEventListener("click", () => {
    closeSheets();
    void clearManualOnSite();
  });
  sync.querySelector("[data-token-clear]").addEventListener("click", () => {
    clearToken();
    paintTokenNote();
    const error = sync.querySelector("[data-token-error]");
    error.hidden = true;
    error.textContent = "";
  });
  document.querySelectorAll("[data-sheet-close]").forEach((button) => {
    button.addEventListener("click", () => closeSheets());
  });
}

function kostyaLine(row) {
  if (!row) return "";
  const bits = [];
  if (row.points != null) bits.push(ruCount(row.points, "очко", "очка", "очков"));
  if (row.minutes) bits.push(String(row.minutes));
  if (row.rebounds != null) bits.push(ruCount(row.rebounds, "подбор", "подбора", "подборов"));
  if (row.assists != null) bits.push(ruCount(row.assists, "передача", "передачи", "передач"));
  if (!bits.length) return "";
  return `Костя: ${bits.join(", ")}`;
}

const OPP_US_BAR = "#2f9f58";
const OPP_THEM_BAR = "#c45a1a";

function oppCompareMax(a, b) {
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) && !Number.isFinite(y)) return 1;
  if (!Number.isFinite(x)) return y || 1;
  if (!Number.isFinite(y)) return x || 1;
  return Math.max(x, y, 1);
}

function oppMetricValue(value, played, { percent = false } = {}) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  if (percent) {
    const base = `${Math.round(Number(value))}%`;
    if (!played) return base;
    return `${base} · ${ruCount(played, "игра", "игры", "игр")}`;
  }
  const base = formatAvg(value);
  if (!played) return base;
  return `${base} · за ${ruCount(played, "игру", "игры", "игр")}`;
}

function oppMetricBar(value, color, played, options) {
  const num = Number(value);
  const max = options.max || 1;
  const width = Number.isFinite(num) ? Math.max(4, Math.round((100 * num) / max)) : 0;
  const label = oppMetricValue(value, played, options);
  return `<div class="opp-metric-bar">
    <div class="opp-metric-track"><span class="opp-metric-fill" style="width:${width}%;background:${color}"></span></div>
    <span class="opp-metric-num" style="color:${color}">${esc(label)}</span>
  </div>`;
}

function oppMetricBlock(title, hint, ours, theirs, ourPlayed, theirPlayed, options) {
  if (ours == null && theirs == null) return "";
  const max = oppCompareMax(ours, theirs);
  return `<div class="opp-metric">
    <div class="opp-metric-title">${esc(title)}${hint ? `<span class="opp-metric-hint">${esc(hint)}</span>` : ""}</div>
    ${oppMetricBar(ours, OPP_US_BAR, ourPlayed, { ...options, max })}
    ${oppMetricBar(theirs, OPP_THEM_BAR, theirPlayed, { ...options, max })}
  </div>`;
}

function renderOppCompare(compare, oppName) {
  if (!compare || !compare.ours || !compare.theirs) return "";
  const ours = compare.ours;
  const theirs = compare.theirs;
  const usLabel = ours.label || "Росток-2014";
  return `<section class="opp-compare" aria-label="Сравнение с Ростком">
    <div class="opp-compare-legend">
      <span class="opp-legend-item opp-legend-item--rostok">${rostokTeamNameHtml(usLabel)}</span>
      <span class="opp-legend-item"><span class="opp-legend-dot" style="background:${OPP_THEM_BAR}"></span>${esc(oppName || theirs.label || "Соперник")}</span>
    </div>
    ${oppMetricBlock("Забитые в среднем", "", ours.scoredAvg, theirs.scoredAvg, ours.played, theirs.played, {})}
    ${oppMetricBlock("Пропущенные в среднем", "меньше — лучше", ours.concededAvg, theirs.concededAvg, ours.played, theirs.played, {})}
    ${oppMetricBlock("% побед", "", ours.winPct, theirs.winPct, ours.played, theirs.played, { percent: true })}
  </section>`;
}

function renderOppForm(form) {
  const rows = (form || []).filter((row) => row && (row.result === "win" || row.result === "loss"));
  if (!rows.length) return "";
  const dots = rows
    .map((row) => {
      const title = [row.date, row.score].filter(Boolean).join(" · ");
      const cls = row.result === "win" ? "is-win" : "is-loss";
      return `<span class="opp-form-dot ${cls}" title="${esc(title)}" aria-label="${esc(title)}"></span>`;
    })
    .join("");
  return `<section class="opp-form-block" aria-label="Последние игры">
    <div class="opp-form-head">
      <span class="opp-form-label">Последние игры</span>
      <span class="opp-form-hint">← раньше · свежая →</span>
    </div>
    <div class="opp-form-dots">${dots}</div>
  </section>`;
}

function renderOppChips(team) {
  if (!team || !team.played) return "";
  const chips = [
    `${team.place}-е место`,
    `${ruCount(team.wins, "победа", "победы", "побед")} · ${ruCount(team.losses, "поражение", "поражения", "поражений")}`,
  ];
  if (team.scoredAvg != null) chips.push(`${formatAvg(team.scoredAvg)} забитых`);
  if (team.concededAvg != null) chips.push(`${formatAvg(team.concededAvg)} пропущенных`);
  return `<div class="opp-chips">${chips.map((chip) => `<span class="opp-chip-stat">${esc(chip)}</span>`).join("")}</div>`;
}

function renderOppHead(team) {
  const form = renderOppForm(team && team.form);
  const compare = renderOppCompare(team && team.compare, team && team.name);
  if (!form && !compare) return "";
  const chips = renderOppChips(team);
  return `${chips}<div class="opp-head-grid">${form}${compare}</div>`;
}

function renderOppTips(tips) {
  const rows = (tips || []).filter(Boolean);
  if (!rows.length) return "";
  return `<section class="opp-tips"><h3 class="sheet-sub">Подсказка Косте</h3><ul class="opp-tips-list">${rows.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>`;
}

function formatOppStatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return Number.isInteger(num) ? String(num) : formatAvg(num);
}

function oppPlayerRate(value, one, few, many) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const n = Math.abs(num);
  let word = many;
  if (!Number.isInteger(n)) word = few;
  else {
    const n10 = n % 10;
    const n100 = n % 100;
    word = n10 === 1 && n100 !== 11 ? one : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? few : many;
  }
  return `${formatOppStatNumber(num)} ${word}`;
}

function renderOppPlayers(players) {
  const rows = (players || []).filter((row) => row && row.label);
  if (!rows.length) return "";
  const items = rows.map((row) => {
    const stat =
      row.tag === "rebounds"
        ? oppPlayerRate(row.rpg, "подбор за игру", "подбора за игру", "подборов за игру")
        : oppPlayerRate(row.ppg, "очко за игру", "очка за игру", "очков за игру");
    return `<li><span class="opp-player-name">${esc(row.label)}</span> · ${esc(stat)}</li>`;
  });
  return `<section class="opp-players"><h3 class="sheet-sub">Лучшие у соперника</h3><ul class="opp-list">${items.join("")}</ul></section>`;
}

function renderOppH2h(h2h, fallbackName) {
  if (h2h && Array.isArray(h2h.games) && h2h.games.length) {
    const record = h2h.record ? `${h2h.record} в личных встречах` : "";
    const list = h2h.games
      .map((game) => {
        return `<li class="opp-h2h-row"><span class="opp-h2h-meta"><b>${esc(fullDate(game.date))}</b>${game.tournament ? ` · ${esc(game.tournament)}` : ""}</span>${matchResultBlock(game.score, game.weWon)}</li>`;
      })
      .join("");
    return `<section class="opp-h2h"><h3 class="sheet-sub">Встречи с «Ростком»</h3>${record ? `<p class="caption">${esc(record)}</p>` : ""}<ul class="opp-list">${list}</ul></section>`;
  }
  if (h2h && h2h.games && h2h.games.length === 0) {
    return `<section class="opp-h2h"><h3 class="sheet-sub">Встречи с «Ростком»</h3><p class="caption">Раньше не встречались.</p></section>`;
  }
  const meetings = headToHead(fallbackName);
  if (!meetings.length) {
    return `<section class="opp-h2h"><h3 class="sheet-sub">Встречи с «Ростком»</h3><p class="caption">Раньше не встречались.</p></section>`;
  }
  const list = meetings
    .map((item) => {
      const meta = `<b>${esc(item.date)}</b>${item.tour ? ` · ${esc(item.tour)}` : ""}`;
      const result = item.score ? matchResultBlock(item.score) : "";
      const note = item.note ? `<br>${esc(item.note)}` : "";
      return `<li class="opp-h2h-row">${result ? `<span class="opp-h2h-meta">${meta}</span>${result}${note}` : `${meta}${note}`}</li>`;
    })
    .join("");
  return `<section class="opp-h2h"><h3 class="sheet-sub">Встречи с «Ростком»</h3><ul class="opp-list">${list}</ul></section>`;
}

function renderOppCommon(rows) {
  const list = (rows || []).filter((row) => row && row.label);
  if (!list.length) return "";
  return `<section class="opp-common"><h3 class="sheet-sub">Общие соперники</h3><ul class="opp-list opp-list--plain">${list.map((row) => `<li>${esc(row.label)}</li>`).join("")}</ul></section>`;
}

function headToHead(name) {
  const hits = [];
  const seen = new Set();
  const push = (item) => {
    const pair = (String(item.score || "").match(/(\d+)\s*:\s*(\d+)/) || []).slice(1).join(":");
    const who = oppTokens(item.opponent).filter((token) => token.length >= 4).slice(0, 2).join("-");
    const key = `${who}|${pair}`;
    if (!who || seen.has(key)) return;
    seen.add(key);
    hits.push(item);
  };
  (data.gameLogs.tournaments || []).forEach((tournament) => {
    tournament.rows.forEach((row, index) => {
      if (!tokensCompatible(oppTokens(name), oppTokens(row.opponent))) return;
      push({
        date: row.date || row.stage || "",
        opponent: row.opponent,
        score: String(row.score || ""),
        tour: tourLabel(tournament) || tournament.label || "",
        note: kostyaLine(row),
        stamp: gameStamp(tournament, row, index),
      });
    });
  });
  const calendars = [
    [data.season && data.season.matches, "Первенство Москвы"],
    [data.u14Schedule && data.u14Schedule.matches, "МЛБЛ U14"],
  ];
  calendars.forEach(([matches, tour]) => {
    (matches || []).forEach((match) => {
      if (match.status === "Ещё не сыгран") return;
      const opponent = opponentFromTitle(match.title);
      if (!tokensCompatible(oppTokens(name), oppTokens(opponent))) return;
      const detail = String(match.detail || "");
      const scored = detail.match(/счёт\s+(\d+)\s*:\s*(\d+)/i) || detail.match(/(\d+)\s*:\s*(\d+)\s*,\s*(?:победа|поражение)/i) || detail.match(/(?:победа|поражение)\s+(\d+)\s*:\s*(\d+)/i);
      const score = scored ? `${scored[1]}:${scored[2]}` : "";
      if (!score && !/победа|поражение/i.test(detail)) return;
      const note = /очк/i.test(match.status || "") ? match.status : "";
      push({
        date: (detail.split(",")[0] || "").trim(),
        opponent,
        score,
        tour,
        note,
        stamp: russianDateStamp(detail) || russianDateStamp(match.title) || 0,
      });
    });
  });
  hits.sort((a, b) => (b.stamp || 0) - (a.stamp || 0));
  return hits.slice(0, 5);
}

function openOpponent(name, tour) {
  ensureSheets();
  const sheet = document.getElementById("opp-sheet");
  const team = findOpponent(name, tour);
  const title = document.getElementById("opp-sheet-title");
  const meta = sheet.querySelector("[data-opp-meta]");
  const summary = sheet.querySelector("[data-opp-summary]");
  const head = sheet.querySelector("[data-opp-head]");
  const tips = sheet.querySelector("[data-opp-tips]");
  const players = sheet.querySelector("[data-opp-players]");
  const h2hWrap = sheet.querySelector("[data-opp-h2h-wrap]");
  const common = sheet.querySelector("[data-opp-common]");
  title.textContent = team ? team.name : name;
  const metaBits = [];
  if (team && team.city) metaBits.push(team.city);
  metaBits.push((team && team.tournament) || tour || "");
  meta.textContent = metaBits.filter(Boolean).join(" · ");
  if (team && team.summary) summary.textContent = team.summary;
  else summary.textContent = "В таблицах сезона 2026/27 этой команды нет.";
  const headHtml = renderOppHead(team);
  head.hidden = !headHtml;
  head.innerHTML = headHtml;
  const tipsHtml = renderOppTips(team && team.tips);
  tips.hidden = !tipsHtml;
  tips.innerHTML = tipsHtml;
  const playersHtml = renderOppPlayers(team && team.topPlayers);
  players.hidden = !playersHtml;
  players.innerHTML = playersHtml;
  const h2hHtml = renderOppH2h(team && team.h2h, team ? team.name : name);
  h2hWrap.hidden = !h2hHtml;
  h2hWrap.innerHTML = h2hHtml;
  const commonHtml = renderOppCommon(team && team.commonOpponents);
  common.hidden = !commonHtml;
  common.innerHTML = commonHtml;
  sheet.hidden = false;
  const close = sheet.querySelector("[data-sheet-close]");
  if (close) close.focus();
}

function closeSheets() {
  document.querySelectorAll(".sheet").forEach((node) => {
    node.hidden = true;
  });
}

function openBodySheet() {
  ensureSheets();
  const sheet = document.getElementById("body-sheet");
  const form = document.getElementById("body-form");
  const parsed = parseBody(profileValue("Рост и вес"));
  form.elements.height.value = parsed.height || "";
  form.elements.weight.value = parsed.weight || "";
  const error = sheet.querySelector("[data-body-error]");
  error.hidden = true;
  error.textContent = "";
  sheet.querySelector("[data-body-clear]").hidden = !readToken();
  sheet.hidden = false;
  form.elements.height.focus();
}

function openSyncSheet() {
  ensureSheets();
  const sheet = document.getElementById("sync-sheet");
  const form = document.getElementById("sync-form");
  form.elements.token.value = "";
  const error = sheet.querySelector("[data-token-error]");
  error.hidden = true;
  error.textContent = "";
  paintTokenNote();
  try {
    renderNotify();
  } catch (notifyError) {}
  sheet.hidden = false;
  form.elements.token.focus();
}

function paintTokenNote() {
  const note = document.querySelector("[data-token-note]");
  if (!note) return;
  note.textContent = readToken()
    ? "Токен сохранён на этом устройстве. «Обновить статистику» запускает сбор протоколов."
    : "Токена нет. Кнопка только проверяет уже опубликованные данные.";
}

function saveTokenFromForm(form) {
  const error = document.querySelector("[data-token-error]");
  const token = String(form.elements.token.value || "").trim();
  if (!token) {
    error.hidden = false;
    error.textContent = "Вставьте токен или закройте окно.";
    return;
  }
  if (token.length < 20 || /\s/.test(token)) {
    error.hidden = false;
    error.textContent = "Похоже, это не токен. Скопируйте его целиком, без пробелов.";
    return;
  }
  writeToken(token);
  form.elements.token.value = "";
  paintTokenNote();
  error.hidden = true;
  closeSheets();
  setSync("Токен сохранён на этом устройстве.", "ok");
}

function inputInt(value) {
  const text = String(value || "").trim();
  if (!/^\d+$/.test(text)) return null;
  return Number(text);
}

function resetLocalEdit() {
  const server = normalizeServerBody(sourceData && sourceData.manualBody);
  if (server && !server.reset) writeLocalBody({ height: server.height, weight: server.weight, updatedAt: server.updatedAt });
  else clearLocalBody();
  if (sourceData) adoptPack({ data: sourceData, news: newsData });
  rerender();
}

async function submitBody(form) {
  const error = form.querySelector("[data-body-error]");
  const height = inputInt(form.elements.height.value);
  const weight = inputInt(form.elements.weight.value);
  if (!Number.isInteger(height) || height < 120 || height > 220) {
    error.hidden = false;
    error.textContent = "Рост — целое число от 120 до 220 см.";
    return;
  }
  if (!Number.isInteger(weight) || weight < 25 || weight > 120) {
    error.hidden = false;
    error.textContent = "Вес — целое число от 25 до 120 кг.";
    return;
  }
  error.hidden = true;
  writeLocalBody({ height, weight, updatedAt: new Date().toISOString() });
  if (sourceData) adoptPack({ data: sourceData, news: newsData });
  closeSheets();
  rerender();
  const token = readToken();
  if (!token) {
    setSync("Рост и вес сохранены на этом устройстве. На других телефонах они появятся после записи в данные сайта.", "ok");
    return;
  }
  if (syncState.busy) return;
  syncState.busy = true;
  setSync("Рост и вес сохранены на этом устройстве. Запущен сбор протоколов…", "loading");
  try {
    await dispatchWorkflow(token, {
      test_push: "false",
      regen_ai: "false",
      height_cm: String(height),
      weight_kg: String(weight),
      clear_manual_body: "false",
    });
    setSync("Загружаю обновлённые данные…", "loading");
    const before = contentStamp(sourceData, newsData);
    const pack = await pullFresh(before, true);
    await refreshServiceWorker();
    adoptPack(pack);
    rerender();
    const manual = pack.data && pack.data.manualBody;
    if (manual && Number(manual.height) === height && Number(manual.weight) === weight) setSync("Рост и вес записаны на сайт.", "ok");
    else setSync("На этом устройстве рост и вес уже новые. На сайте они появятся, когда сбор закончит запись.", "ok");
  } catch (errorEvent) {
    setSync(humanError(errorEvent), "error");
  } finally {
    syncState.busy = false;
    paintSyncStatus();
  }
}

async function clearManualOnSite() {
  const token = readToken();
  if (!token || syncState.busy) return;
  syncState.busy = true;
  clearLocalBody();
  setSync("Убираю ручные рост и вес…", "loading");
  try {
    await dispatchWorkflow(token, {
      test_push: "false",
      regen_ai: "false",
      height_cm: "",
      weight_kg: "",
      clear_manual_body: "true",
    });
    setSync("Загружаю обновлённые данные…", "loading");
    const before = contentStamp(sourceData, newsData);
    const pack = await pullFresh(before, true);
    await refreshServiceWorker();
    adoptPack(pack);
    rerender();
    setSync("Ручные рост и вес убраны. Дальше сайт берёт их из протокола.", "ok");
  } catch (error) {
    setSync(humanError(error), "error");
  } finally {
    syncState.busy = false;
    paintSyncStatus();
  }
}

function onSyncClick(action) {
  if (action === "settings") {
    openSyncSheet();
    return;
  }
  if (syncState.busy) return;
  if (action === "refresh") void refreshStats();
}

async function init() {
  const status = document.getElementById("load-state");
  if (status && !status.hidden && !status.classList.contains("error")) {
    status.textContent = "Загрузка…";
  }
  try {
    const loaded = await loadJson("data.json");
    let loadedNews = null;
    try {
      loadedNews = await loadJson("news.json");
    } catch (newsError) {
      loadedNews = null;
    }
    adoptPack({ data: loaded, news: loadedNews });
    render();
    clearLoadState(status);
  } catch (error) {
    if (status) {
      status.hidden = false;
      status.classList.add("error");
      status.textContent = loadErrorMessage(error);
    }
    const app = document.getElementById("app");
    if (app) app.hidden = true;
  }
  void setupNotifications();
}

applyTabSwipeEnter();
setupTabSwipe();
init();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) init();
});
