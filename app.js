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
  const diaMes = s => fmt(s, { day: 'numeric', month: 'short' });
  const fechaLarga = s => fmt(s, { day: 'numeric', month: 'long', year: 'numeric' });
  const lunes = d => addDays(d, -((parse(d).getDay() + 6) % 7));
  const diasEntre = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d); return out; };

  /* ───────── Texto y números ───────── */
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const num = (n, dec = 1) => Number(n).toLocaleString('es-CL', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const signo = (n, dec = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n), dec);
  const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const litros = vasos => vasos * D.agua.mlPorVaso / 1000;

  /* ───────── Estado ───────── */
  const VACIO = () => ({ checks: {}, water: {}, meds: {}, peso: {}, diario: {}, stock: {}, respaldo: null });
  let S = VACIO();
  const cargar = datos => { S = Object.assign(VACIO(), datos); };
  try { cargar(JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* sin datos previos */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* modo privado */ } };

  let tab = 'hoy';
  let day = today();
  let followToday = true;
  let semana = null;            // lunes de la semana que se mira (null = la actual)
  let sub = null;               // sub-vista de Progreso: 'resumen'
  const rango = { desde: null, hasta: null };
  const open = new Set();       // pautas de comida abiertas
  const ajustando = new Set();  // remedios con el formulario abierto

  const isOn = (d, id) => !!(S.checks[d] && S.checks[d][id]);

  /* Diario: lo que anotas de cada día (sitio de la inyección, molestias, nota). */
  const dia = d => S.diario[d] || {};
  const setDia = (d, patch) => {
    const o = Object.assign({}, S.diario[d], patch);
    for (const k of Object.keys(o)) if (o[k] == null || o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k];
    if (Object.keys(o).length) S.diario[d] = o; else delete S.diario[d];
    save();
  };

  /* ───────── Remedios ───────── */
  const cfg = m => {
    const o = S.meds[m.id] || {};
    return {
      inicio: 'inicio' in o ? o.inicio : m.inicio,
      momentos: o.momento ? [o.momento] : (m.momentos || []),
      dosis: o.dosis != null ? o.dosis : m.dosis
    };
  };
  const setMed = (id, patch) => { S.meds[id] = Object.assign({}, S.meds[id], patch); save(); };
  const fin = m => { const c = cfg(m); return c.inicio && m.meses ? addMonths(c.inicio, m.meses) : null; };
  const activo = (m, d) => { const c = cfg(m), f = fin(m); return !!c.inicio && c.inicio <= d && (!f || d < f); };
  const checkId = (m, mom) => (cfg(m).momentos.length > 1 ? `${m.id}@${mom}` : m.id);
  const medDe = id => D.remedios.find(m => m.id === id.split('@')[0]);
  const nombre = m => { const ds = cfg(m).dosis; return m.nombre + (ds && ds !== m.toma ? ` <small>${esc(ds)}</small>` : ''); };

  const toggle = (d, id) => {
    const c = S.checks[d] || (S.checks[d] = {});
    const on = !c[id];
    if (on) c[id] = true; else delete c[id];
    if (!Object.keys(c).length) delete S.checks[d];
    const m = medDe(id);
    if (m) {
      const st = S.stock[m.id];
      if (st && m.porToma) st.n = Math.max(0, st.n + (on ? -m.porToma : m.porToma));
      if (m.bitacora) setDia(d, on ? { dosis: cfg(m).dosis } : { dosis: null, sitio: null });
    }
    save();
  };

  /* Stock: cuánto queda y para cuánto alcanza. */
  const stockDe = m => {
    const st = S.stock[m.id];
    if (!st || !m.porToma) return null;
    const tomasQuedan = Math.floor(st.n / m.porToma + 1e-9);
    if (m.frecuencia === 'semanal') return { n: st.n, alcance: plural(tomasQuedan, 'semana', 'semanas'), bajo: tomasQuedan <= 1 };
    const dias = Math.floor(tomasQuedan / Math.max(1, cfg(m).momentos.length));
    return { n: st.n, alcance: plural(dias, 'día', 'días'), bajo: dias <= 5 };
  };
  const textoStock = (m, st) => `Quedan ${st.n} ${m.unidad} · alcanza para ${st.alcance}`;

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

  /* Estado de un remedio semanal dentro de una semana de calendario. */
  const semanalEnSemana = (m, dias, t) => {
    const hecho = dias.find(d => isOn(d, m.id));
    if (hecho) return { estado: 'hecho', fecha: hecho };
    const validos = dias.filter(d => d <= t && activo(m, d));
    if (!validos.length) return null;
    const s = semanal(m, validos[validos.length - 1]);
    if (s.estado === 'espera') return { estado: 'espera', proxima: s.proxima };
    return { estado: dias[6] < t ? 'falto' : 'pendiente' };
  };

  const cuenta = (d, conSemanales = true) => {
    let rh = 0, rt = 0, ch = 0, ct = 0;
    for (const m of D.remedios) {
      if (!activo(m, d)) continue;
      if (m.frecuencia === 'semanal') {
        if (!conSemanales) continue;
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

  /* Tomas hechas y programadas de un remedio diario en una lista de días. */
  const tomas = (m, dias) => {
    let h = 0, n = 0;
    for (const d of dias) {
      if (!activo(m, d)) continue;
      for (const mom of cfg(m).momentos) { n++; if (isOn(d, checkId(m, mom))) h++; }
    }
    return { h, n };
  };

  const pesos = () => Object.keys(S.peso).sort().map(f => Object.assign({ f }, S.peso[f]));

  /* ───────── Piezas de HTML ───────── */
  const ico = n => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const check = (on, label) => `<button class="check" role="checkbox" aria-checked="${on}" aria-label="${label}">${ico('check')}</button>`;
  const tile = (color, icono) => `<span class="tile tile--${color}">${ico(icono)}</span>`;
  const card = (titulo, lado, tono, cuerpo) =>
    `<section class="glass"><header class="head head--${tono}"><h2>${titulo}</h2>${lado ? `<span>${lado}</span>` : ''}</header>${cuerpo}</section>`;
  const pick = (attr, valor, on) => `<button class="pick${on ? ' is-on' : ''}" ${attr}="${valor}" aria-pressed="${on}">${valor}</button>`;
  const estatica = (color, icono, titulo, subt, extra = '') =>
    `<div class="row is-static">${tile(color, icono)}<span class="row-text"><b>${titulo}</b>${subt ? `<small>${subt}</small>` : ''}</span>${extra}</div>`;

  const filaRemedio = (m, mom, d) => {
    const id = checkId(m, mom), on = isOn(d, id);
    const subt = [m.toma, mom === 'once' && m.id === 'glafornil' ? 'con la once (cena)' : ''].filter(Boolean).join(' · ');
    return `<div class="row${on ? ' is-done' : ''}" data-id="${id}">${tile(m.color, m.icono)}
      <span class="row-text"><b>${nombre(m)}</b>${subt ? `<small>${subt}</small>` : ''}</span>${check(on, m.nombre)}</div>`;
  };

  /* Dónde fue la aplicación: aparece al marcarla, para ir rotando. */
  const bloqueSitio = d => {
    const actual = dia(d).sitio;
    const antes = Object.keys(S.diario).filter(k => k < d && S.diario[k].sitio).sort().pop();
    return `<div class="sub">
      <p class="hint">¿Dónde te la pusiste?</p>
      <div class="picks">${D.sitios.map(s => pick('data-sitio', s, actual === s)).join('')}</div>
      ${antes ? `<p class="mini-note">La vez anterior: ${esc(S.diario[antes].sitio).toLowerCase()} (${corto(antes)})</p>` : ''}
    </div>`;
  };

  const filaSemanal = (m, d) => {
    const s = semanal(m, d);
    let subt, cls = '', ctrl;
    if (s.estado === 'hecho') { subt = `${m.toma} · próxima: ${corto(s.proxima)}`; cls = ' is-done'; ctrl = check(true, m.nombre); }
    else if (s.estado === 'espera') { subt = `Al día · próxima: ${corto(s.proxima)}`; cls = ' is-locked'; ctrl = `<span class="check is-on" title="Ya registrada esta semana">${ico('check')}</span>`; }
    else {
      subt = !s.previa ? `${m.toma} · una vez por semana`
        : s.atraso === 0 ? `${m.toma} · toca hoy`
        : `${m.toma} · atrasada ${plural(s.atraso, 'día', 'días')}`;
      if (s.atraso > 0) cls = ' is-late';
      ctrl = check(false, m.nombre);
    }
    return `<div class="row${cls}" data-id="${m.id}">${tile(m.color, m.icono)}
      <span class="row-text"><b>${nombre(m)}</b><small>${subt}</small></span>${ctrl}</div>
      ${m.bitacora && s.estado === 'hecho' ? bloqueSitio(d) : ''}`;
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

    const entreno = isOn(d, 'entreno');
    h += card('Entrenamiento', '', 'lime',
      `<div class="row${entreno ? ' is-done' : ''}" data-id="entreno">${tile('rose', 'gym')}
        <span class="row-text"><b>Fuerza</b><small>Después de entrenar, una comida o colación con proteínas</small></span>${check(entreno, 'Entrené fuerza')}</div>`);

    const { vasos, mlPorVaso } = D.agua, n = S.water[d] || 0;
    h += card('Agua', `Meta: ${num(litros(vasos), 0)} litros`, 'aqua',
      `<div class="water">${Array.from({ length: vasos }, (_, i) => gota(i + 1, i < n)).join('')}</div>
       <p class="water-note">${n ? `Llevas ${num(litros(n), n % 2 ? 2 : 1)} L · ${plural(n, 'vaso', 'vasos')} de ${mlPorVaso} ml` : `Toca una gota por cada vaso de ${mlPorVaso} ml`}</p>`);

    const x = dia(d), molestias = x.sintomas || [];
    h += card('¿Cómo te sentiste?', '', 'teal', `<div class="body feel">
      <p class="hint">Apetito</p>
      <div class="picks">${D.apetitos.map(a => pick('data-apetito', a, x.apetito === a)).join('')}</div>
      <p class="hint">Molestias</p>
      <div class="picks">${D.sintomas.map(s => pick('data-sintoma', s, molestias.includes(s))).join('')}</div>
      <label class="hint" for="nota">Nota del día</label>
      <textarea id="nota" data-nota rows="2" maxlength="500" placeholder="Algo que quieras contarle a tu doctora">${esc(x.nota || '')}</textarea>
      <p class="mini-note">Si algo es fuerte o no se te pasa, avísale a tu doctora.</p></div>`);

    const porComprar = D.remedios.filter(m => activo(m, d)).map(m => [m, stockDe(m)]).filter(([, st]) => st && st.bajo);
    if (porComprar.length) {
      h += card('Por comprar', 'Queda poco', 'sun', porComprar.map(([m, st]) =>
        estatica(m.color, m.icono, nombre(m), textoStock(m, st))).join(''));
    }

    const pendientes = D.remedios.filter(m => !cfg(m).inicio);
    if (pendientes.length) {
      h += card('Por empezar', plural(pendientes.length, 'remedio', 'remedios'), 'silver', pendientes.map(m =>
        estatica(m.color, m.icono, nombre(m), m.indicacion,
          `<button class="btn btn--lime" data-start="${m.id}">Empecé ${d === today() ? 'hoy' : 'este día'}</button>`)).join(''));
    }

    h += `<p class="foot">Tus marcas se guardan solo en este dispositivo.</p>`;
    return h;
  };

  /* ───────── Vista: Semana ───────── */
  const vistaSemana = () => {
    const t = today(), actual = lunes(t), ini = semana || actual;
    const dias = Array.from({ length: 7 }, (_, i) => addDays(ini, i));
    const valido = d => d >= D.fechaReceta && d <= t;
    const pasados = dias.filter(valido);
    const info = dias.map(d => (valido(d) ? cuenta(d, false) : null));
    const vivos = info.filter(Boolean);
    const suma = k => vivos.reduce((a, c) => a + c[k], 0);

    const semanales = D.remedios.filter(m => m.frecuencia === 'semanal')
      .map(m => [m, semanalEnSemana(m, dias, t)]).filter(([, s]) => s);
    let rh = suma('rh'), rt = suma('rt');
    for (const [, s] of semanales) {
      if (s.estado === 'hecho') { rh++; rt++; } else if (s.estado === 'falto') rt++;
    }
    const ch = suma('ch'), ct = suma('ct');
    const vasosDia = vivos.length ? suma('agua') / vivos.length : 0;
    const conRemedios = vivos.filter(c => c.rt);
    const completos = conRemedios.filter(c => c.rh === c.rt).length;
    const fuerza = pasados.filter(d => isOn(d, 'entreno')).length;

    const titulo = ini === actual ? 'Esta semana' : ini === addDays(actual, -7) ? 'Semana pasada' : 'Semana';
    const orbe = (tono, p, texto, subt, etiqueta) => `<figure>
      <div class="orb orb--${tono}${p ? '' : ' is-empty'}" style="--fill:${Math.min(100, p)}%"><i class="liquid"></i><span class="orb-text"><b>${texto}</b><small>${subt}</small></span></div>
      <figcaption>${etiqueta}</figcaption></figure>`;

    const mini = (c, parte, total, tono, etiqueta) => (!c || !total)
      ? `<span class="mini is-off" role="img" aria-label="${etiqueta}: sin datos"></span>`
      : `<span class="mini mini--${tono}${parte >= total ? ' is-full' : ''}" style="--fill:${Math.min(100, parte / total * 100).toFixed(0)}%" role="img" aria-label="${etiqueta}: ${parte} de ${total}"><i></i>${ico('check')}</span>`;
    const letras = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

    const cuadro = `<div class="week">
      <span></span>${dias.map((d, i) => `<button class="wday${d === t ? ' is-today' : ''}" data-goto="${d}"${valido(d) ? '' : ' disabled'} aria-label="Ver ${largo(d)}"><b>${letras[i]}</b><small>${parse(d).getDate()}</small></button>`).join('')}
      ${tile('lime', 'capsule')}${dias.map((d, i) => mini(info[i], info[i] && info[i].rh, info[i] && info[i].rt, 'lime', 'Remedios ' + corto(d))).join('')}
      ${tile('glass', 'meal')}${dias.map((d, i) => mini(info[i], info[i] && info[i].ch, info[i] && info[i].ct, 'sun', 'Comidas ' + corto(d))).join('')}
      ${tile('aqua', 'drop')}${dias.map((d, i) => mini(info[i], info[i] && info[i].agua, D.agua.vasos, 'aqua', 'Agua ' + corto(d))).join('')}
      ${tile('rose', 'gym')}${dias.map((d, i) => mini(info[i], isOn(d, 'entreno') ? 1 : 0, 1, 'rose', 'Fuerza ' + corto(d))).join('')}
    </div>
    <p class="water-note">${conRemedios.length
      ? `Días con todos tus remedios: <b>${completos} de ${conRemedios.length}</b> · Fuerza: <b>${plural(fuerza, 'día', 'días')}</b>`
      : 'Todavía no hay días registrados en esta semana'}</p>`;

    const filaSem = ([m, s]) => {
      const x = s.estado === 'hecho' ? dia(s.fecha) : {};
      const [subt, chip] = s.estado === 'hecho' ? [`Registrada el ${corto(s.fecha)}${x.sitio ? ' · ' + esc(x.sitio).toLowerCase() : ''}`, '<span class="chip chip--lime">Lista</span>']
        : s.estado === 'espera' ? [`Al día · próxima: ${corto(s.proxima)}`, '<span class="chip chip--lime">Al día</span>']
        : s.estado === 'pendiente' ? ['Pendiente esta semana', '<span class="chip chip--silver">Pendiente</span>']
        : ['Sin registro esta semana', '<span class="chip chip--silver">Sin registro</span>'];
      return estatica(m.color, m.icono, nombre(m), subt, chip);
    };

    const filaDia = m => {
      const { h, n } = tomas(m, pasados);
      if (!n) return '';
      return `<div class="row is-static">${tile(m.color, m.icono)}
        <span class="row-text"><b>${nombre(m)}</b><small>${h} de ${plural(n, 'toma', 'tomas')}</small>
          <span class="bar bar--slim"><i style="width:${h / n * 100}%"></i></span></span>
        <span class="chip${h === n ? ' chip--lime' : ''}">${pct(h, n)}%</span></div>`;
    };
    const diarios = D.remedios.filter(m => m.frecuencia === 'diaria').map(filaDia).join('');

    const ps = pesos();
    const pesoSemana = ps.filter(p => p.f >= dias[0] && p.f <= dias[6]).pop();
    const pesoAntes = pesoSemana ? ps.filter(p => p.f < pesoSemana.f).pop() : null;
    const filaPeso = pesoSemana
      ? estatica('aqua', 'chart', `${num(pesoSemana.kg)} kg`,
          `Registrado el ${corto(pesoSemana.f)}${pesoAntes ? ` · ${signo(pesoSemana.kg - pesoAntes.kg)} kg desde el ${diaMes(pesoAntes.f)}` : ''}`)
      : estatica('aqua', 'chart', 'Sin registro esta semana', 'Anótalo una vez por semana',
          '<button class="btn" data-ir="progreso">Registrar</button>');

    const cuentaMolestias = {};
    for (const d of pasados) for (const s of (dia(d).sintomas || [])) cuentaMolestias[s] = (cuentaMolestias[s] || 0) + 1;
    const molestias = D.sintomas.filter(s => cuentaMolestias[s]);

    return `<h1 class="page-title">Tu <b>semana</b></h1>
      <div class="datenav datenav--sky">
        <button class="round" data-week="-1"${ini <= lunes(D.fechaReceta) ? ' disabled' : ''} aria-label="Semana anterior">${ico('left')}</button>
        <button class="datelabel" data-week="0" title="Volver a esta semana">${titulo} · ${diaMes(ini)} – ${diaMes(dias[6])}</button>
        <button class="round" data-week="1"${ini >= actual ? ' disabled' : ''} aria-label="Semana siguiente">${ico('right')}</button>
      </div>
      <div class="orbs orbs--sky">
        ${orbe('lime', pct(rh, rt), pct(rh, rt) + '%', `${rh} de ${rt}`, 'Remedios')}
        ${orbe('sun', pct(ch, ct), pct(ch, ct) + '%', `${ch} de ${ct}`, 'Comidas')}
        ${orbe('aqua', vasosDia / D.agua.vasos * 100, num(litros(vasosDia)), 'litros al día', 'Agua')}
      </div>
      ${card('Día a día', `${diaMes(ini)} – ${diaMes(dias[6])}`, 'aqua', cuadro)}
      ${semanales.length ? card('Dosis semanales', '', 'teal', semanales.map(filaSem).join('')) : ''}
      ${card('Peso', '', 'aqua', filaPeso)}
      ${molestias.length ? card('Cómo te sentiste', '', 'teal', `<div class="body"><div class="picks picks--static">${molestias.map(s =>
        `<span class="pick">${s} · ${plural(cuentaMolestias[s], 'día', 'días')}</span>`).join('')}</div></div>`) : ''}
      ${diarios ? card('Por remedio', 'Tomas de la semana', 'lime', diarios) : ''}
      <p class="foot">Cuenta solo los días que ya pasaron, desde el inicio del tratamiento.</p>`;
  };

  /* ───────── Vista: Progreso ───────── */
  /* Línea de peso en el tiempo. Una sola serie y un solo eje; la tabla de abajo repite los datos. */
  const grafico = ps => {
    if (!ps.length) return `<p class="water-note" style="padding-top:16px">Aún no registras tu peso. Anótalo abajo, idealmente una vez por semana y a la misma hora.</p>`;
    const W = 320, H = 176, L = 40, R = 62, T = 26, B = 28;
    const kgs = ps.map(p => p.kg);
    let lo = Math.min(...kgs), hi = Math.max(...kgs);
    if (hi - lo < 2) { const medio = (hi + lo) / 2; lo = medio - 1; hi = medio + 1; }
    lo = Math.floor(lo - 0.25); hi = Math.ceil(hi + 0.25);
    const tramo = Math.max(1, diff(ps[0].f, ps[ps.length - 1].f));
    const x = p => (ps.length === 1 ? L + (W - L - R) / 2 : L + diff(ps[0].f, p.f) / tramo * (W - L - R));
    const y = kg => T + (hi - kg) / (hi - lo) * (H - T - B);
    const pts = ps.map(p => [x(p), y(p.kg)]);
    const linea = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const area = `${linea} L${pts[pts.length - 1][0].toFixed(1)} ${H - B} L${pts[0][0].toFixed(1)} ${H - B} Z`;
    const marcas = [hi, (hi + lo) / 2, lo];
    const ancla = px => (px < 80 ? 'start' : 'middle');

    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Peso en el tiempo: de ${num(ps[0].kg)} a ${num(ps[ps.length - 1].kg)} kilos">
      <defs><linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2aa5ee" stop-opacity=".38"/><stop offset="1" stop-color="#2aa5ee" stop-opacity="0"/></linearGradient></defs>
      ${marcas.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${num(v, v % 1 ? 1 : 0)}</text>`).join('')}
      <text x="${L}" y="${H - 8}" text-anchor="start">${diaMes(ps[0].f)}</text>
      ${ps.length > 1 ? `<text x="${W - R}" y="${H - 8}" text-anchor="middle">${diaMes(ps[ps.length - 1].f)}</text>` : ''}
      ${ps.length > 1 ? `<path class="area" d="${area}"/><path class="line" d="${linea}"/>` : ''}
      ${ps.map((p, i) => `<g class="pt${i === ps.length - 1 ? ' is-last' : ''}" tabindex="0" transform="translate(${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)})">
        <circle class="hit" r="14"/><circle class="dot" r="5"/>
        ${i === ps.length - 1 ? `<text class="lbl" x="10" y="4" text-anchor="start">${num(p.kg)} kg</text>` : `<text class="lbl" y="-11" text-anchor="${ancla(pts[i][0])}">${num(p.kg)} kg · ${diaMes(p.f)}</text>`}
        <title>${num(p.kg)} kg, ${corto(p.f)}</title></g>`).join('')}
    </svg>`;
  };

  const vistaProgreso = () => {
    const ps = pesos(), t = today();
    const primero = ps[0], ultimo = ps[ps.length - 1];
    const dato = (v, etiqueta) => `<div><b>${v}</b><small>${etiqueta}</small></div>`;
    const resumen = ps.length ? `<div class="stats">
        ${dato(num(primero.kg) + ' kg', 'Inicial · ' + diaMes(primero.f))}
        ${dato(num(ultimo.kg) + ' kg', 'Actual · ' + diaMes(ultimo.f))}
        ${dato(ps.length > 1 ? signo(ultimo.kg - primero.kg) + ' kg' : '—', 'Cambio')}
      </div>` : '';

    const formulario = `<form class="pesoform" data-peso>
        <label class="field field--col">Fecha <input type="date" name="fecha" value="${t}" max="${t}" required></label>
        <label class="field field--col">Peso (kg) <input type="number" name="kg" inputmode="decimal" step="0.1" min="30" max="300" placeholder="0,0" required></label>
        <label class="field field--col">Cintura (cm) <input type="number" name="cintura" inputmode="decimal" step="0.5" min="40" max="250" placeholder="opcional"></label>
        <button class="btn btn--lime" type="submit">Guardar</button>
      </form>`;

    const lista = ps.length ? `<table class="tabla tabla--pad"><thead><tr><th>Fecha</th><th class="n">Peso</th><th class="n">Cintura</th><th></th></tr></thead><tbody>
        ${ps.slice().reverse().slice(0, 10).map(p => `<tr><td>${corto(p.f)}</td><td class="n">${num(p.kg)} kg</td><td class="n">${p.cintura ? num(p.cintura) + ' cm' : '—'}</td>
          <td class="n"><button class="x" data-borrar-peso="${p.f}" aria-label="Borrar registro del ${corto(p.f)}">×</button></td></tr>`).join('')}
      </tbody></table>` : '';

    return `<h1 class="page-title">Tu <b>progreso</b></h1>
      ${card('Peso y medidas', ps.length ? plural(ps.length, 'registro', 'registros') : '', 'aqua', resumen + grafico(ps) + formulario + lista)}
      ${card('Resumen para tu doctora', '', 'teal', `<div class="body">
        <p>Tu cumplimiento, peso y molestias desde la última cita, en una página lista para mostrar o imprimir.</p>
        <div class="actions"><button class="btn" data-sub="resumen">Ver resumen</button></div></div>`)}
      ${card('Respaldo', '', 'silver', `<div class="body">
        <p>Tus datos viven solo en este dispositivo. Guarda una copia de vez en cuando; sirve también para pasarlos a otro celular.</p>
        <div class="actions">
          <button class="btn" data-exportar>Descargar respaldo</button>
          <label class="btn btn--silver">Restaurar desde archivo<input type="file" accept="application/json,.json" data-importar hidden></label>
        </div>
        <p class="mini-note">${S.respaldo ? `Último respaldo: ${fechaLarga(S.respaldo)}` : 'Todavía no has hecho un respaldo.'}</p></div>`)}`;
  };

  /* Resumen imprimible para llevar a la consulta. */
  const vistaResumen = () => {
    const t = today();
    const desde = rango.desde || D.fechaReceta;
    const hasta = rango.hasta && rango.hasta < t ? rango.hasta : t;
    const dias = desde <= hasta ? diasEntre(desde, hasta) : [];
    const ps = pesos().filter(p => p.f >= desde && p.f <= hasta);

    const diarios = D.remedios.filter(m => m.frecuencia === 'diaria').map(m => [m, tomas(m, dias)]).filter(([, r]) => r.n);
    const semanales = D.remedios.filter(m => m.frecuencia === 'semanal')
      .map(m => [m, dias.filter(d => isOn(d, m.id))]).filter(([m, f]) => f.length || dias.some(d => activo(m, d)));

    let ch = 0, ct = 0, vasos = 0, conMeta = 0, fuerza = 0;
    const molestias = {}, apetito = {}, notas = [];
    for (const d of dias) {
      const c = cuenta(d, false), x = dia(d);
      ch += c.ch; ct += c.ct; vasos += c.agua;
      if (c.agua >= D.agua.vasos) conMeta++;
      if (isOn(d, 'entreno')) fuerza++;
      for (const s of (x.sintomas || [])) molestias[s] = (molestias[s] || 0) + 1;
      if (x.apetito) apetito[x.apetito] = (apetito[x.apetito] || 0) + 1;
      if (x.nota) notas.push([d, x.nota]);
    }
    const hayMolestias = D.sintomas.filter(s => molestias[s]);
    const hayApetito = D.apetitos.filter(a => apetito[a]);

    const tabla = (cab, filas) => `<table class="tabla"><thead><tr>${cab.map((c, i) => `<th${i ? ' class="n"' : ''}>${c}</th>`).join('')}</tr></thead>
      <tbody>${filas.map(f => `<tr>${f.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

    const secPeso = ps.length
      ? `${ps.length > 1 ? `<p><b>${num(ps[0].kg)} kg → ${num(ps[ps.length - 1].kg)} kg</b> (${signo(ps[ps.length - 1].kg - ps[0].kg)} kg)</p>` : ''}
         ${tabla(['Fecha', 'Peso', 'Cintura'], ps.map(p => [corto(p.f), num(p.kg) + ' kg', p.cintura ? num(p.cintura) + ' cm' : '—']))}`
      : '<p>Sin registros de peso en este período.</p>';

    const secSemanales = semanales.map(([m, fechas]) => `<p><b>${m.nombre}</b>: ${fechas.length
      ? fechas.map(d => { const x = dia(d); return corto(d) + ([x.dosis, x.sitio].filter(Boolean).length ? ` (${[x.dosis, x.sitio].filter(Boolean).map(v => esc(v).toLowerCase()).join(', ')})` : ''); }).join(' · ')
      : 'sin registros'}</p>`).join('');

    return `<div class="noprint">
        <h1 class="page-title">Resumen para tu <b>doctora</b></h1>
        <div class="glass"><div class="body rangoform">
          <label class="field field--col">Desde <input type="date" data-rango="desde" value="${desde}" max="${t}"></label>
          <label class="field field--col">Hasta <input type="date" data-rango="hasta" value="${hasta}" max="${t}"></label>
          <button class="btn" data-imprimir>Imprimir o guardar PDF</button>
          <button class="btn btn--silver" data-sub="">Volver</button>
        </div></div>
      </div>
      <article class="glass informe">
        <header class="informe-head"><h2>Resumen de tratamiento</h2>
          <p>${D.nombre} · del ${fechaLarga(desde)} al ${fechaLarga(hasta)} (${plural(dias.length, 'día', 'días')})</p></header>
        <section><h3>Peso y medidas</h3>${secPeso}</section>
        <section><h3>Remedios diarios</h3>${diarios.length
          ? tabla(['Remedio', 'Tomas', 'Cumplimiento'], diarios.map(([m, r]) => [nombre(m), `${r.h} de ${r.n}`, pct(r.h, r.n) + '%']))
          : '<p>Sin tomas programadas en este período.</p>'}</section>
        ${semanales.length ? `<section><h3>Dosis semanales</h3>${secSemanales}</section>` : ''}
        <section><h3>Alimentación, agua y ejercicio</h3>
          ${tabla(['Ítem', 'Resultado'], [
            ['Comidas de la pauta', `${ch} de ${ct} (${pct(ch, ct)}%)`],
            ['Agua promedio', `${num(dias.length ? litros(vasos / dias.length) : 0)} L al día`],
            ['Días con la meta de agua', `${conMeta} de ${dias.length}`],
            ['Días de entrenamiento de fuerza', `${fuerza} de ${dias.length}`]
          ])}</section>
        <section><h3>Cómo me sentí</h3>
          ${hayMolestias.length ? tabla(['Molestia', 'Días'], hayMolestias.map(s => [s, molestias[s]])) : '<p>Sin molestias registradas.</p>'}
          ${hayApetito.length ? `<p><b>Apetito:</b> ${hayApetito.map(a => `${a.toLowerCase()} ${plural(apetito[a], 'día', 'días')}`).join(' · ')}</p>` : ''}
          ${notas.length ? `<h4>Notas</h4><ul class="notas">${notas.map(([d, n]) => `<li><b>${corto(d)}:</b> ${esc(n)}</li>`).join('')}</ul>` : ''}
        </section>
        <p class="informe-pie">Generado con SushiFit a partir de lo que registré yo mismo.</p>
      </article>`;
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
      linea = `Hasta el ${fechaLarga(addDays(f, -1))}`;
    }
    if (m.frecuencia === 'semanal' && c.inicio) {
      const s = semanal(m, t);
      linea = [s.ultima ? `Última: ${corto(s.ultima)} · próxima: ${corto(s.proxima)}` : 'Sin registros todavía', linea].filter(Boolean).join(' · ');
    }
    const st = stockDe(m);
    const abierto = ajustando.has(m.id);

    const formulario = !abierto ? '' : `<div class="med-form">
      ${m.grupo === 'propio'
        ? `<label class="field">Momento <select data-momento="${m.id}">${D.momentos.map(mo =>
            `<option value="${mo.id}"${c.momentos[0] === mo.id ? ' selected' : ''}>${mo.nombre}</option>`).join('')}</select></label>`
        : `<label class="field">Inicio <input type="date" data-inicio="${m.id}" value="${c.inicio || ''}"></label>
           <label class="field">Dosis <input type="text" data-dosis="${m.id}" value="${esc(c.dosis || '')}" maxlength="24" placeholder="sin dosis"></label>`}
      ${m.porToma ? `<label class="field">Me quedan <input type="number" data-stock="${m.id}" inputmode="numeric" min="0" step="1" value="${S.stock[m.id] ? S.stock[m.id].n : ''}" placeholder="—"> ${m.unidad}</label>` : ''}
      ${m.grupo === 'receta' ? '<p class="mini-note">Cambia la dosis solo si tu doctora te lo indicó.</p>' : ''}
    </div>`;

    return `<article class="med">
      <div class="med-top">${tile(m.color, m.icono)}
        <span class="row-text"><b>${nombre(m)}</b><small>${m.indicacion}${m.grupo === 'receta' ? (m.meses ? ` · por ${plural(m.meses, 'mes', 'meses')}` : ' · permanente') : ''}</small></span>${chip}</div>
      ${barra}
      <div class="med-meta">
        <span>${[linea, st ? `<span class="stockline${st.bajo ? ' is-low' : ''}">${textoStock(m, st)}</span>` : ''].filter(Boolean).join('<br>')}</span>
        <span class="med-actions">${!c.inicio ? `<button class="btn btn--lime" data-start="${m.id}">Empecé hoy</button>` : ''}
          <button class="btn btn--silver" data-ajustar="${m.id}" aria-expanded="${abierto}">${abierto ? 'Listo' : 'Ajustar'}</button></span>
      </div>
      ${formulario}
    </article>`;
  };

  const vistaRemedios = () => {
    const grupo = g => D.remedios.filter(m => m.grupo === g).map(tarjetaRemedio).join('');
    return `<h1 class="page-title">Mis <b>remedios</b></h1>
      <p class="page-sub">Receta del ${fechaLarga(D.fechaReceta)}</p>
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
  const orb = (id, parte, total, texto, subt) => {
    const el = $(id), p = total ? Math.min(1, parte / total) : 0;
    el.style.setProperty('--fill', (p * 100).toFixed(1) + '%');
    el.classList.toggle('is-empty', p === 0);
    $('b', el).textContent = texto;
    $('small', el).textContent = subt;
  };

  const hero = () => {
    const t = today(), c = cuenta(day), hora = new Date().getHours();
    const saludo = hora < 12 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
    $('#greet').innerHTML = day === t ? `${saludo}, <b>${D.nombre}</b>` : `Así fue tu <b>día</b>`;
    $('#datelabel').textContent = day === t ? `Hoy · ${largo(day)}` : day === addDays(t, -1) ? `Ayer · ${largo(day)}` : largo(day);
    $('#next').disabled = day >= t;
    orb('#orb-meds', c.rh, c.rt, c.rh, `de ${c.rt}`);
    orb('#orb-food', c.ch, c.ct, c.ch, `de ${c.ct}`);
    orb('#orb-water', c.agua, D.agua.vasos, num(litros(c.agua), c.agua % 2 ? 2 : 1), 'litros');
  };

  const VISTAS = { hoy: vistaHoy, semana: vistaSemana, progreso: () => (sub === 'resumen' ? vistaResumen() : vistaProgreso()), remedios: vistaRemedios, pauta: vistaPauta };
  const TABS = Object.keys(VISTAS);

  const render = popId => {
    $('#hero').hidden = tab !== 'hoy';
    document.querySelectorAll('.dock button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    view.innerHTML = VISTAS[tab]();
    if (tab === 'hoy') hero();
    if (popId) {
      const b = view.querySelector(`.row[data-id="${popId}"] button.check`);
      if (b) { b.classList.add('pop'); b.focus({ preventScroll: true }); }
    }
  };

  const ir = t => { tab = t; sub = null; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); render(); window.scrollTo(0, 0); };
  const setDay = d => { day = d > today() ? today() : d; followToday = day === today(); render(); };
  const setWater = n => { const v = Math.max(0, Math.min(D.agua.vasos, n)); if (v) S.water[day] = v; else delete S.water[day]; save(); render(); };

  let avisoT;
  const aviso = texto => {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = texto; el.classList.add('is-on');
    clearTimeout(avisoT); avisoT = setTimeout(() => el.classList.remove('is-on'), 2600);
  };

  /* ───────── Respaldo ───────── */
  const exportar = () => {
    S.respaldo = today(); save();
    const contenido = JSON.stringify({ app: 'sushifit', version: 1, exportado: new Date().toISOString(), datos: S }, null, 2);
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `sushifit-respaldo-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    render(); aviso('Respaldo descargado');
  };

  const importar = async archivo => {
    let j;
    try { j = JSON.parse(await archivo.text()); } catch (e) { j = null; }
    const ok = j && j.app === 'sushifit' && j.datos && typeof j.datos === 'object' && typeof j.datos.checks === 'object';
    if (!ok) return alert('Ese archivo no es un respaldo de SushiFit.');
    if (!confirm('Esto reemplaza los datos de este dispositivo por los del respaldo. ¿Continuar?')) return;
    cargar(j.datos); save(); render(); aviso('Respaldo restaurado');
  };

  /* ───────── Eventos ───────── */
  view.addEventListener('click', e => {
    const t = e.target, de = sel => t.closest(sel);
    let el;

    if ((el = de('[data-week]'))) {
      const paso = +el.dataset.week, actual = lunes(today());
      const nueva = paso ? addDays(semana || actual, 7 * paso) : actual;
      semana = nueva >= actual ? null : nueva;
      return render();
    }
    if ((el = de('[data-goto]'))) { const d = el.dataset.goto; ir('hoy'); return setDay(d); }
    if ((el = de('[data-ir]'))) return ir(el.dataset.ir);
    if ((el = de('[data-sub]'))) { sub = el.dataset.sub || null; render(); return window.scrollTo(0, 0); }
    if ((el = de('[data-start]'))) { setMed(el.dataset.start, { inicio: tab === 'hoy' ? day : today() }); return render(); }
    if ((el = de('[data-ajustar]'))) { const id = el.dataset.ajustar; ajustando.has(id) ? ajustando.delete(id) : ajustando.add(id); return render(); }
    if ((el = de('[data-more]'))) { const id = el.dataset.more; open.has(id) ? open.delete(id) : open.add(id); return render(); }
    if ((el = de('[data-water]'))) { const n = +el.dataset.water; return setWater((S.water[day] || 0) === n ? n - 1 : n); }
    if ((el = de('[data-sitio]'))) { const v = el.dataset.sitio; setDia(day, { sitio: dia(day).sitio === v ? null : v }); return render(); }
    if ((el = de('[data-apetito]'))) { const v = el.dataset.apetito; setDia(day, { apetito: dia(day).apetito === v ? null : v }); return render(); }
    if ((el = de('[data-sintoma]'))) {
      const v = el.dataset.sintoma, lista = dia(day).sintomas || [];
      setDia(day, { sintomas: lista.includes(v) ? lista.filter(s => s !== v) : lista.concat(v) });
      return render();
    }
    if ((el = de('[data-borrar-peso]'))) {
      const f = el.dataset.borrarPeso;
      if (confirm(`¿Borrar el registro del ${corto(f)}?`)) { delete S.peso[f]; save(); render(); }
      return;
    }
    if (de('[data-exportar]')) return exportar();
    if (de('[data-imprimir]')) return window.print();
    if ((el = de('.row[data-id]')) && !el.classList.contains('is-locked')) { toggle(day, el.dataset.id); render(el.dataset.id); }
  });

  view.addEventListener('input', e => {
    if (e.target.matches('[data-nota]')) setDia(day, { nota: e.target.value.trim() });
  });

  view.addEventListener('change', e => {
    const t = e.target, ds = t.dataset;
    if (ds.inicio) { setMed(ds.inicio, { inicio: t.value || null }); render(); }
    else if (ds.momento) setMed(ds.momento, { momento: t.value });
    else if (ds.dosis) { setMed(ds.dosis, { dosis: t.value.trim() }); render(); }
    else if (ds.stock) {
      if (t.value === '') delete S.stock[ds.stock];
      else S.stock[ds.stock] = { n: Math.max(0, Math.round(+t.value) || 0) };
      save(); render();
    }
    else if (ds.rango) { rango[ds.rango] = t.value || null; render(); }
    else if ('importar' in ds && t.files[0]) importar(t.files[0]);
  });

  view.addEventListener('submit', e => {
    if (!e.target.matches('[data-peso]')) return;
    e.preventDefault();
    const f = new FormData(e.target), fecha = f.get('fecha'), kg = parseFloat(f.get('kg')), cintura = parseFloat(f.get('cintura'));
    if (!fecha || !(kg > 0)) return;
    S.peso[fecha] = cintura > 0 ? { kg, cintura } : { kg };
    save(); render(); aviso('Peso guardado');
  });

  $('.dock').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) ir(b.dataset.tab); });
  $('#prev').addEventListener('click', () => setDay(addDays(day, -1)));
  $('#next').addEventListener('click', () => setDay(addDays(day, 1)));
  $('#datelabel').addEventListener('click', () => setDay(today()));
  $('#orb-water').addEventListener('click', () => setWater((S.water[day] || 0) + 1));

  /* Al volver a la app otro día, saltar solo a "hoy". No redibuja si estás escribiendo. */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (followToday) day = today();
    if (!view.contains(document.activeElement) || !document.activeElement.matches('input, textarea, select')) render();
  });

  const delHash = () => location.hash.slice(1);
  window.addEventListener('hashchange', () => { const h = delHash(); if (TABS.includes(h) && h !== tab) ir(h); });

  if (TABS.includes(delHash())) tab = delHash();
  render();

  /* Sin conexión: el service worker guarda una copia de la app. */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => { /* la app funciona igual sin él */ });
  }
})();
