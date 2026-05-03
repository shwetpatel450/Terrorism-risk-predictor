const byId = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat().format(n);

const state = {
  options: null,
  dashboard: null,
  filters: {
    year_start: null,
    year_end: null,
    country: null,
    attack_type: null,
  },
  mapMode: "points",
  mapColorBy: "nkill",
  hitboxes: { countries: [], types: [] },
};

function fillSelect(id, values) {
  const el = byId(id);
  el.innerHTML = "";
  values.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = v;
    el.appendChild(opt);
  });
}

function fillScenarioOptions(prefix, options) {
  fillSelect(`${prefix}_region_txt`, options.region_txt);
  fillSelect(`${prefix}_country_txt`, options.country_txt);
  fillSelect(`${prefix}_attacktype1_txt`, options.attacktype1_txt);
  fillSelect(`${prefix}_weaptype1_txt`, options.weaptype1_txt);
  fillSelect(`${prefix}_targtype1_txt`, options.targtype1_txt);
}

function readScenario(prefix) {
  return {
    iyear: Number(byId(`${prefix}_iyear`).value),
    imonth: Number(byId(`${prefix}_imonth`).value),
    region_txt: byId(`${prefix}_region_txt`).value,
    country_txt: byId(`${prefix}_country_txt`).value,
    attacktype1_txt: byId(`${prefix}_attacktype1_txt`).value,
    weaptype1_txt: byId(`${prefix}_weaptype1_txt`).value,
    targtype1_txt: byId(`${prefix}_targtype1_txt`).value,
  };
}

