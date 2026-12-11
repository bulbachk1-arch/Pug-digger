const NL = String.fromCharCode(10);
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const modal = document.getElementById('modal');
const msgLog = document.getElementById('msg-log');

const state = {
  scene: 'flat',
  isNight: false,
  money: 400,
  wanted: 0,
  pug: { x: 140, y: 435, dir: 1, walkFrame: 0 },
  outfit: 'classic',
  tools: { boltCutter: false, screwdriver: false, lockpick: false, balaclava: false },
  inv: new Array(),
  collection: new Array(),
  photos: new Array(),
  streetSector: 0,
  selectedHouse: 1,
  roofLockedBehind: false,
  graffitiMode: false,
  paintColor: '#ff3333',
  graffitiStrokes: {},
  isDrawing: false,
  bunkerCrates: new Array(),
  guard: { x: 830, dir: -1, alert: false, turnTimer: 0 },
  shopGuard: { x: 560, dir: 1 },
  shopItems: new Array(),
  lockProgress: 0,
  bike: { angle: 12, score: 0, roadOffset: 0 },
  tower: { height: 0, guardX: 520, guardDir: 1 },
  tiktokIndex: 0,
  tiktokPosts: new Array(
    { author: '@pug_digger', title: 'Залез в старое ББ-42 мимо охраны и хабарнул ДП-5В!', likes: 184 },
    { author: '@roof_king', title: 'Закат с крыши 16-этажки после вскрытия замка болторезом', likes: 342 },
    { author: '@bmx_pug', title: 'Тяну вилли на заднем колесе по проспекту без рук!', likes: 129 },
    { author: '@tower_climb', title: 'Залез на радиовышку 120м за городом ночью!', likes: 510 },
    { author: '@tagger_99', title: 'Оставил свежий тег на гаражах и ушёл от бабок', likes: 97 }
  )
};

const LOOT_TYPES = new Array(
  { name: 'Противогаз ГП-5', price: 450, color: '#8a9a86' },
  { name: 'Противогаз ГП-7', price: 850, color: '#2d332d' },
  { name: 'Аптечка АИ-2', price: 300, color: '#ff6600' },
  { name: 'Дозиметр ДП-5В', price: 1200, color: '#556b2f' },
  { name: 'Плащ ОЗК', price: 650, color: '#4a5d4e' },
  { name: 'Табличка Убежище', price: 500, color: '#2b6cb0' }
);

const SHOP_PRODUCTS = new Array(
  { name: 'Энергетик', color: '#38a169' },
  { name: 'Кофе', color: '#744210' },
  { name: 'Сыр', color: '#ecc94b' },
  { name: 'Колбаса', color: '#e53e3e' },
  { name: 'Шоколад', color: '#553c9a' },
  { name: 'Газява', color: '#3182ce' },
  { name: 'Хрумка', color: '#dd6b20' }
);

function log(t) { msgLog.textContent = t; }

function updateHUD() {
  const names = {
    flat: 'Квартира (9 эт.)',
    intercom: 'Подъезд',
    street: 'Район (' + (state.streetSector + 1) + '/7)',
    shop: 'Пятёрочка',
    bunker: 'ББ-42 (Убежище)',
    roof_lock: 'Чердак Дома №' + state.selectedHouse,
    roof: 'Крыша Дома №' + state.selectedHouse,
    bike: 'Стант на велике',
    tower: 'Вышки за городом'
  };
  const stars = state.wanted > 0 ? '★'.repeat(state.wanted) : 'Нет';
  document.getElementById('hud-left').textContent = names[state.scene] + ' | ' + (state.isNight ? 'Ночь' : 'День');
  document.getElementById('hud-right').textContent = state.money + '₽ | Розыск: ' + stars + ' | Рюкзак: ' + state.inv.length;
}

const input = { left: false, right: false, holdAct: false };

function bindHold(id, prop, onTap) {
  const el = document.getElementById(id);
  const start = function(e) { e.preventDefault(); input[prop] = true; if (onTap) onTap(); };
  const end = function(e) { e.preventDefault(); input[prop] = false; };
  el.addEventListener('touchstart', start, { passive: false });
  el.addEventListener('touchend', end, { passive: false });
  el.addEventListener('mousedown', start);
  el.addEventListener('mouseup', end);
  el.addEventListener('mouseleave', end);
}

bindHold('btn-left', 'left');
bindHold('btn-right', 'right');
bindHold('btn-act', 'holdAct', function() { if (modal.style.display !== 'flex') interact(); });

window.addEventListener('keydown', function(e) {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
  if (e.code === 'Space') input.holdAct = true;
  if (e.code === 'KeyE' && modal.style.display !== 'flex') interact();
});
window.addEventListener('keyup', function(e) {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
  if (e.code === 'Space') input.holdAct = false;
});

function toggleNight() {
  state.isNight = !state.isNight;
  log(state.isNight ? 'Наступила ночь. Осторожнее с патрулями полиции!' : 'Наступил день.');
  updateHUD();
}

