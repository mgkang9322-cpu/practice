// 화면 위에 올라가는 글자/창(HTML)을 다루는 곳. 모든 게임이 같이 써요.
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('ko-KR');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 목숨 아이콘 (setLives의 두 번째 값: 'jet' | 'heart' | 'ball')
const ICONS = {
  jet: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 1.5l2.2 8.2 8.3 4.2v2.3l-8.3-1.6.7 4.6 2.3 1.6V22L12 20.4 7.5 22v-1.4l2.3-1.6.7-4.6-8.3 1.6v-2.3l8.3-4.2z" fill="currentColor"/></svg>',
  heart: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 21s-8.5-5.3-8.5-11.2C3.5 6.6 5.8 4.5 8.4 4.5c1.6 0 2.9.8 3.6 2 .7-1.2 2-2 3.6-2 2.6 0 4.9 2.1 4.9 5.3C20.5 15.7 12 21 12 21z" fill="currentColor"/></svg>',
  ball: '<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="8" fill="currentColor"/><circle cx="9" cy="9" r="2.4" fill="rgba(255,255,255,.65)"/></svg>',
};

// 키 모양 글자 만들기. keys: ['←','→','|','A','D'] ('|' 는 "또는" 글자)
function keycaps(keys) {
  return keys
    .map((k) => (k === '|' ? '<span class="or">또는</span>' : `<span class="key${k.length >= 3 ? ' wide' : ''}">${esc(k)}</span>`))
    .join('');
}