async function predict(payload) {
  const res = await fetch("/api/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

function renderKpis(kpis) {
  byId("kpis").innerHTML = `
    <article class="kpi"><div class="label">Total Incidents</div><div class="value">${fmt(kpis.total_incidents)}</div></article>
    <article class="kpi"><div class="label">Countries</div><div class="value">${fmt(kpis.countries)}</div></article>
    <article class="kpi"><div class="label">Avg Fatalities / Incident</div><div class="value">${kpis.avg_fatalities}</div></article>
    <article class="kpi"><div class="label">Date Coverage</div><div class="value">${kpis.start_year} - ${kpis.end_year}</div></article>
  `;
}

function renderActiveFilters() {
  const chips = [];
  if (state.filters.country) chips.push(`Country: ${state.filters.country}`);
  if (state.filters.attack_type) chips.push(`Attack Type: ${state.filters.attack_type}`);
  chips.push(`Years: ${state.filters.year_start} - ${state.filters.year_end}`);
  byId("activeFilters").innerHTML = chips.map((c) => `<span class="chip">${c}</span>`).join("");
}

function renderDonutLegend(labels, values, colors) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  byId("typesLegend").innerHTML = labels
    .slice(0, 10)
    .map((label, i) => {
      const pct = ((values[i] / total) * 100).toFixed(1);
      return `<div class="legend-item"><span class="legend-dot" style="background:${colors[i % colors.length]}"></span><span>${label} (${pct}%)</span></div>`;
    })
    .join("");
}

function prepareCanvas(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 700;
  const h = canvas.clientHeight || 260;
  canvas.width = Math.floor(w * ratio);
  canvas.height = Math.floor(h * ratio);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawAxes(ctx, w, h, pad) {
  ctx.strokeStyle = "#cad6e0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, pad);
  ctx.lineTo(pad, h - pad);
  ctx.lineTo(w - pad, h - pad);
  ctx.stroke();
}

function drawLineChart(canvasId, values, years, color, fillColor, yLabel) {
  const canvas = byId(canvasId);
  const { ctx, w, h } = prepareCanvas(canvas);
  const pad = 30;
  const max = Math.max(...values, 1);
  const step = (w - pad * 2) / Math.max(values.length - 1, 1);

  drawAxes(ctx, w, h, pad);
  ctx.fillStyle = "#5f7284";
  ctx.font = "11px Outfit";
  ctx.fillText(yLabel, 6, 14);
  if (years.length > 1) {
    ctx.fillText(String(years[0]), pad, h - 8);
    ctx.fillText(String(years[years.length - 1]), w - pad - 30, h - 8);
  }

  ctx.beginPath();
  ctx.moveTo(pad, h - pad);
  values.forEach((v, i) => {
    const x = pad + step * i;
    const y = h - pad - (v / max) * (h - pad * 2);
    ctx.lineTo(x, y);
  });
  ctx.lineTo(w - pad, h - pad);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.beginPath();
  values.forEach((v, i) => {
    const x = pad + step * i;
    const y = h - pad - (v / max) * (h - pad * 2);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawBarChart(canvasId, values, years, color, yLabel) {
  const canvas = byId(canvasId);
  const { ctx, w, h } = prepareCanvas(canvas);
  const pad = 30;
  const max = Math.max(...values, 1);
  const gap = 2;
  const barW = (w - pad * 2 - gap * (values.length - 1)) / Math.max(values.length, 1);

  drawAxes(ctx, w, h, pad);
  ctx.fillStyle = "#5f7284";
  ctx.font = "11px Outfit";
  ctx.fillText(yLabel, 6, 14);
  if (years.length > 1) {
    ctx.fillText(String(years[0]), pad, h - 8);
    ctx.fillText(String(years[years.length - 1]), w - pad - 30, h - 8);
  }

  values.forEach((v, i) => {
    const bh = (v / max) * (h - pad * 2);
    const x = pad + i * (barW + gap);
    const y = h - pad - bh;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(barW, 1), bh);
  });
}

function drawHorizontalBars(canvasId, labels, values, color) {
  const canvas = byId(canvasId);
  const { ctx, w, h } = prepareCanvas(canvas);
  const pad = 24;
  const max = Math.max(...values, 1);
  const n = labels.length || 1;
  const rowH = (h - pad * 2) / n;
  const hits = [];

  ctx.font = "11px Outfit";
  labels.forEach((lbl, i) => {
    const bw = (values[i] / max) * (w - 180);
    const y = pad + i * rowH + 2;
    ctx.fillStyle = "#405565";
    ctx.fillText(lbl.slice(0, 18), 8, y + rowH * 0.55);
    ctx.fillStyle = color;
    ctx.fillRect(160, y + rowH * 0.16, bw, rowH * 0.68);
    hits.push({ x: 160, y: y + rowH * 0.16, w: bw, h: rowH * 0.68, label: lbl });
  });
  state.hitboxes.countries = hits;
}

function drawDonut(canvasId, labels, values, colors) {
  const canvas = byId(canvasId);
  const { ctx, w, h } = prepareCanvas(canvas);
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const r = Math.min(w, h) * 0.33;
  const cx = w / 2;
  const cy = h / 2;
  const inner = r * 0.56;
  let start = -Math.PI / 2;
  const hits = [];

  values.forEach((v, i) => {
    const end = start + (v / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    hits.push({ start, end, label: labels[i], cx, cy, inner, outer: r });
    start = end;
  });

  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  state.hitboxes.types = hits;
}

function drawMap(points) {
  const node = byId("mapChart");
  if (typeof Plotly === "undefined") {
    node.innerHTML = "<p style='padding:14px;color:#495b6a'>Map library unavailable.</p>";
    return;
  }

  const mode = state.mapMode;
  const colorBy = state.mapColorBy;

  let traces = [];
  if (colorBy === "attacktype") {
    const groups = {};
    points.forEach((p) => {
      const key = p.attacktype1_txt || "Unknown";
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });

    traces = Object.entries(groups)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .map(([name, arr]) => ({
        type: "scattergeo",
        mode: "markers",
        name,
        lat: arr.map((r) => r.latitude),
        lon: arr.map((r) => r.longitude),
        text: arr.map((r) => `${r.country_txt}<br>${r.attacktype1_txt}<br>Year: ${r.iyear}`),
        marker: { size: mode === "density" ? 9 : 4, opacity: mode === "density" ? 0.14 : 0.65 },
      }));
  } else {
    const colorField = colorBy === "iyear" ? "iyear" : "nkill";
    traces = [{
      type: "scattergeo",
      mode: "markers",
      lat: points.map((r) => r.latitude),
      lon: points.map((r) => r.longitude),
      text: points.map((r) => `${r.country_txt}<br>${r.attacktype1_txt}<br>Year: ${r.iyear}<br>Fatalities: ${r.nkill}`),
      marker: {
        size: mode === "density" ? 9 : 4,
        opacity: mode === "density" ? 0.14 : 0.65,
        color: points.map((r) => r[colorField]),
        colorscale: colorField === "iyear" ? "Viridis" : "YlOrRd",
        showscale: true,
        colorbar: { title: colorField },
      },
    }];
  }

  Plotly.newPlot(
    "mapChart",
    traces,
    {
      margin: { t: 0, b: 0, l: 0, r: 0 },
      geo: { projection: { type: "natural earth" }, showland: true, landcolor: "#f3efe7" },
      showlegend: colorBy === "attacktype",
    },
    { responsive: true }
  );
}

function drawAllCharts(charts) {
  const donutColors = ["#ef6f6c", "#f8a978", "#ffd166", "#58c4a3", "#4b9fe1", "#7d7abc", "#bc6c9c", "#64b6ac", "#9db17c", "#d89ab3"];
  drawLineChart("trendChart", charts.trend.attacks, charts.trend.years, "#ff8a3d", "rgba(255,138,61,0.18)", "Attacks");
  drawBarChart("fatalitiesChart", charts.fatalities.values, charts.fatalities.years, "#0fa97e", "Fatalities");
  drawHorizontalBars("countriesChart", charts.top_countries.map((d) => d.label), charts.top_countries.map((d) => d.value), "#1a7fb5");
  const dLabels = charts.attack_types.map((d) => d.label);
  const dValues = charts.attack_types.map((d) => d.value);
  drawDonut("typesChart", dLabels, dValues, donutColors);
  renderDonutLegend(dLabels, dValues, donutColors);
  drawMap(charts.map_points);
}

function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function pickDonutLabel(px, py) {
  for (const s of state.hitboxes.types) {
    const dx = px - s.cx;
    const dy = py - s.cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < s.inner || dist > s.outer) continue;
    let ang = Math.atan2(dy, dx);
    if (ang < -Math.PI / 2) ang += Math.PI * 2;
    if (ang >= s.start && ang <= s.end) return s.label;
  }
  return null;
}

function renderYearLabels() {
  byId("yearStartVal").textContent = state.filters.year_start;
  byId("yearEndVal").textContent = state.filters.year_end;
}

function buildQuery() {
  const qs = new URLSearchParams();
  qs.set("year_start", state.filters.year_start);
  qs.set("year_end", state.filters.year_end);
  if (state.filters.country) qs.set("country", state.filters.country);
  if (state.filters.attack_type) qs.set("attack_type", state.filters.attack_type);
  return qs.toString();
}

async function refreshDashboard() {
  const res = await fetch(`/api/dashboard?${buildQuery()}`);
  state.dashboard = await res.json();
  renderKpis(state.dashboard.kpis);
  drawAllCharts(state.dashboard.charts);
  renderActiveFilters();
}

function getCanvasPoint(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

function initInteractions() {
  byId("countriesChart").addEventListener("click", (ev) => {
    const p = getCanvasPoint(byId("countriesChart"), ev);
    const hit = state.hitboxes.countries.find((h) => pointInRect(p.x, p.y, h));
    if (!hit) return;
    state.filters.country = state.filters.country === hit.label ? null : hit.label;
    refreshDashboard();
  });

  byId("typesChart").addEventListener("click", (ev) => {
    const p = getCanvasPoint(byId("typesChart"), ev);
    const label = pickDonutLabel(p.x, p.y);
    if (!label) return;
    state.filters.attack_type = state.filters.attack_type === label ? null : label;
    refreshDashboard();
  });

  byId("yearStart").addEventListener("input", () => {
    if (Number(byId("yearStart").value) > state.filters.year_end) byId("yearStart").value = state.filters.year_end;
    state.filters.year_start = Number(byId("yearStart").value);
    renderYearLabels();
  });

  byId("yearEnd").addEventListener("input", () => {
    if (Number(byId("yearEnd").value) < state.filters.year_start) byId("yearEnd").value = state.filters.year_start;
    state.filters.year_end = Number(byId("yearEnd").value);
    renderYearLabels();
  });

  const commitBrush = () => refreshDashboard();
  byId("yearStart").addEventListener("change", commitBrush);
  byId("yearEnd").addEventListener("change", commitBrush);

  byId("mapMode").addEventListener("change", () => {
    state.mapMode = byId("mapMode").value;
    if (state.dashboard) drawMap(state.dashboard.charts.map_points);
  });

  byId("mapColorBy").addEventListener("change", () => {
    state.mapColorBy = byId("mapColorBy").value;
    if (state.dashboard) drawMap(state.dashboard.charts.map_points);
  });

  byId("clearFilters").addEventListener("click", async (ev) => {
    ev.preventDefault();
    state.filters.country = null;
    state.filters.attack_type = null;
    state.filters.year_start = state.options.years.min;
    state.filters.year_end = state.options.years.max;
    state.mapMode = "points";
    state.mapColorBy = "nkill";
    byId("yearStart").value = state.filters.year_start;
    byId("yearEnd").value = state.filters.year_end;
    byId("mapMode").value = "points";
    byId("mapColorBy").value = "nkill";
    renderYearLabels();
    await refreshDashboard();
  });

  byId("runA").addEventListener("click", async () => {
    const a = await predict(readScenario("a"));
    byId("predictionResult").textContent = `Predicted expected fatalities: ${a.predicted_fatalities}`;
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.dashboard) drawAllCharts(state.dashboard.charts);
    }, 180);
  });
}

async function init() {
  const res = await fetch("/api/options");
  state.options = await res.json();

  fillScenarioOptions("a", state.options);

  const minY = state.options.years.min;
  const maxY = state.options.years.max;
  state.filters.year_start = minY;
  state.filters.year_end = maxY;

  byId("a_iyear").value = Math.floor((minY + maxY) / 2);
  byId("a_imonth").value = 6;

  byId("yearStart").min = minY;
  byId("yearStart").max = maxY;
  byId("yearStart").value = minY;
  byId("yearEnd").min = minY;
  byId("yearEnd").max = maxY;
  byId("yearEnd").value = maxY;

  renderYearLabels();
  initInteractions();
  await refreshDashboard();
}

init();
