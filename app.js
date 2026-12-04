/* SushiFit — lógica. Todo se guarda en este dispositivo (localStorage). */
(() => {
  'use strict';

  const D = window.SUSHIFIT;
  const KEY = 'sushifit.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');

  /* ───────── Fechas (siempre locales, formato AAAA-MM-DD) ───────── */
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ymd = s => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };
  const parse = s => new Date(...ymd(s));
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const addMonths = (s, n) => {
    const d = parse(s), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return iso(d);
  };
  const diff = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
  const fmt = (s, o) => parse(s).toLocaleDateString('es-CL', o).replace(/\./g, '');
  const corto = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
  const largo = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  /* ───────── Estado ───────── */
  const S = { checks: {}, water: {}, meds: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* sin datos previos */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* modo privado */ } };

  let tab = 'hoy';
  let day = today();
  let followToday = true;
  const open = new Set();

  const isOn = (d, id) => !!(S.checks[d] && S.checks[d][id]);
  const toggle = (d, id) => {
    const c = S.checks[d] || (S.checks[d] = {});
    if (c[id]) delete c[id]; else c[id] = true;
    if (!Object.keys(c).length) delete S.checks[d];
    save();
  };

  /* ───────── Remedios ───────── */
  const cfg = m => {
    const o = S.meds[m.id] || {};
    return { inicio: 'inicio' in o ? o.inicio : m.inicio, momentos: o.momento ? [o.momento] : (m.momentos || []) };
  };
  const setMed = (id, patch) => { S.meds[id] = Object.assign({}, S.meds[id], patch); save(); };
  const fin = m => { const c = cfg(m); return c.inicio && m.meses ? addMonths(c.inicio, m.meses) : null; };
  const activo = (m, d) => { const c = cfg(m), f = fin(m); return !!c.inicio && c.inicio <= d && (!f || d < f); };
  const checkId = (m, mom) => (cfg(m).momentos.length > 1 ? `${m.id}@${mom}` : m.id);
  const nombre = m => m.nombre + (m.dosis && m.dosis !== m.toma ? ` <small>${m.dosis}</small>` : '');

  /* Semanales: toca si no hay registro en los 6 días anteriores. */
  const semanal = (m, d) => {
    const fechas = Object.keys(S.checks).filter(k => S.checks[k][m.id]).sort();
    const previa = fechas.filter(k => k < d).pop() || null;
    const ultima = fechas.filter(k => k <= d).pop() || null;
    const hecho = fechas.includes(d);
    const dias = previa ? diff(previa, d) : null;
    return {
      estado: hecho ? 'hecho' : (previa && dias < 7 ? 'espera' : 'toca'),
      previa, ultima, atraso: previa ? dias - 7 : 0,
      proxima: ultima ? addDays(ultima, 7) : null
    };
  };

  const cuenta = d => {
    let rh = 0, rt = 0, ch = 0, ct = 0;
    for (const m of D.remedios) {
      if (!activo(m, d)) continue;
      if (m.frecuencia === 'semanal') {
        const s = semanal(m, d);
        if (s.estado === 'espera') continue;
        rt++; if (s.estado === 'hecho') rh++;
      } else {
        for (const mom of cfg(m).momentos) { rt++; if (isOn(d, checkId(m, mom))) rh++; }
      }
    }
    for (const mo of D.momentos) if (D.comidas[mo.id]) { ct++; if (isOn(d, 'comida:' + mo.id)) ch++; }
    return { rh, rt, ch, ct, agua: S.water[d] || 0 };
  };

  /* ───────── Piezas de HTML ───────── */
  const ico = n => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const check = (on, label) => `<button class="check" role="checkbox" aria-checked="${on}" aria-label="${label}">${ico('check')}</button>`;
  const tile = (color, icono) => `<span class="tile tile--${color}">${ico(icono)}</span>`;
  const card = (titulo, lado, tono, cuerpo) =>
    `<section class="glass"><header class="head head--${tono}"><h2>${titulo}</h2>${lado ? `<span>${lado}</span>` : ''}</header>${cuerpo}</section>`;

  const filaRemedio = (m, mom, d) => {
    const id = checkId(m, mom), on = isOn(d, id);
    const sub = [m.toma, mom === 'once' && m.id === 'glafornil' ? 'con la once (cena)' : ''].filter(Boolean).join(' · ');
    return `<div class="row${on ? ' is-done' : ''}" data-id="${id}">${tile(m.color, m.icono)}
      <span class="row-text"><b>${nombre(m)}</b>${sub ? `<small>${sub}</small>` : ''}</span>${check(on, m.nombre)}</div>`;
  };

  const filaSemanal = (m, d) => {
    const s = semanal(m, d);
    let sub, cls = '', ctrl;
    if (s.estado === 'hecho') { sub = `${m.toma} · próxima: ${corto(s.proxima)}`; cls = ' is-done'; ctrl = check(true, m.nombre); }
    else if (s.estado === 'espera') { sub = `Al día · próxima: ${corto(s.proxima)}`; cls = ' is-locked'; ctrl = `<span class="check is-on" title="Ya registrada esta semana">${ico('check')}</span>`; }
    else {
      sub = !s.previa ? `${m.toma} · una vez por semana`
        : s.atraso === 0 ? `${m.toma} · toca hoy`
        : `${m.toma} · atrasada ${plural(s.atraso, 'día', 'días')}`;
      if (s.atraso > 0) cls = ' is-late';
      ctrl = check(false, m.nombre);
    }
    return `<div class="row${cls}" data-id="${m.id}">${tile(m.color, m.icono)}
      <span class="row-text"><b>${nombre(m)}</b><small>${sub}</small></span>${ctrl}</div>`;
  };

  const filaComida = (mo, c, d) => {
    const id = 'comida:' + mo.id, on = isOn(d, id), abierto = open.has(mo.id);
    return `<div class="row${on ? ' is-done' : ''}" data-id="${id}">${tile('glass', 'meal')}
      <span class="row-text"><b>Comida</b><small>${c.resumen}</small></span>
      <button class="more" data-more="${mo.id}" aria-expanded="${abierto}" aria-label="Ver pauta de ${mo.nombre}">${ico('chev')}</button>
      ${check(on, 'Comida: ' + mo.nombre)}</div>
      ${abierto ? `<ul class="detail">${c.elegir ? '<li class="hint" style="padding-left:0">Elige una</li>' : ''}${c.items.map(i => `<li>${i}</li>`).join('')}</ul>` : ''}`;
  };

  const gota = (n, llena) => `<button class="dropbtn${llena ? ' is-full' : ''}" data-water="${n}" aria-label="Vaso ${n}" aria-pressed="${llena}">
    <svg viewBox="0 0 24 30"><path class="body" d="M12 1.500C17 8 21.500 13.300 21.500 19a9.500 9.500 0 0 1-19 0C2.500 13.300 7 8 12 1.500z"/><path class="shine" d="M7 19.500c0-2.200 1-4.200 2.300-6"/></svg></button>`;

  /* ───────── Vista: Hoy ───────── */
  const vistaHoy = () => {
    const d = day;
    let h = '';

    const semanales = D.remedios.filter(m => m.frecuencia === 'semanal' && activo(m, d));
    if (semanales.length) h += card('Esta semana', 'Dosis semanales', 'teal', semanales.map(m => filaSemanal(m, d)).join(''));

    for (const mo of D.momentos) {
      const c = D.comidas[mo.id];
      const meds = D.remedios.filter(m => m.frecuencia === 'diaria' && activo(m, d) && cfg(m).momentos.includes(mo.id));
      if (!c && !meds.length) continue;
      h += card(mo.nombre, mo.hora, 'aqua', (c ? filaComida(mo, c, d) : '') + meds.map(m => filaRemedio(m, mo.id, d)).join(''));
    }

    const { vasos, mlPorVaso } = D.agua, n = S.water[d] || 0;
    const litros = v => (v * mlPorVaso / 1000).toLocaleString('es-CL', { maximumFractionDigits: 2 });
    h += card('Agua', `Meta: ${litros(vasos)} litros`, 'aqua',
      `<div class="water">${Array.from({ length: vasos }, (_, i) => gota(i + 1, i < n)).join('')}</div>
       <p class="water-note">${n ? `Llevas ${litros(n)} L · ${plural(n, 'vaso', 'vasos')} de ${mlPorVaso} ml` : `Toca una gota por cada vaso de ${mlPorVaso} ml`}</p>`);

    const pendientes = D.remedios.filter(m => !cfg(m).inicio);
    if (pendientes.length) {
      h += card('Por empezar', plural(pendientes.length, 'remedio', 'remedios'), 'silver', pendientes.map(m =>
        `<div class="row is-static">${tile(m.color, m.icono)}
          <span class="row-text"><b>${nombre(m)}</b><small>${m.indicacion}</small></span>
          <button class="btn btn--lime" data-start="${m.id}">Empecé ${d === today() ? 'hoy' : 'este día'}</button></div>`).join(''));
    }

    h += `<p class="foot">Tus marcas se guardan solo en este dispositivo.</p>`;
    return h;
  };

  /* ───────── Vista: Remedios ───────── */
  const tarjetaRemedio = m => {
    const c = cfg(m), t = today(), f = fin(m);
    let chip, barra = '', linea = '';

    if (!c.inicio) chip = `<span class="chip chip--silver">Por empezar</span>`;
    else if (c.inicio > t) chip = `<span class="chip chip--silver">Parte el ${corto(c.inicio)}</span>`;
    else if (f && t >= f) chip = `<span class="chip chip--silver">Terminado</span>`;
    else if (!m.meses) chip = `<span class="chip">Permanente</span>`;
    else {
      const total = diff(c.inicio, f), n = diff(c.inicio, t) + 1;
      chip = `<span class="chip chip--lime">Día ${n} de ${total}</span>`;
      barra = `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}"><i style="width:${Math.max(3, n / total * 100)}%"></i></div>`;
      linea = `Hasta el ${fmt(addDays(f, -1), { day: 'numeric', month: 'long', year: 'numeric' })}`;
    }
    if (m.frecuencia === 'semanal' && c.inicio) {
      const s = semanal(m, t);
      linea = [s.ultima ? `Última: ${corto(s.ultima)} · próxima: ${corto(s.proxima)}` : 'Sin registros todavía', linea].filter(Boolean).join(' · ');
    }

    const control = m.grupo === 'propio'
      ? `<label class="field">Momento <select data-momento="${m.id}">${D.momentos.map(mo =>
          `<option value="${mo.id}"${c.momentos[0] === mo.id ? ' selected' : ''}>${mo.nombre}</option>`).join('')}</select></label>`
      : `<label class="field">Inicio <input type="date" data-inicio="${m.id}" value="${c.inicio || ''}"></label>
         ${!c.inicio ? `<button class="btn btn--lime" data-start="${m.id}">Empecé hoy</button>` : ''}`;

    return `<article class="med">
      <div class="med-top">${tile(m.color, m.icono)}
        <span class="row-text"><b>${nombre(m)}</b><small>${m.indicacion}${m.grupo === 'receta' ? (m.meses ? ` · por ${plural(m.meses, 'mes', 'meses')}` : ' · permanente') : ''}</small></span>${chip}</div>
      ${barra}
      <div class="med-meta">${linea ? `<span>${linea}</span>` : ''}${control}</div>
    </article>`;
  };

  const vistaRemedios = () => {
    const grupo = g => D.remedios.filter(m => m.grupo === g).map(tarjetaRemedio).join('');
    return `<h1 class="page-title">Mis <b>remedios</b></h1>
      <p class="page-sub">Receta del ${fmt(D.fechaReceta, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      ${card('Receta', `${D.remedios.filter(m => m.grupo === 'receta').length} indicaciones`, 'aqua', grupo('receta'))}
      ${card('Mis suplementos', 'Todos los días', 'sun', grupo('propio'))}
      <p class="foot">Las dosis son las de tu receta. Cualquier cambio, con tu doctora.</p>`;
  };

  /* ───────── Vista: Pauta ───────── */
  const vistaPauta = () => {
    let h = `<h1 class="page-title">Pauta de <b>alimentación</b></h1>
      ${card('Objetivos', '', 'lime', `<ul class="list body">${D.objetivos.map(o => `<li>${o}</li>`).join('')}</ul>`)}`;
    for (const mo of D.momentos) {
      const c = D.comidas[mo.id];
      if (!c) continue;
      h += card(mo.nombre, mo.hora, 'aqua', `<div class="body">${c.elegir ? '<p class="hint">Elige una</p>' : ''}<ul class="list">${c.items.map(i => `<li>${i}</li>`).join('')}</ul></div>`);
    }
    h += card('Indicaciones generales', '', 'sun', `<ol class="tips body">${D.indicaciones.map(([t, x], i) =>
      `<li><span class="num">${i + 1}</span><span><b>${t}.</b> ${x}</span></li>`).join('')}</ol>`);
    return h;
  };

  /* ───────── Render ───────── */
  const orb = (id, parte, total, texto, sub) => {
    const el = $(id), p = total ? Math.min(1, parte / total) : 0;
    el.style.setProperty('--fill', (p * 100).toFixed(1) + '%');
    el.classList.toggle('is-empty', p === 0);
    $('b', el).textContent = texto;
    $('small', el).textContent = sub;
  };

  const hero = () => {
    const t = today(), c = cuenta(day), hora = new Date().getHours();
    const saludo = hora < 12 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
    $('#greet').innerHTML = day === t ? `${saludo}, <b>${D.nombre}</b>` : `Así fue tu <b>día</b>`;
    $('#datelabel').textContent = day === t ? `Hoy · ${largo(day)}` : day === addDays(t, -1) ? `Ayer · ${largo(day)}` : largo(day);
    $('#next').disabled = day >= t;
    orb('#orb-meds', c.rh, c.rt, c.rh, `de ${c.rt}`);
    orb('#orb-food', c.ch, c.ct, c.ch, `de ${c.ct}`);
    orb('#orb-water', c.agua, D.agua.vasos, (c.agua * D.agua.mlPorVaso / 1000).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 2 }), 'litros');
  };

  const render = popId => {
    $('#hero').hidden = tab !== 'hoy';
    document.querySelectorAll('.dock button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    view.innerHTML = tab === 'hoy' ? vistaHoy() : tab === 'remedios' ? vistaRemedios() : vistaPauta();
    if (tab === 'hoy') hero();
    if (popId) {
      const b = view.querySelector(`.row[data-id="${popId}"] button.check`);
      if (b) { b.classList.add('pop'); b.focus({ preventScroll: true }); }
    }
  };

  const ir = t => { tab = t; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); render(); window.scrollTo(0, 0); };
  const setDay = d => { day = d > today() ? today() : d; followToday = day === today(); render(); };
  const setWater = n => { const v = Math.max(0, Math.min(D.agua.vasos, n)); if (v) S.water[day] = v; else delete S.water[day]; save(); render(); };

  /* ───────── Eventos ───────── */
  view.addEventListener('click', e => {
    const t = e.target;
    const st = t.closest('[data-start]');
    if (st) { setMed(st.dataset.start, { inicio: tab === 'hoy' ? day : today() }); return render(); }
    const mo = t.closest('[data-more]');
    if (mo) { const id = mo.dataset.more; open.has(id) ? open.delete(id) : open.add(id); return render(); }
    const w = t.closest('[data-water]');
    if (w) { const n = +w.dataset.water; return setWater((S.water[day] || 0) === n ? n - 1 : n); }
    const r = t.closest('.row[data-id]');
    if (r && !r.classList.contains('is-locked')) { toggle(day, r.dataset.id); render(r.dataset.id); }
  });

  view.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.inicio) { setMed(t.dataset.inicio, { inicio: t.value || null }); render(); }
    if (t.dataset.momento) { setMed(t.dataset.momento, { momento: t.value }); }
  });

  $('.dock').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) ir(b.dataset.tab); });
  $('#prev').addEventListener('click', () => setDay(addDays(day, -1)));
  $('#next').addEventListener('click', () => setDay(addDays(day, 1)));
  $('#datelabel').addEventListener('click', () => setDay(today()));
  $('#orb-water').addEventListener('click', () => setWater((S.water[day] || 0) + 1));

  /* Al volver a la app otro día, saltar solo a "hoy". */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (followToday) day = today();
    render();
  });

  const TABS = ['hoy', 'remedios', 'pauta'];
  const delHash = () => location.hash.slice(1);
  window.addEventListener('hashchange', () => { const h = delHash(); if (TABS.includes(h) && h !== tab) ir(h); });

  if (TABS.includes(delHash())) tab = delHash();
  render();
})();
