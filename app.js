/* «Винный сеанс» — логика.
   Сценарий: ракорд 3-2-1 → титр 18+ → титр выбора сеанса → кадры плёнки.
   Кадр: зажать — проявить цвет; тап — история; тап по цене — экран бармену;
   смахнуть — титры «Что вы почувствовали?» и «Как вам?». В конце — афиша со званием. */
(() => {
  'use strict';
  const D = window.WINE, $ = (s, r = document) => r.querySelector(s);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tcsk2:' + k)) ?? d; } catch { return d; } },
                  set(k, v) { try { localStorage.setItem('tcsk2:' + k, JSON.stringify(v)); } catch {} } };
  const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
  const wait = ms => new Promise(r => setTimeout(r, RM ? Math.min(ms, 300) : ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const g = window.gsap;

  const el = { leader: $('#leader'), reel: $('#reel'), frames: $('#frames'), title: $('#title'), tin: $('#title-in'),
               poster: $('#poster'), order: $('#order'), hint: $('#hint') };
  let set = null, idx = 0, answers = [];

  /* ---------- Ракорд ---------- */
  async function leader() {
    if (RM) { el.leader.hidden = true; return; }
    const n = $('#leader-n'), sw = $('#sweep');
    for (const k of [3, 2, 1]) {
      n.textContent = k;
      const t0 = performance.now();
      await new Promise(res => {
        const f = t => {
          const p = Math.min(1, (t - t0) / 650), a = p * Math.PI * 2 - Math.PI / 2;
          const x = 150 + 150 * Math.cos(a), y = 150 + 150 * Math.sin(a);
          sw.setAttribute('d', p < .001 ? '' : `M150 150 L150 0 A150 150 0 ${p > .5 ? 1 : 0} 1 ${x} ${y} Z`);
          p < 1 ? requestAnimationFrame(f) : res();
        };
        requestAnimationFrame(f);
      });
    }
    g.to(el.leader, { opacity: 0, duration: .25, onComplete: () => el.leader.hidden = true });
    await wait(250);
  }

  /* ---------- Титры ---------- */
  const orn = '<svg class="title__orn2" viewBox="0 0 120 14" aria-hidden="true"><path d="M0 7h44M76 7h44M60 1l6 6-6 6-6-6z"/></svg>';
  function title(html, { onShow } = {}) {
    el.tin.innerHTML = html;
    el.title.hidden = false;
    if (!RM) g.fromTo(el.title.querySelector('.title__card'), { opacity: 0, scale: .96 }, { opacity: 1, scale: 1, duration: .45, ease: 'power2.out', clearProps: 'opacity,transform' });
    onShow && onShow();
    const first = el.tin.querySelector('button'); first && setTimeout(() => first.focus({ preventScroll: true }), 50);
  }
  function choose(html, options, cls = '') {
    return new Promise(res => {
      title(html + `<ul class="opts">${options.map((o, i) => `<li><button type="button" class="opt ${o.cls || cls}" data-i="${i}">${esc(o.label)}</button></li>`).join('')}</ul>`);
      el.tin.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => res({ i: +b.dataset.i, btn: b }), { once: true }));
    });
  }
  const hideTitle = () => { el.title.hidden = true; };

  async function ageGate() {
    if (store.get('age')) return true;
    const { i } = await choose(`<p class="title__k">Синематографъ «Иллюзионъ» · 1908</p><h2 class="title__h">Вам уже исполнилось восемнадцать?</h2>${orn}<p class="title__p">Сеанс с вином — только для взрослых зрителей.</p>`,
      [{ label: 'Да, мне есть 18' }, { label: 'Нет', cls: 'opt--small' }]);
    if (i === 1) { title(`<h2 class="title__h">До встречи!</h2>${orn}<p class="title__p">Загляните в ТЦСК на выставку или в кино — там вам всегда рады.</p>`); return false; }
    store.set('age', 1); return true;
  }

  async function pickSet() {
    const done = store.get('done', {});
    const { i } = await choose(`<p class="title__k">Пассажъ Второва · винный бар</p><h2 class="title__h">Выберите сеанс</h2>${orn}<p class="title__p">Три вина в каждом. Смахивайте кадры и отвечайте на титры.</p>`,
      D.sets.map(s => ({ label: `${s.roman}. ${s.name}${done[s.id] ? ' ✓' : ''}` })));
    return D.sets[i];
  }

  /* ---------- Плёнка ---------- */
  function frameHTML(w, n) {
    return `<div class="frame__pic">
      <div class="frame__bw" style="background-image:url(${w.photo})"></div>
      <div class="frame__color" style="background-image:url(${w.photo})"></div>
      <div class="frame__burn"></div>
      <span class="frame__no">№ ${String(n).padStart(2, '0')}</span>
      <span class="frame__stamp">отснято</span>
      <div class="frame__cap">
        <span class="frame__name">${esc(w.name)}</span>
        <span class="frame__meta">${esc(w.grape)} · ${esc(w.region)}${w.year ? ' · ' + w.year : ''}</span>
        <button type="button" class="frame__price" data-order>бокал ${w.price} ₽</button>
      </div>
      <div class="frame__story"><small>Из хроники</small><p>${esc(w.story)}</p><small>фото: ${esc(w.credit)} · изменено (ч/б)</small></div>
    </div>`;
  }

  function buildReel() {
    el.frames.innerHTML = '';
    // в DOM — текущий и следующий кадр, следующий «ждёт» позади
    for (let k = set.wines.length - 1; k >= idx; k--) {
      const f = document.createElement('article');
      f.className = 'frame'; f.dataset.i = k;
      f.setAttribute('aria-label', `${set.wines[k].name}. Зажмите, чтобы проявить цвет; смахните, чтобы оценить`);
      f.tabIndex = k === idx ? 0 : -1;
      f.innerHTML = frameHTML(set.wines[k], k + 1);
      if (k > idx) { f.style.scale = .92; f.style.translate = '0 14px'; f.style.opacity = k === idx + 1 ? .5 : 0; }
      el.frames.appendChild(f);
    }
    $('#reel-set').textContent = `${set.roman} · ${set.name}`;
    $('#reel-n').textContent = `кадр ${idx + 1} / ${set.wines.length}`;
    const cur = el.frames.lastElementChild;
    bindFrame(cur);
    if (!RM) g.from(cur, { y: 30, opacity: 0, duration: .5, ease: 'power3.out', clearProps: 'opacity,transform' });
    el.hint.hidden = idx > 0 && store.get('hinted');
  }

  function bindFrame(f) {
    const color = f.querySelector('.frame__color');
    let sx = 0, sy = 0, dx = 0, dy = 0, down = false, dragging = false, holdT = 0, r = { v: 0 }, devTween = null, t0 = 0;
    const setR = () => color.style.setProperty('--r', r.v + '%');
    const develop = on => {
      devTween && devTween.kill();
      devTween = g.to(r, { v: on ? 85 : 0, duration: on ? 1.4 : .6, ease: on ? 'power2.out' : 'power2.in', onUpdate: setR });
    };
    const pos = e => {
      const b = f.querySelector('.frame__pic').getBoundingClientRect();
      color.style.setProperty('--x', ((e.clientX - b.left) / b.width * 100) + '%');
      color.style.setProperty('--y', ((e.clientY - b.top) / b.height * 100) + '%');
    };

    f.addEventListener('pointerdown', e => {
      if (e.target.closest('[data-order]')) return;
      down = true; dragging = false; sx = e.clientX; sy = e.clientY; dx = dy = 0; t0 = performance.now();
      f.setPointerCapture(e.pointerId); pos(e);
      holdT = setTimeout(() => { if (!dragging) { develop(true); f.classList.add('is-holding'); } }, 160);
    });
    f.addEventListener('pointermove', e => {
      if (!down) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      if (!dragging && Math.hypot(dx, dy) > 10) { dragging = true; clearTimeout(holdT); }
      if (dragging) { g.set(f, { x: dx, y: dy * .25, rotation: dx / 18 }); }
      else pos(e);
    });
    const up = () => {
      if (!down) return; down = false; clearTimeout(holdT);
      const quick = performance.now() - t0 < 220;
      if (dragging && Math.abs(dx) > 90) return fling(f, Math.sign(dx));
      if (dragging) { g.to(f, { x: 0, y: 0, rotation: 0, duration: .5, ease: 'back.out(1.6)' }); develop(false); return; }
      if (quick && r.v < 5) { f.classList.toggle('is-story'); return; }
      develop(false);
    };
    f.addEventListener('pointerup', up);
    f.addEventListener('pointercancel', up);
    f.querySelector('[data-order]').addEventListener('click', e => { e.stopPropagation(); openOrder(set.wines[+f.dataset.i]); });
    f.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter') { e.preventDefault(); fling(f, e.key === 'ArrowLeft' ? -1 : 1); }
      if (e.key === ' ') { e.preventDefault(); develop(r.v < 40); }
    });
    f.focus({ preventScroll: true });
  }

  function fling(f, dir) {
    store.set('hinted', 1);
    g.to(f, { x: dir * innerWidth * 1.2, rotation: dir * 24, opacity: 0, duration: RM ? .01 : .45, ease: 'power2.in',
      onComplete: () => { f.remove(); ask(set.wines[idx]); } });
  }

  /* ---------- Вопросы после свайпа ---------- */
  async function ask(w) {
    const opts = shuffle(w.q.map((label, k) => ({ label, right: k === 0 })));
    const { i, btn } = await choose(`<p class="title__k">Кадр № ${String(idx + 1).padStart(2, '0')} · ${esc(w.grape)}</p><h2 class="title__h">Что вы почувствовали?</h2>${orn}`, opts);
    const right = opts[i].right;
    el.tin.querySelectorAll('.opt').forEach((b, k) => { b.disabled = true; if (opts[k].right) b.classList.add('is-right'); else if (k === i) b.classList.add('is-wrong'); });
    await wait(1000);

    const r = await choose(`<p class="title__k">${right ? 'В точку!' : 'Почти. Верно: ' + esc(w.q[0].toLowerCase())}</p><h2 class="title__h">Как вам?</h2>${orn}`,
      D.rate.map(label => ({ label })));
    r.btn.classList.add('is-pick');
    answers[idx] = { id: w.id, right, rate: r.i };
    store.set('run:' + set.id, answers);
    const verdict = ['Бывает. Следующий кадр — другой характер.', 'Достойно. Запомним.', 'Браво! Бармен будет рад вас видеть.'][r.i];
    await wait(350);
    title(`<h2 class="title__h">${verdict.split('. ')[0]}.</h2>${orn}<p class="title__p">${verdict.split('. ').slice(1).join('. ')}</p>`);
    await wait(1300);
    hideTitle();
    idx++;
    if (idx < set.wines.length) buildReel();
    else finale();
  }

  /* ---------- Звание ---------- */
  function rank() {
    const right = answers.filter(a => a.right).length, avg = answers.reduce((s, a) => s + a.rate, 0) / answers.length;
    let key = { garden: 'garden', europe: 'europe', illusion: 'cinephile' }[set.id];
    if (right === answers.length) key = 'sommelier';
    else if (avg >= 1.67) key = 'merchant';
    else if (avg <= .34) key = 'critic';
    else if (answers.every(a => a.rate === 1)) key = 'engineer';
    const best = answers.reduce((b, a) => a.rate > b.rate ? a : b, answers[0]);
    return { t: D.titles[key], right, best: set.wines.find(w => w.id === best.id) };
  }

  async function finale() {
    el.reel.hidden = true;
    title(`<p class="title__k">Сеанс окончен</p><h2 class="title__h" style="font-size:clamp(56px,18vw,86px)">Конецъ</h2>${orn}`);
    await wait(1500);
    hideTitle();
    const { t, right, best } = rank();
    const done = store.get('done', {}); done[set.id] = t.name; store.set('done', done);
    $('#p-title').textContent = t.name;
    $('#p-line').textContent = t.line;
    $('#p-text').textContent = t.text;
    $('#p-stats').textContent = `Ароматы: ${right} из ${answers.length} · сеанс «${set.name}»`;
    const img = $('#p-img'); img.style.backgroundImage = `url(${best.photo})`; img.style.filter = 'grayscale(1)';
    $('#p-cap').textContent = `Вино вечера: ${best.name}`;
    $('#p-order').onclick = () => openOrder(best);
    const txt = `Моё звание на винном сеансе в «Иллюзионе» ТЦСК — «${t.name}». А какое будет у вас?`;
    const url = location.href.split('#')[0];
    $('#p-vk').href = `https://vk.com/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(txt)}`;
    $('#p-max').href = `https://max.ru/:share?text=${encodeURIComponent(txt + ' ' + url)}`;
    $('#p-note').textContent = '';
    el.poster.hidden = false; el.poster.scrollTop = 0;
    if (!RM) {
      g.from('.poster > *', { opacity: 0, y: 16, duration: .6, stagger: .07, ease: 'power3.out', clearProps: 'opacity,transform' });
      g.to(img, { filter: 'grayscale(0)', duration: 2.2, delay: 1, ease: 'power1.inOut' });
    } else img.style.filter = 'none';
  }

  /* ---------- Картинка для сторис ---------- */
  async function story() {
    const { t, best } = rank();
    await document.fonts.ready;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const x = c.getContext('2d');
    x.fillStyle = '#0A0A09'; x.fillRect(0, 0, 1080, 1920);
    x.strokeStyle = '#ECEBE8'; x.lineWidth = 3; x.strokeRect(50, 50, 980, 1820); x.lineWidth = 1.5; x.strokeRect(68, 68, 944, 1784);
    x.fillStyle = 'rgba(236,235,232,.6)'; x.textAlign = 'center';
    x.font = '500 30px "Plex Mono", monospace'; x.fillText('СИНЕМАТОГРАФЪ «ИЛЛЮЗИОНЪ» · ТЦСК', 540, 190);
    x.font = 'italic 48px "Old Standard", serif'; x.fillText('В главной роли — я', 540, 300);
    x.fillStyle = '#ECEBE8'; x.font = '700 104px "Old Standard", serif';
    wrap(x, t.name, 540, 440, 900, 112);
    const im = new Image(); im.src = best.photo; await im.decode().catch(() => {});
    if (im.naturalWidth) x.drawImage(im, 270, 700, 540, 720);
    x.strokeRect(270, 700, 540, 720);
    x.fillStyle = 'rgba(236,235,232,.75)'; x.font = 'italic 40px "Old Standard", serif';
    wrap(x, 'Вино вечера: ' + best.name, 540, 1510, 880, 50);
    x.font = '500 28px "Plex Mono", monospace'; x.fillText('ПАССАЖ ВТОРОВА · ТОМСК', 540, 1760);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'tcsk-zvanie.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: t.name }); return; } catch {}
    }
    const u = URL.createObjectURL(blob);
    $('#p-note').innerHTML = `Сохраните картинку и выложите в сторис:<br><a href="${u}" download="tcsk-zvanie.png"><img src="${u}" alt="Афиша со званием «${esc(t.name)}»"></a>`;
  }
  function wrap(x, s, cx, y, max, lh) {
    const words = s.split(' '); let line = '', lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line); lines.forEach((l, i) => x.fillText(l, cx, y + i * lh));
  }

  /* ---------- Экран бармену ---------- */
  let lastFocus = null;
  function openOrder(w) {
    lastFocus = document.activeElement;
    $('#o-img').style.backgroundImage = `url(${w.photo})`;
    $('#o-name').textContent = w.name;
    $('#o-meta').textContent = `${w.grape} · ${w.region}${w.year ? ' · ' + w.year : ''}`;
    $('#o-price').textContent = `бокал — ${w.price} ₽`;
    el.order.hidden = false; $('#o-close').focus();
    if (!RM) g.from(el.order, { opacity: 0, duration: .3, clearProps: 'opacity' });
  }
  $('#o-close').addEventListener('click', () => { el.order.hidden = true; lastFocus && lastFocus.focus && lastFocus.focus(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !el.order.hidden) $('#o-close').click(); });

  /* ---------- Старт ---------- */
  function start(s) {
    set = s; idx = 0; answers = [];
    history.replaceState(null, '', '#' + s.id);
    hideTitle(); el.poster.hidden = true; el.reel.hidden = false;
    buildReel();
  }
  $('#p-again').addEventListener('click', async () => { el.poster.hidden = true; start(await pickSet()); });
  $('#p-story').addEventListener('click', story);

  $('#credits').innerHTML = D.sets.flatMap(s => s.wines).map(w => `<li>${esc(w.name)} — ${esc(w.credit)}, Wikimedia Commons; изменено (ч/б, кадрирование)</li>`).join('');

  (async () => {
    await leader();
    if (!(await ageGate())) return;
    const fromHash = D.sets.find(s => '#' + s.id === location.hash);
    start(fromHash || await pickSet());
  })();
})();