export const ui = {
  // ---------------- 게임 중 화면 정보 (HUD)
  setScore(n) {
    $('score').textContent = fmt(n);
  },
  // 가운데 칸: 예) setMid('LEVEL', 3) / setMid('DISTANCE', '350m')
  setMid(label, value) {
    $('midLabel').textContent = label;
    $('mid').textContent = value;
  },
  setBest(n) {
    $('best').textContent = fmt(n);
  },
  // 목숨: 예) setLives(3, 'heart')
  setLives(n, icon = 'jet') {
    $('lives').innerHTML = (ICONS[icon] || ICONS.jet).repeat(Math.max(0, n));
  },
  // 효과 표시줄(왼쪽 아래): [{ text:'방어막', frac:0.6(0~1, 남은 시간. 없으면 막대 없음), color:'#62e6ff' }] / 빈 배열이면 숨김
  setBuffs(list) {
    $('buffs').innerHTML = list
      .map(
        (b) =>
          `<div class="buff" style="--c:${b.color || '#62e6ff'}"><span>${esc(b.text)}</span>` +
          (b.frac != null ? `<i style="width:${Math.max(0, Math.min(1, b.frac)) * 100}%"></i>` : '') +
          '</div>'
      )
      .join('');
  },
  // 보스 체력바: setBoss({ name:'철갑 요새', frac:0.7 }) / setBoss(null) 으로 숨김
  setBoss(b) {
    const el = $('bossBar');
    if (!b) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    $('bossName').textContent = b.name;
    $('bossFill').style.width = Math.max(0, Math.min(1, b.frac)) * 100 + '%';
  },
  hud(on) {
    $('hud').classList.toggle('hidden', !on);
    $('hint').classList.toggle('hidden', !on);
    $('buffs').classList.toggle('hidden', !on);
    if (!on) $('bossBar').classList.add('hidden');
  },
  // 게임을 새로 시작할 때 HUD를 깨끗이 비워요(main.js가 불러요)
  resetHud(info) {
    this.setScore(0);
    this.setMid(info.hud?.mid || 'LEVEL', '1');
    this.setLives(0);
    this.setBuffs([]);
    this.setBoss(null);
  },
  setMute(m) {
    $('muteLabel').textContent = m ? '꺼짐' : '켜짐';
  },
  // 가운데에 커다랗게 떴다 사라지는 글자: banner('LEVEL 3') / banner('WARNING!', '#ff5050')
  banner(text, color = '') {
    const el = $('banner');
    el.textContent = text;
    el.style.color = color || '';
    el.style.textShadow = color ? `0 0 24px ${color}` : '';
    el.classList.remove('go');
    void el.offsetWidth; // 애니메이션을 처음부터 다시 재생
    el.classList.add('go');
  },
  // 화면 가장자리가 붉게 번쩍(맞았을 때)
  hitFlash() {
    const el = $('hitFx');
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  },
  // 화면 전체가 한 번 번쩍: flash('#ffffff')
  flash(color = '#ffffff') {
    const el = $('flashFx');
    el.style.background = color;
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  },

  // ---------------- 창 열고 닫기
  show(id) {
    $(id).classList.remove('hidden');
  },
  hide(id) {
    $(id).classList.add('hidden');
  },

  // ---------------- 게임 고르기 화면
  // games: [{ info, best }], sel: 지금 고른 칸, onPick(i): 카드를 눌렀을 때
  renderMenu(games, sel, onPick) {
    const box = $('menuCards');
    box.innerHTML = games
      .map(
        (g, i) =>
          `<button class="mcard${i === sel ? ' sel' : ''}" data-i="${i}" style="--accent:${g.info.color}">` +
          `<span class="num">${i + 1}</span><span class="genre">${esc(g.info.genre)}</span>` +
          `<b>${esc(g.info.name)}</b><p>${esc(g.info.tagline)}</p>` +
          `<span class="mbest">최고 점수 <em>${fmt(g.best)}</em></span></button>`
      )
      .join('');
    box.querySelectorAll('.mcard').forEach((el) => el.addEventListener('click', () => onPick(Number(el.dataset.i))));
  },

  // ---------------- 시작 전 조작법 설명 화면 (게임이 알려 준 info로 만들어요)
  showTitle(info, best) {
    const controls = info.controls
      .map(
        (c) =>
          `<div class="row"><div class="what">${esc(c.what)}<span class="how">${esc(c.how || '')}</span></div><div class="keys">${keycaps(c.keys)}</div></div>`
      )
      .join('');
    const rules = (info.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
    const legend = (info.legend || [])
      .map((e) => `<div class="enemy"><i style="background:${e.color}"></i><b>${esc(e.name)}</b>${e.points ? ' ' + esc(e.points) : ''}<span>${esc(e.desc)}</span></div>`)
      .join('');
    $('titleCard').style.setProperty('--accent', info.color);
    $('titleCard').innerHTML =
      `<h1>${esc(info.name)}<small>${esc(info.tag || '3D')}</small></h1>` +
      `<p class="sub">${esc(info.tagline)}</p>` +
      `<div class="grid">${controls}</div>` +
      (rules ? `<ul class="rules">${rules}</ul>` : '') +
      (legend ? `<div class="enemies">${legend}</div>` : '') +
      `<div class="best-line">내 최고 점수<b>${fmt(best)}</b></div>` +
      `<div class="foot"><div class="start">아무 키나 눌러 시작</div>` +
      `<div class="tiny">Esc : 게임 고르기로 돌아가기 · 시작하면 소리가 나와요</div></div>`;
    this.show('title');
  },

  // ---------------- 게임이 끝났을 때
  // { score, win, stats:[{label,value}], list, rank }
  showGameOver({ score, win, stats = [], list, rank }) {
    const t = $('goTitle');
    t.textContent = win ? 'ALL CLEAR!' : 'GAME OVER';
    t.className = win ? 'go-title win' : 'go-title';
    $('goStats').innerHTML =
      `<div class="big"><small>SCORE</small><b>${fmt(score)}</b></div>` +
      stats.map((s) => `<div><small>${esc(s.label)}</small><b>${esc(s.value)}</b></div>`).join('');
    $('goRecord').textContent = rank === 0 ? '🏆 새 최고 기록!' : rank > 0 ? `🎖 ${rank + 1}위 기록` : '';
    const ol = $('scoreList');
    ol.innerHTML = '';
    if (!list.length) ol.innerHTML = '<li class="empty">아직 기록이 없어요</li>';
    list.forEach((e, i) => {
      const li = document.createElement('li');
      if (i === rank) li.className = 'me';
      const d = new Date(e.ts || Date.now());
      li.innerHTML =
        `<span class="no">${i + 1}</span><span class="sc">${fmt(e.score)}</span>` +
        `<span class="lv">${esc(e.sub || '')}</span><span class="dt">${d.getMonth() + 1}/${d.getDate()}</span>`;
      ol.appendChild(li);
    });
    this.show('gameover');
  },
};