function getCanvasPos(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: (cx - r.left) * (canvas.width / r.width), y: (cy - r.top) * (canvas.height / r.height) };
}

function getStrokeKey() { return state.scene + '_' + state.streetSector + '_' + state.selectedHouse; }

function startDraw(x, y) {
  if (!state.graffitiMode) return;
  if (!(state.scene === 'roof' || (state.scene === 'street' && state.streetSector === 1))) {
    log('Рисовать граффити можно только на крышах и на гаражах!');
    return;
  }
  state.isDrawing = true;
  const k = getStrokeKey();
  if (!state.graffitiStrokes[k]) state.graffitiStrokes[k] = new Array();
  state.graffitiStrokes[k].push({ color: state.paintColor, points: new Array(getCanvasPos(x, y)) });
}

function moveDraw(x, y) {
  if (!state.isDrawing || !state.graffitiMode) return;
  const k = getStrokeKey();
  const s = state.graffitiStrokes[k];
  const last = s.at(s.length - 1);
  last.points.push(getCanvasPos(x, y));
  if (state.scene === 'street' && Math.random() < 0.008) {
    state.isDrawing = false;
    toggleGraffiti(false);
    const phrases = new Array('Ах ты вандал мохнатый! Всю стену измазал!', 'Щас полицию вызову, хулиган!', 'Убирайся отсюда, паразит!');
    if (!state.tools.balaclava) state.wanted = Math.min(3, state.wanted + 1);
    updateHUD();
    showModal('Бабка спалила за граффити!', phrases.at(Math.floor(Math.random() * phrases.length)) + NL + 'Бабка огрела тебя клюкой! Беги!', new Array({ text: 'Убежать', action: closeModal }));
  }
}

canvas.addEventListener('touchstart', function(e) { if (state.graffitiMode) { e.preventDefault(); const t = e.touches.item(0); startDraw(t.clientX, t.clientY); } }, { passive: false });
canvas.addEventListener('touchmove', function(e) { if (state.graffitiMode) { e.preventDefault(); const t = e.touches.item(0); moveDraw(t.clientX, t.clientY); } }, { passive: false });
canvas.addEventListener('touchend', function() { state.isDrawing = false; });
canvas.addEventListener('mousedown', function(e) { startDraw(e.clientX, e.clientY); });
canvas.addEventListener('mousemove', function(e) { moveDraw(e.clientX, e.clientY); });
window.addEventListener('mouseup', function() { state.isDrawing = false; });

function setPaint(c) { state.paintColor = c; }
function toggleGraffiti(force) {
  state.graffitiMode = force !== undefined ? force : !state.graffitiMode;
  document.getElementById('graffiti-bar').style.display = state.graffitiMode ? 'flex' : 'none';
  log(state.graffitiMode ? 'Води пальцем по стене или парапету, чтобы рисовать тег!' : 'Баллончик убран.');
}

function takePhoto() {
  let title = 'Уличный снимок';
  if (state.scene === 'roof') title = 'Крыша Дома №' + state.selectedHouse + ' + Тег';
  else if (state.scene === 'tower') title = 'Вид с загородной вышки (' + Math.floor(state.tower.height) + 'м)';
  else if (state.scene === 'street' && state.streetSector === 1) title = 'Граффити на гаражах';
  state.photos.push({ title: title, time: state.isNight ? 'Ночь' : 'День' });
  log('Снимок сохранён в альбом: ' + title);
}

function interact() {
  const px = state.pug.x;
  if (state.scene === 'flat') {
    if (px < 240) openComputer('avito');
    else if (px < 440) openWardrobe();
    else if (px < 650) {
      const list = state.collection.length ? state.collection.map(function(i) { return '• ' + i.name; }).join(NL) : 'Полка пуста. Выйди в город и сходи в ББ!';
      showModal('Коллекционная полка', list, new Array({ text: 'Закрыть', action: closeModal }));
    } else if (px < 810) {
      showModal('Телевизор', 'Новости района: В панельных домах усилили контроль чердаков, а в ББ-42 поставили новую охрану.', new Array({ text: 'Выключить', action: closeModal }));
    } else {
      state.scene = 'intercom';
      state.pug.x = 220;
      log('Ты спустился на лифте в подъезд. Иди направо на улицу.');
      updateHUD();
    }
  } else if (state.scene === 'intercom') {
    if (px < 380) {
      showModal('Домофон подъезда', 'Введи код квартиры (42), чтобы вернуться на 9 этаж:', new Array(
        { text: 'Ввести 42 (Домой)', action: function() { closeModal(); enterFlat(); } },
        { text: 'Отмена', action: closeModal }
      ));
    } else {
      state.scene = 'street';
      state.streetSector = 0;
      state.pug.x = 140;
      log('Ты вышел во двор. Иди направо через улицы к объектам.');
      updateHUD();
    }
  } else if (state.scene === 'street') {
    if (state.streetSector === 0 && px < 260) { state.scene = 'intercom'; state.pug.x = 640; updateHUD(); }
    else if (state.streetSector === 2 && px > 360 && px < 660) enterShop();
    else if (state.streetSector === 3 && px > 420 && px < 680) enterBunker();
    else if (state.streetSector === 4 && px > 350 && px < 680) openHouseSelect();
    else if (state.streetSector === 5 && px > 380 && px < 650) startBikeStunt();
    else if (state.streetSector === 6 && px > 400 && px < 680) enterTowerZone();
  } else if (state.scene === 'shop') {
    let took = false;
    state.shopItems.forEach(function(it) {
      if (!it.taken && Math.abs(px - it.x) < 55) {
        it.taken = true;
        took = true;
        state.inv.push({ name: it.name, price: 120 });
        log('Украден товар: ' + it.name + '!');
        updateHUD();
        if (Math.abs(state.shopGuard.x - px) < 230) {
          if (!state.tools.balaclava) state.wanted = Math.min(3, state.wanted + 1);
          log('Охранник заметил кражу! Беги к выходу слева!');
        }
      }
    });
    if (!took && px < 140) { state.scene = 'street'; state.streetSector = 2; state.pug.x = 500; updateHUD(); }} else if (state.scene === 'bunker') {
let opened = false;
state.bunkerCrates.forEach(function(c) {
if (!c.opened && Math.abs(px - c.x) < 65) {
c.opened = true;
opened = true;
state.inv.push(c.loot);
log('Вскрыт ящик! Найден хабар: ' + c.loot.name);
updateHUD();
if (Math.random() < (state.tools.lockpick ? 0.2 : 0.5)) {
state.guard.dir = state.pug.x < state.guard.x ? -1 : 1;
state.guard.alert = true;
log('Охранник услышал шум и обернулся! БЕГИ К ГЕРМОДВЕРИ!');
}
}
});
if (!opened && px < 150) {
const chased = state.guard.alert;
state.scene = 'street';
state.streetSector = 3;
state.pug.x = 540;
if (chased && !state.tools.balaclava) state.wanted = Math.min(3, state.wanted + 1);
log(chased ? 'Охранник вызвал ЧОП — беги домой!' : 'Ты тихо выбрался из ББ с добычей!');
updateHUD();
}
} else if (state.scene === 'roof') {
if (px < 180) {
if (state.roofLockedBehind) {
showModal('Чердак закрыт!', 'Выход с крыши заперли снаружи! Беги вправо к пожарной лестнице!', new Array({ text: 'Понял', action: closeModal }));
} else {
state.scene = 'street';
state.streetSector = 4;
state.pug.x = 500;
updateHUD();
}
} else if (px > 850 && state.roofLockedBehind) {
state.roofLockedBehind = false;
state.scene = 'street';
state.streetSector = 4;
state.pug.x = 500;
log('Ты спустился по пожарной лестнице!');
updateHUD();
}
} else if (state.scene === 'bike') {
document.getElementById('stunt-ui').style.display = 'none';
state.scene = 'street';
state.streetSector = 5;
state.pug.x = 500;
log('Очки станта: ' + Math.floor(state.bike.score));
updateHUD();
} else if (state.scene === 'tower') {
if (px < 140) { state.scene = 'street'; state.streetSector = 6; state.pug.x = 520; updateHUD(); }
else if (px > 680 && px < 860) {
state.tower.height = Math.min(120, state.tower.height + 30);
log('Высота на радиовышке: ' + state.tower.height + 'м. Нажми 📸 для фото!');
}
}
}
function enterFlat() {
state.scene = 'flat';
state.pug.x = 780;
state.wanted = 0;
if (state.inv.length > 0) {
state.collection.push.apply(state.collection, state.inv);
log('Дома! На полку выставлено: ' + state.inv.length + ' предм. Розыск сброшен.');
state.inv = new Array();
} else log('Ты дома на 9 этаже.');
updateHUD();
}
function openWardrobe() {
const btns = new Array(
{ text: 'Обычный мопс', action: function() { state.outfit = 'classic'; closeModal(); } },
{ text: 'Худи диггера', action: function() { state.outfit = 'digger'; closeModal(); } }
);
if (state.tools.balaclava) btns.push({ text: 'Балаклава (Скрытность)', action: function() { state.outfit = 'balaclava'; closeModal(); } });
btns.push({ text: 'Закрыть шкаф', action: closeModal });
showModal('Раздевалка мопса', 'Выбери одежду для вылазки:', btns);
}
function openComputer(tab) {
const nav = new Array(
{ text: '🛒 Авито', action: function() { openComputer('avito'); } },
{ text: '📱 МопсТок', action: function() { openComputer('tiktok'); } },
{ text: '🫧 Антистрессы', action: function() { openComputer('antistress'); } },
{ text: 'Выйти', action: closeModal }
);
if (tab === 'avito') {
const sellBtns = state.collection.map(function(item, idx) {
return { text: 'Продать ' + item.name + ' (+' + item.price + '₽)', action: function() { state.money += item.price; state.collection.splice(idx, 1); updateHUD(); openComputer('avito'); } };
});
const buyBtns = new Array();
if (!state.tools.balaclava) buyBtns.push({ text: 'Купить Балаклаву (350₽)', action: function() { if (state.money >= 350) { state.money -= 350; state.tools.balaclava = true; state.outfit = 'balaclava'; updateHUD(); openComputer('avito'); } } });
if (!state.tools.boltCutter) buyBtns.push({ text: 'Купить Болторез (600₽)', action: function() { if (state.money >= 600) { state.money -= 600; state.tools.boltCutter = true; updateHUD(); openComputer('avito'); } } });
if (!state.tools.screwdriver) buyBtns.push({ text: 'Купить Отвёртку (250₽)', action: function() { if (state.money >= 250) { state.money -= 250; state.tools.screwdriver = true; updateHUD(); openComputer('avito'); } } });
if (!state.tools.lockpick) buyBtns.push({ text: 'Купить Отмычку (400₽)', action: function() { if (state.money >= 400) { state.money -= 400; state.tools.lockpick = true; updateHUD(); openComputer('avito'); } } });
showModal('ПК: Авито (Снаряжение и Хабар)', 'Баланс: ' + state.money + '₽', buyBtns.concat(sellBtns).concat(nav));
} else if (tab === 'tiktok') {
const post = state.tiktokPosts.at(state.tiktokIndex % state.tiktokPosts.length);
const postBtns = new Array(
{ text: '❤️ Лайк (' + post.likes + ')', action: function() { post.likes++; openComputer('tiktok'); } },
{ text: '⬇️ Следующее видео', action: function() { state.tiktokIndex++; openComputer('tiktok'); } }
);
if (state.photos.length > 0) {
const lp = state.photos.at(state.photos.length - 1);
postBtns.push({ text: '📤 Запостить фото: ' + lp.title, action: function() {
state.tiktokPosts.unshift({ author: '@you_pug', title: lp.title + ' (' + lp.time + ')', likes: 25 });
state.tiktokIndex = 0;
openComputer('tiktok');
} });
}
showModal('ПК: МопсТок', 'Автор: ' + post.author + NL + '«' + post.title + '»' + NL + 'Лайков: ' + post.likes, postBtns.concat(nav));
} else if (tab === 'antistress') {
showModal('ПК: Симулятор Поп-Ит', 'Нажимай на пупырки, чтобы расслабиться!', nav);
const grid = document.createElement('div');
grid.className = 'pop-grid';
for (let i = 0; i < 15; i++) {
const d = document.createElement('div');
d.className = 'pop-dot';
d.onclick = function() { d.classList.toggle('popped'); };
grid.appendChild(d);
}
modal.insertBefore(grid, modal.lastChild);
}
}
function enterShop() {
state.scene = 'shop';
state.pug.x = 120;
state.shopGuard = { x: 560, dir: 1 };
state.shopItems = SHOP_PRODUCTS.map(function(p, idx) { return { name: p.name, color: p.color, x: 250 + idx * 98, taken: false }; });
log('Ты в Пятёрочке! Воруй продукты [ДЕЙСТВ.], пока 1 охранник отвернулся!');
updateHUD();
}
function enterBunker() {
state.scene = 'bunker';
state.pug.x = 130;
state.guard = { x: 830, dir: 1, alert: false, turnTimer: 0 };
state.bunkerCrates = new Array();
for (let i = 0; i < 5; i++) {
state.bunkerCrates.push({ x: 240 + i * 130, opened: false, loot: LOOT_TYPES.at(Math.floor(Math.random() * LOOT_TYPES.length)) });
}
log('Ты в советском ББ-42! Вскрывай ящики и следи за охранником!');
updateHUD();
}
function openHouseSelect() {
const houses = new Array(1, 2, 3, 4, 5, 6);
const btns = houses.map(function(num) {
return { text: 'Дом №' + num + ' (' + (num * 2 + 7) + ' эт.)', action: function() { state.selectedHouse = num; state.lockProgress = 0; state.scene = 'roof_lock'; closeModal(); log('Зажимай ДЕЙСТВ. / ВЗЛОМ, чтобы вскрыть решётку!'); updateHUD(); } };
});
showModal('6 панельных домов (Руфинг)', 'Выбери дом для залаза:', btns.concat(new Array({ text: 'Отмена', action: closeModal })));
}
function startBikeStunt() {
state.scene = 'bike';
state.bike = { angle: 12, score: 0, roadOffset: 0 };
document.getElementById('stunt-slider').value = 15;
document.getElementById('stunt-ui').style.display = 'flex';
log('Двигай ползунок, чтобы держать угол вилли (45–75°), не завались назад!');
updateHUD();
}
function enterTowerZone() {
state.scene = 'tower';
state.pug.x = 130;
state.tower = { height: 0, guardX: 520, guardDir: 1 };
log('Загородные вышки! Проскользни мимо охраны к вышке справа!');
updateHUD();
}
function showModal(title, text, buttons) {
modal.innerHTML = '';
const h2 = document.createElement('h2'); h2.textContent = title;
const p = document.createElement('p'); p.textContent = text;
const btnWrap = document.createElement('div');
buttons.forEach(function(b) { const el = document.createElement('button'); el.className = 'btn'; el.textContent = b.text; el.onclick = b.action; btnWrap.appendChild(el); });
modal.appendChild(h2); modal.appendChild(p); modal.appendChild(btnWrap); modal.style.display = 'flex';
}
function closeModal() { modal.style.display = 'none'; }
function update() {
if (modal.style.display === 'flex') return;
if (state.scene === 'roof_lock') {
if (input.holdAct) {
state.lockProgress += (state.tools.boltCutter ? 1.4 : (state.tools.screwdriver ? 0.85 : 0.45));
if (state.lockProgress >= 100) {
state.scene = 'roof';
state.pug.x = 180;
state.roofLockedBehind = Math.random() < 0.45;
log('Решётка вскрыта! Фоткай виды и рисуй теги!');
updateHUD();
}
}
return;
}
if (state.scene === 'bike') {
const val = Number(document.getElementById('stunt-slider').value);
state.bike.angle += (val - state.bike.angle) * 0.12;
state.bike.roadOffset = (state.bike.roadOffset + 7) % 90;
if (state.bike.angle > 42 && state.bike.angle < 80) state.bike.score += 0.35;
if (state.bike.angle >= 92) {
document.getElementById('stunt-ui').style.display = 'none';
state.scene = 'street';
state.streetSector = 5;
state.pug.x = 500;
showModal('Падение с велосипеда!', 'Ты слишком сильно задрал колесо и опрокинулся назад!', new Array({ text: 'Встать', action: closeModal }));
updateHUD();
}
return;
}
const speed = 4.6;
let moving = false;
if (input.left) { state.pug.x -= speed; state.pug.dir = -1; moving = true; }
if (input.right) { state.pug.x += speed; state.pug.dir = 1; moving = true; }
if (moving) state.pug.walkFrame += 0.25;
if (state.scene === 'street') {
if (state.pug.x > 990) {
if (state.streetSector < 6) { state.streetSector++; state.pug.x = 40; checkStreetEvents(); updateHUD(); }
else state.pug.x = 990;
} else if (state.pug.x < 30) {
if (state.streetSector > 0) { state.streetSector--; state.pug.x = 980; checkStreetEvents(); updateHUD(); }
else state.pug.x = 30;
}
} else {
state.pug.x = Math.max(40, Math.min(980, state.pug.x));
}
if (state.scene === 'shop') {
state.shopGuard.x += state.shopGuard.dir * 2.1;
if (state.shopGuard.x > 900 || state.shopGuard.x < 240) state.shopGuard.dir *= -1;
}
if (state.scene === 'bunker') {
if (!state.guard.alert) {
state.guard.turnTimer++;
if (state.guard.turnTimer > 150) { state.guard.dir *= -1; state.guard.turnTimer = 0; }
if (state.guard.dir === -1 && state.pug.x < state.guard.x && state.guard.x - state.pug.x < 380) {
state.guard.alert = true;
log('Охранник обернулся и заметил тебя! Беги к гермодвери слева!');
}
} else {
state.guard.x += (state.pug.x < state.guard.x ? -3.7 : 3.7);
if (Math.abs(state.guard.x - state.pug.x) < 36) {
state.inv = new Array();
state.scene = 'street';
state.streetSector = 3;
state.pug.x = 520;
showModal('Пойман охраной!', 'Охранник догнал тебя и отобрал весь хабар!', new Array({ text: 'Убежать', action: closeModal }));
updateHUD();
}
}
}
if (state.scene === 'roof' && Math.random() < 0.0025) {
if (!state.tools.balaclava) state.wanted = Math.min(3, state.wanted + 1);
updateHUD();
log('Прохожие снизу заметили силуэт на крыше и кричат!');
}
if (state.scene === 'tower') {
state.tower.guardX += state.tower.guardDir * 2.5;
if (state.tower.guardX > 650 || state.tower.guardX < 220) state.tower.guardDir *= -1;
if (state.tower.height === 0 && Math.abs(state.pug.x - state.tower.guardX) < 45) {
state.scene = 'street';
state.streetSector = 6;
state.pug.x = 520;
if (!state.tools.balaclava) state.wanted = Math.min(3, state.wanted + 1);
showModal('Пойман на периметре!', 'Охрана вышки заметила тебя у забора!', new Array({ text: 'Убежать', action: closeModal }));
updateHUD();
}
}
}
function checkStreetEvents() {
if (Math.random() < 0.1) {
showModal('Нападение хулигана!', 'Из двора выскочил хулиган с криком: «Иди сюда!»', new Array(
{ text: 'Отбиться', action: function() { closeModal(); log('Ты дал отпор хулигану!'); } },
{ text: 'Убежать назад', action: function() { state.streetSector = Math.max(0, state.streetSector - 1); updateHUD(); closeModal(); } }
));
return;
}
if (state.isNight && Math.random() < 0.16) {
showModal('Ночной патруль полиции!', 'Полиция остановила тебя на ночной улице.', new Array(
{ text: 'Показать документы (Отпустили)', action: function() { closeModal(); log('Патруль отпустил тебя.'); } },
{ text: 'Убежать во дворы (+1 розыск)', action: function() { state.wanted = Math.min(3, state.wanted + 1); updateHUD(); closeModal(); } }
));
}
}
function drawPanelHouse(x, y, w, h, title) {
ctx.fillStyle = state.isNight ? '#2d3748' : '#718096';
ctx.fillRect(x, y, w, h);
ctx.strokeStyle = '#1a202c';
ctx.lineWidth = 2;
ctx.strokeRect(x, y, w, h);
// Окна
const cols = Math.floor((w - 20) / 34);
const rows = Math.floor((h - 50) / 38);
for (let r = 0; r < rows; r++) {
for (let c = 0; c < cols; c++) {
const lit = state.isNight && ((r + c) % 3 === 0);
ctx.fillStyle = lit ? '#f6e05e' : '#1a202c';
ctx.fillRect(x + 14 + c * 34, y + 18 + r * 38, 22, 24);
}
}
ctx.fillStyle = 'rgba(0,0,0,0.75)';
ctx.fillRect(x + 8, y + h - 32, w - 16, 24);
ctx.fillStyle = '#fff';
ctx.font = 'bold 12px monospace';
ctx.fillText(title, x + 14, y + h - 16);
}
function draw() {
ctx.clearRect(0, 0, canvas.width, canvas.height);
if (state.scene === 'flat') {
// Обои и плинтус
ctx.fillStyle = '#3b3026';
ctx.fillRect(0, 0, 1024, 480);
ctx.fillStyle = '#5c4632';
ctx.fillRect(0, 480, 1024, 120);
// Окно с видом на город
ctx.fillStyle = state.isNight ? '#0b132b' : '#63b3ed';
ctx.fillRect(300, 70, 180, 130);
ctx.strokeStyle = '#fff';
ctx.lineWidth = 4;
ctx.strokeRect(300, 70, 180, 130);
// Мебель
drawProp(70, 350, 140, 130, '#2d3748', 'КОМП (Авито/Ток)');
drawProp(260, 270, 150, 210, '#6b4628', 'РАЗДЕВАЛКА');
drawProp(470, 230, 170, 85, '#744210', 'ПОЛКА (' + state.collection.length + ')');
drawProp(680, 340, 110, 140, '#1a202c', 'ТЕЛЕВИЗОР');
drawProp(840, 260, 120, 220, '#5c3a21', 'ВЫХОД В ПОДЪЕЗД');
} else if (state.scene === 'intercom') {
ctx.fillStyle = '#27382e';
ctx.fillRect(0, 0, 1024, 480);
ctx.fillStyle = '#2d3748';
ctx.fillRect(0, 480, 1024, 120);
drawProp(180, 260, 150, 220, '#4a5568', 'ЛИФТ / ДОМОФОН');
drawProp(760, 260, 150, 220, '#2f4f3e', 'ДВЕРЬ НА УЛИЦУ');
} else if (state.scene === 'street') {
ctx.fillStyle = state.isNight ? '#0a0f1d' : '#63b3ed';
ctx.fillRect(0, 0, 1024, 480);
// Фоновые силуэты домов
ctx.fillStyle = state.isNight ? '#141c2f' : '#90cdf4';
ctx.fillRect(40, 140, 180, 340);
ctx.fillRect(780, 120, 200, 360);
// Асфальт
ctx.fillStyle = '#2d3748';
ctx.fillRect(0, 480, 1024, 120);
if (state.streetSector === 0) drawPanelHouse(70, 160, 200, 320, 'ТВОЙ ПОДЪЕЗД');
if (state.streetSector === 1) drawProp(280, 290, 380, 190, '#4a5568', 'ГАРАЖИ (Граффити [🎨])');
if (state.streetSector === 2) {
drawProp(360, 230, 280, 250, '#f7fafc', 'ПЯТЁРОЧКА');
ctx.fillStyle = '#e53e3e';
ctx.fillRect(360, 230, 280, 45);
ctx.fillStyle = '#fff';
ctx.font = 'bold 18px monospace';
ctx.fillText('ПЯТЁРОЧКА', 445, 258);
}
if (state.streetSector === 3) {
drawProp(430, 370, 210, 110, '#38463a', 'ВШ / ЗАЛАЗ ББ-42');
// Решётка ВШ
ctx.strokeStyle = '#111';
for (let gx = 445; gx < 625; gx += 18) { ctx.beginPath(); ctx.moveTo(gx, 380); ctx.lineTo(gx, 470); ctx.stroke(); }
}
if (state.streetSector === 4) drawPanelHouse(360, 130, 280, 350, '6 ДОМОВ (РУФИНГ)');
if (state.streetSector === 5) drawProp(380, 350, 250, 130, '#744210', 'ВЕЛОСИПЕД (СТАНТ)');
if (state.streetSector === 6) {
drawProp(420, 90, 180, 390, '#2c5282', 'РАДИОВЫШКИ');
ctx.strokeStyle = '#e53e3e';
ctx.lineWidth = 3;
ctx.beginPath(); ctx.moveTo(510, 90); ctx.lineTo(460, 480); ctx.moveTo(510, 90); ctx.lineTo(560, 480); ctx.stroke();
}
} else if (state.scene === 'shop') {
ctx.fillStyle = '#edf2f7';
ctx.fillRect(0, 0, 1024, 480);
ctx.fillStyle = '#cbd5e0';
ctx.fillRect(0, 480, 1024, 120);
drawProp(30, 290, 95, 190, '#2f855a', 'ВЫХОД');
state.shopItems.forEach(function(it) {
drawProp(it.x - 38, 330, 76, 150, it.taken ? '#a0aec0' : it.color, it.taken ? 'Пусто' : it.name);
});
// Охранник магазина
drawHuman(state.shopGuard.x, 385, '#1a365d', state.shopGuard.dir, false);
} else if (state.scene === 'bunker') {
ctx.fillStyle = '#1a241c';
ctx.fillRect(0, 0, 1024, 480);
// Трубы вентиляции сверху
ctx.fillStyle = '#2f4538';
ctx.fillRect(0, 50, 1024, 28);
ctx.fillStyle = '#263028';
ctx.fillRect(0, 480, 1024, 120);
// Гермодверь со штурвалом
drawProp(30, 270, 110, 210, '#4a5d4e', 'ГЕРМОДВЕРЬ');
ctx.strokeStyle = '#e53e3e';
ctx.lineWidth = 4;
ctx.beginPath(); ctx.arc(85, 375, 22, 0, Math.PI * 2); ctx.stroke();
state.bunkerCrates.forEach(function(c) {
drawProp(c.x - 38, 405, 76, 75, c.opened ? '#2d3748' : '#744210', c.opened ? 'Пусто' : 'Ящик ГО');
});
drawHuman(state.guard.x, 385, state.guard.alert ? '#c53030' : '#2b6cb0', state.guard.dir, state.guard.alert);
// Луч фонаря охранника
ctx.fillStyle = state.guard.alert ? 'rgba(255,50,50,0.28)' : 'rgba(255,250,180,0.18)';
ctx.beginPath();
ctx.moveTo(state.guard.x, 405);
ctx.lineTo(state.guard.x + state.guard.dir * 340, 320);
ctx.lineTo(state.guard.x + state.guard.dir * 340, 480);
ctx.closePath();
ctx.fill();
} else if (state.scene === 'roof_lock') {
ctx.fillStyle = '#121417';
ctx.fillRect(0, 0, 1024, 600);
ctx.fillStyle = '#f6e05e';
ctx.font = 'bold 20px monospace';
ctx.fillText('ВЗЛОМ РЕШЁТКИ ЧЕРДАКА (ДОМ №' + state.selectedHouse + ')', 260, 200);
ctx.fillStyle = '#fff';
ctx.font = '15px monospace';
ctx.fillText('Удерживай кнопку ДЕЙСТВ. / ВЗЛОМ!', 330, 240);
ctx.strokeStyle = '#48bb78';
ctx.lineWidth = 3;
ctx.strokeRect(312, 280, 400, 32);
ctx.fillStyle = '#48bb78';
ctx.fillRect(312, 280, state.lockProgress * 4, 32);
} else if (state.scene === 'roof') {
ctx.fillStyle = state.isNight ? '#090d1a' : '#63b3ed';
ctx.fillRect(0, 0, 1024, 460);
// Панорама города на фоне
ctx.fillStyle = state.isNight ? '#1a202c' : '#90cdf4';
for (let bx = 20; bx < 980; bx += 110) ctx.fillRect(bx, 280 + (bx % 60), 85, 180);
// Рубероидная крыша
ctx.fillStyle = '#2d3748';
ctx.fillRect(0, 460, 1024, 140);
drawProp(60, 310, 115, 150, '#4a5568', 'ЧЕРДАК');
if (state.roofLockedBehind) drawProp(880, 310, 100, 150, '#c53030', 'ПОЖАРКА');
} else if (state.scene === 'bike') {
ctx.fillStyle = state.isNight ? '#0a0f1d' : '#63b3ed';
ctx.fillRect(0, 0, 1024, 460);
ctx.fillStyle = '#1a202c';
ctx.fillRect(0, 460, 1024, 140);
ctx.fillStyle = '#fff';
for (let x = -state.bike.roadOffset; x < 1024; x += 90) ctx.fillRect(x, 520, 45, 6);
ctx.font = 'bold 18px monospace';
ctx.fillText('Очки станта: ' + Math.floor(state.bike.score) + ' | Угол: ' + Math.floor(state.bike.angle) + '°', 330, 120);
drawBikePug(340, 445, state.bike.angle);
} else if (state.scene === 'tower') {
ctx.fillStyle = state.isNight ? '#080c18' : '#4299e1';
ctx.fillRect(0, 0, 1024, 480);
ctx.fillStyle = '#276749';
ctx.fillRect(0, 480, 1024, 120);
drawProp(40, 310, 95, 170, '#4a5568', 'ВЫХОД');
drawProp(710, 70, 110, 410, '#9b2c2c', 'ВЫШКА (' + state.tower.height + 'м)');
drawHuman(state.tower.guardX, 385, '#2b6cb0', state.tower.guardDir, false);
}
// Отрисовка граффити
const key = getStrokeKey();
if (state.graffitiStrokes[key]) {
state.graffitiStrokes[key].forEach(function(stroke) {
ctx.strokeStyle = stroke.color;
ctx.lineWidth = 6;
ctx.lineCap = 'round';
ctx.beginPath();
stroke.points.forEach(function(pt, idx) {
if (idx === 0) ctx.moveTo(pt.x, pt.y);
else ctx.lineTo(pt.x, pt.y);
});
ctx.stroke();
});
}
if (state.scene !== 'roof_lock' && state.scene !== 'bike') {
const py = state.scene === 'tower' ? state.pug.y - state.tower.height * 2.2 : state.pug.y;
drawPug(state.pug.x, py, state.pug.dir);
}
update();
requestAnimationFrame(draw);
}
function drawProp(x, y, w, h, color, label) {
ctx.fillStyle = color;
ctx.fillRect(x, y, w, h);
ctx.strokeStyle = '#111';
ctx.lineWidth = 2;
ctx.strokeRect(x, y, w, h);
ctx.fillStyle = '#fff';
ctx.font = 'bold 12px monospace';
ctx.fillText(label, x + 8, y + h / 2);
}
function drawHuman(x, y, coatColor, dir, alert) {
ctx.save();
ctx.translate(x, y);
ctx.fillStyle = coatColor;
ctx.fillRect(-16, 0, 32, 95);
ctx.fillStyle = '#fbd38d';
ctx.beginPath(); ctx.arc(0, -14, 13, 0, Math.PI * 2); ctx.fill();
ctx.fillStyle = '#1a202c';
ctx.fillRect(-14, -26, 28, 8);
if (alert) {
ctx.fillStyle = '#f56565';
ctx.font = 'bold 18px monospace';
ctx.fillText('!', -4, -34);
}
ctx.restore();
}
function drawPug(x, y, dir) {
const bob = Math.sin(state.pug.walkFrame) * 2;
ctx.save();
ctx.translate(x, y + bob);
ctx.scale(dir, 1);
// Тело или худи
ctx.fillStyle = state.outfit === 'digger' ? '#2f4538' : '#d6b68c';
ctx.fillRect(-22, 8, 44, 28);
// Лапы
ctx.fillStyle = '#745c3e';
ctx.fillRect(-16, 36, 8, 12);
ctx.fillRect(8, 36, 8, 12);
// Хвост
ctx.strokeStyle = '#745c3e';
ctx.lineWidth = 4;
ctx.beginPath(); ctx.arc(-24, 12, 6, 0, Math.PI * 1.5); ctx.stroke();
// Голова
ctx.fillStyle = '#d6b68c';
ctx.beginPath(); ctx.arc(18, 6, 15, 0, Math.PI * 2); ctx.fill();
// Мордочка или балаклава
ctx.fillStyle = state.outfit === 'balaclava' ? '#111' : '#222';
ctx.beginPath(); ctx.arc(22, 7, state.outfit === 'balaclava' ? 14 : 7, 0, Math.PI * 2); ctx.fill();
// Глаз
ctx.fillStyle = '#fff';
ctx.beginPath(); ctx.arc(21, 2, 3, 0, Math.PI * 2); ctx.fill();
ctx.restore();
}
function drawBikePug(x, y, angleDeg) {
ctx.save();
ctx.translate(x, y);
ctx.rotate(-angleDeg * Math.PI / 180);
ctx.strokeStyle = '#f56565';
ctx.lineWidth = 4;
ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.stroke();
ctx.beginPath(); ctx.arc(78, 0, 22, 0, Math.PI * 2); ctx.stroke();
ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(36, -32); ctx.lineTo(78, 0); ctx.stroke();
drawPug(26, -64, 1);
ctx.restore();
}
updateHUD();
draw();
