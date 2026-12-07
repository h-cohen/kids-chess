import { installChess } from './board-engine.js';
import { botMove } from './puzzle.js';
import { avatars, avatarOf, stateKey, StorageService } from './storage.js';
import { celebrate, sound } from './feedback.js';
import { defaultLanguage, text, activityText, pieceLabel } from './language.js';
import { createRound, playRoundMove } from './round.js';
import { themes, themeById } from './themes.js';
import { canPlay } from './progression.js';

const main = document.querySelector('#main');
const playerBar = document.querySelector('#player-bar');
const navigation = document.querySelector('#navigation');
const themePicker = document.querySelector('#theme-picker');
const cdn = 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';
const symbols = {p:'♟', n:'♞', b:'♝', r:'♜', q:'♛', k:'♚'};
const files = 'abcdefgh';
let chapters = [];
let trail = [];
let screen = 'profiles';
let worldIndex = 0;
let activeName;
let chosenAvatar = avatars[0];
let creating = false;
let profileError = '';
let draftName = '';
let game;
let botTimer;
let installPrompt;
let syncStatus = 'syncing';
let audio = true;
let language = defaultLanguage;
let theme = themeById();
try {
  audio = localStorage.getItem('checkmate-audio') !== 'off';
  if (localStorage.getItem('checkmate-language') === 'en') language = 'en';
  theme = themeById(localStorage.getItem('checkmate-theme'));
} catch {}
const t = (key, ...args) => text(language, key, ...args);
const localized = (activity, field) => activityText(language, activity, field);
const forward = () => language === 'he' ? '←' : '→';
const previous = () => language === 'he' ? '›' : '‹';
const nextArrow = () => language === 'he' ? '‹' : '›';
const installButton = () => installPrompt
  ? `<button type="button" class="text-button" data-action="install">${t('install')}</button>` : '';

function applyLanguage() {
  const target = language === 'he' ? 'en' : 'he';
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr';
  document.title = t('appName');
  document.querySelector('meta[name="description"]').content = t('description');
  document.querySelector('.brand').setAttribute('aria-label', t('home'));
  document.querySelector('[data-i18n="brandLead"]').textContent = t('brandLead');
  document.querySelector('[data-i18n="brandTail"]').textContent = t('brandTail');
  for (const item of document.querySelectorAll('.static-text')) item.textContent = t(item.dataset.i18n);
  document.querySelector('.theme-button').setAttribute('aria-label', t('themes'));
  for (const button of document.querySelectorAll('[data-action="language"]')) {
    button.lang = target;
    button.dir = target === 'he' ? 'rtl' : 'ltr';
    button.textContent = target === 'en' ? 'English' : 'עברית';
    button.setAttribute('aria-label', t('switchLanguage'));
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = theme.id;
  document.querySelector('#theme-indicator').textContent = theme.symbol;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
}

function renderThemePicker() {
  themePicker.querySelector('.theme-options').innerHTML = themes.map(item => `
    <button type="button" class="theme-option" data-action="theme" data-id="${item.id}" aria-pressed="${theme.id === item.id}">
      <span class="theme-swatch" data-palette="${item.id}" aria-hidden="true"><span>${item.symbol}</span></span>
      <b>${item[language]}</b><span class="theme-check" aria-hidden="true">✓</span>
    </button>`).join('');
}

const service = new StorageService(status => {
  syncStatus = status;
  if (!chapters.length) return;
  renderHeader();
  if (screen === 'profiles' && !creating && !draftName &&
      !main.querySelector('#profile-form')?.contains(document.activeElement)) renderProfiles();
  if (screen === 'map' && status === 'synced' && !main.contains(document.activeElement)) renderMap();
  const saveNote = main.querySelector('[data-sync-status]');
  if (saveNote) saveNote.textContent = t(status);
});

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const currentProfile = () => service.get(activeName);
const completed = id => currentProfile()?.CompletedJSON.includes(id) ?? false;
const avatar = (item, extra = '') => `<span aria-hidden="true" class="avatar ${extra}" style="--avatar:${item.color}">${item.emoji}</span>`;
const firstOpen = () => trail.findIndex(activity => !completed(activity.id));
const isOpen = index => canPlay(trail, index, new Set(currentProfile()?.CompletedJSON));

function renderHeader() {
  const person = currentProfile();
  playerBar.innerHTML = person ? `
    <span class="score gold-score" aria-label="${t('stars', person.Stars)}"><span aria-hidden="true">★</span> ${person.Stars}</span>
    <span class="score fire-score" aria-label="${t('streak', service.streak(activeName))}"><span aria-hidden="true">🔥</span> ${service.streak(activeName)}</span>
    <button class="profile-chip" type="button" data-action="profiles" aria-label="${t('switchExplorer')}">
      ${avatar(avatarOf(person))}<bdi>${escape(person.KidName)}</bdi>
    </button>` : `<span class="header-kicker">${t('tagline')}</span>`;
}

function renderNavigation() {
  const nav = (action, symbol, label, active, pressed) => `<button type="button" data-action="${action}" class="${active ? 'active' : ''}"${pressed == null ? '' : ` aria-pressed="${pressed}"`}>
    <span class="nav-icon" aria-hidden="true">${symbol}</span><span>${label}</span></button>`;
  navigation.hidden = screen === 'game';
  navigation.innerHTML = [
    nav('map','⌖',t('trail'),screen === 'map'),
    nav('trophies','🏆',t('trophies'),screen === 'trophies'),
    nav('audio',audio?'♫':'♪',t(audio ? 'soundOn' : 'soundOff'),false,audio),
  ].join('');
}

function hero(isWelcome) {
  const person = currentProfile();
  const finished = trail.filter(activity => activity.number && completed(activity.id)).length;
  return `<section class="hero-side" aria-label="${t(isWelcome ? 'welcome' : 'yourAdventure')}">
    <div class="hero">
      <img src="./assets/fox-meadow.webp" alt="" class="hero-art">
      <div class="hero-copy">
        <span class="eyebrow"><span class="spark" aria-hidden="true">✦</span> ${t('playChess')}</span>
        <h1>${isWelcome ? `${t('littleMoves')}<br>${t('bigAdventure')}` : t('ready', `<bdi>${escape(person.KidName)}</bdi>`)}</h1>
        <p>${t(isWelcome ? 'welcomeIntro' : 'nextAdventure')}</p>
      </div>
    </div>
    ${isWelcome ? `<div class="welcome-facts" aria-label="${t('whatToPlay')}">
      <span><b>5</b> ${t('worldCount')}</span><span><b>68</b> ${t('riddleCount')}</span><span><b>5</b> ${t('battleCount')}</span></div>` :
    `<div class="progress-card">
      <span class="progress-symbol" aria-hidden="true">★</span>
      <div><p><b>${t('trailProgress')}</b><bdi dir="ltr">${finished} / 68</bdi></p>
      <progress max="68" value="${finished}" aria-label="${t('riddlesComplete')}"></progress></div>
    </div>`}
  </section>`;
}

function resumeMarkup() {
  const saved = service.getRound(activeName);
  const index = trail.findIndex(activity => activity.id === saved?.id);
  if (index === -1 || !saved.moves?.length || !isOpen(index)) return '';
  return `<button type="button" class="resume-button" data-action="play" data-index="${index}">
    <span aria-hidden="true">${language === 'he' ? '◀' : '▶'}</span>
    <span><b>${t('resume')}</b><small>${localized(trail[index],'title')}</small></span>
  </button>`;
}

function renderProfiles() {
  const profiles = service.list();
  const showForm = creating || !profiles.length;
  main.className = 'app-main dashboard welcome';
  main.innerHTML = hero(true) + `<section class="panel profile-panel">
    <span class="eyebrow">${t(showForm ? 'createExplorer' : 'chooseExplorer')}</span>
    <h2>${t(showForm ? 'whosPlaying' : 'welcomeBack')}</h2>
    ${showForm ? `
      <form id="profile-form">
        <label for="kid-name">${t('nickname')}</label>
        <input id="kid-name" name="nickname" maxlength="20" value="${escape(draftName)}" placeholder="${escape(t('nicknameExample'))}" dir="auto" autocomplete="off" required>
        <p class="field-label">${t('pickBuddy')}</p>
        <div class="avatars" role="group" aria-label="${t('buddies')}">
          ${avatars.map(item => `<button type="button" data-action="avatar" data-id="${item.id}" aria-pressed="${item === chosenAvatar}" aria-label="${t(item.id)}">${avatar(item)}</button>`).join('')}
        </div>
        <button class="primary" type="submit">${t('startAdventure')} <span aria-hidden="true">${forward()}</span></button>
        ${profiles.length ? `<button type="button" class="text-button" data-action="cancel-create">${t('backToPlayers')}</button>` : ''}
        <p class="form-note" aria-live="polite" id="profile-message">${t(profileError || 'shareNickname')}</p>
      </form>` : `
      <div class="profile-list">${profiles.map((profile,index) => `<button type="button" data-action="select-profile" data-index="${index}">${avatar(avatarOf(profile))}<bdi>${escape(profile.KidName)}</bdi><span class="profile-stars">★ ${profile.Stars}</span></button>`).join('')}</div>
      <button type="button" class="primary" data-action="new-profile">+ ${t('newPlayer')}</button>`}
    ${installButton()}
  </section>`;
}

function renderMap() {
  const chapter = chapters[worldIndex];
  const chapterCount = chapter.levels.filter(level => completed(level.id)).length;
  const next = firstOpen();
  const rows = chapter.levels.map(level => {
    const index = trail.indexOf(level);
    const done = completed(level.id);
    const open = isOpen(index);
    return `<button type="button" class="level ${done ? 'done' : index === next ? 'current' : open ? 'available' : ''}" data-action="play" data-index="${index}"
      ${open ? '' : 'disabled'} aria-label="${t('riddle')} ${level.number}, ${escape(localized(level,'title'))}${done ? `, ${t('completed')}` : open ? '' : `, ${t('locked')}`}">
      <span>${level.number}</span><span class="level-mark" aria-hidden="true">${done ? '★' : index === next ? (language === 'he' ? '◀' : '▶') : '·'}</span>
    </button>`;
  }).join('');
  const bossIndex = trail.indexOf(chapter.boss);
  main.className = 'app-main dashboard';
  main.innerHTML = hero(false) + `<section class="panel world-panel">
    ${resumeMarkup()}
    <div class="world-nav">
      <span class="eyebrow">${t('world', worldIndex+1, chapters.length)}</span>
      <div class="world-arrows" aria-label="${t('browseWorlds')}">
        <button type="button" data-action="world" data-index="${worldIndex-1}" aria-label="${t('prevWorld')}" ${worldIndex ? '' : 'disabled'}><span dir="ltr">${previous()}</span></button>
        <button type="button" data-action="world" data-index="${worldIndex+1}" aria-label="${t('nextWorld')}" ${worldIndex < chapters.length-1 ? '' : 'disabled'}><span dir="ltr">${nextArrow()}</span></button>
      </div>
    </div>
    <div class="world-heading ${chapter.tone}">
      <span class="world-icon" aria-hidden="true">${chapter.icon}</span>
      <div><p>${localized(chapter,'place')}</p><h2>${localized(chapter,'title')}</h2></div>
    </div>
    <div class="riddle-heading"><b>${t('riddles')}</b><span>${t('solved', `<bdi dir="ltr">${chapterCount} / ${chapter.levels.length}</bdi>`)}</span></div>
    <div class="level-grid">${rows}</div>
    <p class="form-note">${t('skipRule')}</p>
    <button type="button" class="boss-tile" data-action="play" data-index="${bossIndex}" ${isOpen(bossIndex) ? '' : 'disabled'}>
      <span class="boss-icon" aria-hidden="true">🏆</span>
      <span><b>${localized(chapter.boss,'title')}</b><small>${t(completed(chapter.boss.id) ? 'trophyEarned' : isOpen(bossIndex) ? 'readyToPlay' : 'unlockBoss')}</small></span>
      <span class="boss-arrow" dir="ltr" aria-hidden="true">${isOpen(bossIndex) ? nextArrow() : '🔒'}</span>
    </button>
    <p class="form-note" data-sync-status role="status">${t(syncStatus)}</p>
  </section>`;
}

function renderTrophies() {
  main.className = 'app-main dashboard';
  main.innerHTML = hero(false) + `<section class="panel trophy-panel">
    <span class="eyebrow">${t('trophyShelf')}</span><h2>${t('yourTrophies')}</h2>
    <ul>${chapters.map(chapter => {
      const {boss} = chapter;
      return `<li class="${completed(boss.id) ? 'earned' : ''}"><span aria-hidden="true">🏆</span>
      <div><b>${localized(boss,'title')}</b><small>${completed(boss.id) ? t('trophyEarned') : localized(chapter,'place')}</small></div></li>`;
    }).join('')}</ul>
    <p class="form-note" data-sync-status role="status">${t(syncStatus)}</p>
    ${installButton()}
  </section>`;
}

function openScreen(next) {
  if (screen === 'game' && next !== 'game') {
    clearTimeout(botTimer);
    game = undefined;
  }
  screen = next === 'profiles' || currentProfile() ? next : 'profiles';
  render();
  window.scrollTo(0,0);
}

function chooseProfile(profile) {
  activeName = profile.KidName;
  creating = false;
  draftName = '';
  profileError = '';
  worldIndex = (trail[firstOpen()] ?? trail.at(-1)).world;
  openScreen('map');
}

function startActivity(index, restart = false) {
  if (!currentProfile() || !trail[index] || !isOpen(index)) return;
  clearTimeout(botTimer);
  const activity = trail[index];
  game = createRound(activity, index, restart ? null : service.getRound(activeName));
  game.focusSquare = game.board.entries().find(([,piece]) => piece[0] === 'w')?.[0] ?? 'a1';
  worldIndex = activity.world;
  saveGame();
  openScreen('game');
  if (game.puzzle?.done) return finish({winner:'w'});
  if (!game.puzzle) {
    const outcome = game.board.outcome();
    if (outcome) return finish(outcome);
    if (game.board.turn === 'b') {
      queueBot();
      renderGame();
    }
  }
}

function saveGame() {
  const {activity,moves,clean} = game;
  game.saved = service.saveRound(activeName, {id:activity.id,moves,clean});
}

function annotation(square) {
  const goal = game.activity.goal;
  if (!goal) return '';
  if (game.puzzle.stars.has(square) || (['advance','capture'].includes(goal.type) && goal.target === square)) return '★';
  if (goal.targets?.includes(square) || goal.pinned === square) return '◈';
  return '';
}

function knightPath(board, hint) {
  if (!hint || hint.piece !== 'n') return '';
  const location = square => [files.indexOf(square[0]) + .5, board.rows - Number(square[1]) + .5];
  const [sx,sy] = location(hint.from);
  const [ex,ey] = location(hint.to);
  const elbow = Math.abs(ex-sx) === 2 ? [ex,sy] : [sx,ey];
  function segment([x1,y1], [x2,y2]) {
    const horizontal = y1 === y2;
    const left = Math.min(x1,x2) * 100 / board.cols;
    const top = Math.min(y1,y2) * 100 / board.rows;
    const length = horizontal ? Math.abs(x2-x1) * 100 / board.cols : Math.abs(y2-y1) * 100 / board.rows;
    return `<span class="knight-path ${horizontal ? 'path-horizontal' : 'path-vertical'}" style="left:${left}%;top:${top}%;--length:${length}%" aria-hidden="true"></span>`;
  }
  return segment([sx,sy], elbow) + segment(elbow, [ex,ey]);
}

function boardMarkup() {
  const {board, selected, activity, hint} = game;
  const moves = selected ? game.puzzle?.candidates(board, selected) ?? board.moves(selected) : [];
  const checkedKings = activity.mode === 'standard'
    ? new Set(board.entries().filter(([,piece]) => piece[1] === 'k' && board.inCheck(piece[0])).map(([square]) => square)) : new Set();
  const cells = [];
  for (let y = board.rows-1; y >= 0; y--) {
    for (let x = 0; x < board.cols; x++) {
      const sq = files[x] + (y+1);
      const piece = board.get(sq);
      const mark = annotation(sq);
      const legal = moves.some(move => move.to === sq);
      const classes = ['square', (x + board.rows - 1 - y) % 2 ? 'dark-square' : 'light-square'];
      if (selected === sq) classes.push('selected');
      if (hint?.from === sq || hint?.to === sq) classes.push('hinted');
      if (game.rejected === sq) classes.push('rejected');
      if (game.activity.safe && !piece && board.attacked(sq, 'b')) classes.push('danger-square');
      if (checkedKings.has(sq)) classes.push('checked-king');
      if (board.lastMove?.from === sq || board.lastMove?.to === sq) classes.push('last-move');
      if (game.animate && board.lastMove?.to === sq) classes.push('last-arrival');
      const label = [sq, piece && pieceLabel(language, piece), mark && t('markedSquare'), legal && t('legalMove')].filter(Boolean).join(', ');
      cells.push(`<button type="button" class="${classes.join(' ')}" data-action="square" data-square="${sq}" tabindex="${game.focusSquare === sq ? 0 : -1}" aria-pressed="${selected === sq}" aria-label="${label}" ${game.result || game.thinking ? 'aria-disabled="true"' : ''}>
        ${x === 0 ? `<span class="rank" aria-hidden="true">${y+1}</span>` : ''}
        ${y === 0 ? `<span class="file" aria-hidden="true">${files[x]}</span>` : ''}
        ${mark ? `<span class="board-mark ${piece ? 'occupied-mark' : ''}" aria-hidden="true">${mark}</span>` : ''}
        ${piece ? `<span class="piece ${piece[0] === 'w' ? 'white-piece' : 'black-piece'}" aria-hidden="true">${symbols[piece[1]]}</span>` : ''}
        ${legal ? `<span class="move-dot ${piece ? 'capture-dot' : ''}" aria-hidden="true"></span>` : ''}
      </button>`);
    }
  }
  return `<div class="board-frame"><div class="board" dir="ltr" role="group" aria-label="${t('board', board.cols, board.rows)}" style="--cols:${board.cols};--rows:${board.rows}">${cells.join('')}${knightPath(board,hint)}</div></div>`;
}

function resultMarkup() {
  const {result, activity, index} = game;
  if (!result) return '';
  const win = result.winner === 'w';
  const isPuzzle = Boolean(activity.number);
  const next = trail.findIndex((entry, candidate) => candidate > index && !completed(entry.id) && isOpen(candidate));
  const title = t(win ? isPuzzle ? 'riddleSolved' : 'trophyEarned' : result.winner ? 'goodGame' : 'draw');
  return `<section class="result" aria-live="polite">
    <div class="result-symbol" aria-hidden="true">${win ? isPuzzle ? '★' : '🏆' : '✦'}</div>
    <h2>${title}</h2>
    <p>${t(win ? isPuzzle ? (game.newAward ? 'starAdded' : 'solvedAgain') : 'trophyAdded' : 'nextRound')}</p>
    ${win ? `<button type="button" class="primary" data-action="${next >= 0 ? 'play' : 'map'}" data-index="${next}">${t(next >= 0 ? 'keepGoing' : 'backToTrail')} <span aria-hidden="true">${forward()}</span></button>`
      : `<button type="button" class="primary" data-action="restart">${t('playAgain')} ↻</button>`}
  </section>`;
}

function renderGame(focus = '') {
  const {activity, board, puzzle} = game;
  if (focus) game.focusSquare = focus;
  const mode = puzzle ? `${t('riddle')} ${activity.number}` : t('bossBattle');
  const moveCount = puzzle ? t('movesLeft', puzzle.remaining) : t(game.thinking ? 'thinking' : 'yourMove');
  main.className = 'app-main game-layout';
  main.innerHTML = `<section class="board-area">
    <button type="button" class="back" data-action="map"><span dir="ltr">${previous()}</span> <span>${t('backToTrail')}</span></button>
    ${boardMarkup()}
  </section>
  <section class="panel game-panel">
    <div class="game-topline"><span class="eyebrow">${mode} · <bdi dir="ltr">${board.cols} × ${board.rows}</bdi></span>
      ${game.result ? '' : `<span class="move-counter">${moveCount}</span>`}</div>
    ${game.result ? resultMarkup() : `
      <h1>${localized(activity,'title')}</h1>
      <p class="instructions">${localized(activity,'instruction')}</p>
      ${game.promotionMoves ? `<div class="promotion"><p>${t('promote')}</p><div>${game.promotionMoves.map(move => `<button type="button" data-action="promote" data-id="${move.promotion}" aria-label="${t('promoteTo', t(move.promotion))}">${symbols[move.promotion]}</button>`).join('')}</div></div>` : `
      <div class="feedback" aria-live="polite"><span aria-hidden="true">✦</span><p>${game.message === 'hintSquares'
        ? t('hintSquares', `<bdi dir="ltr">${game.hint.from}</bdi>`, `<bdi dir="ltr">${game.hint.to}</bdi>`)
        : t(game.message || (puzzle ? 'tapPiece' : 'whitePieces'), puzzle?.level.piece && t(puzzle.level.piece))}</p></div>`}
      <div class="game-tools">
        ${puzzle ? `<button type="button" data-action="hint" class="secondary">✧ ${t('hint')}</button>` : ''}
        <button type="button" data-action="restart" class="secondary">↻ ${t('restart')}</button>
      </div>
      <p class="form-note round-save">${t(game.saved ? 'roundSaved' : 'roundSaveFailed')}</p>`}
  </section>`;
  game.animate = false;
  if (focus) main.querySelector(`[data-square="${focus}"]`)?.focus({preventScroll:true});
}

function render() {
  renderHeader();
  renderNavigation();
  if (screen === 'game') renderGame();
  else if (screen === 'map') renderMap();
  else if (screen === 'trophies') renderTrophies();
  else renderProfiles();
}

function badMove(square) {
  game.rejected = square;
  game.message = game.activity.safe ? 'staySafe' : game.puzzle ? 'tryAgain' : 'tryDot';
  if (game.puzzle && !completed(game.activity.id)) {
    game.clean = false;
    service.breakStreak(activeName);
    saveGame();
    renderHeader();
  }
  sound('invalid', audio);
  renderGame(square);
}

function tapSquare(square) {
  if (!game || game.thinking || game.result || game.promotionMoves) return;
  const {board, selected, puzzle} = game;
  game.rejected = undefined;
  if (square === selected) {
    game.selected = undefined;
    renderGame(square);
    return;
  }
  if (board.get(square)?.[0] === board.turn) {
    if (puzzle?.level.piece && board.get(square)[1] !== puzzle.level.piece) {
      game.message = 'tryPiece';
    } else {
      game.selected = square;
      game.message = '';
    }
    renderGame(square);
    return;
  }
  if (!selected) return;
  const legal = (puzzle?.candidates(board, selected) ?? board.moves(selected)).filter(move => move.to === square);
  if (!legal.length) {
    badMove(square);
  } else if (legal.length > 1) {
    game.promotionMoves = legal;
    renderGame();
    main.querySelector('[data-action="promote"]')?.focus();
  } else {
    playMove(legal[0]);
  }
}

function playMove(move) {
  if (!game || !move) return;
  game.promotionMoves = undefined;
  const result = playRoundMove(game, move);
  if (!result.accepted) return badMove(move.from);
  saveGame();
  game.animate = true;
  if (game.puzzle) {
    if (result.done) return finish({winner:'w'});
    game.message = 'niceMove';
  } else {
    const outcome = game.board.outcome();
    if (outcome) return finish(outcome);
    queueBot();
  }
  game.selected = undefined;
  game.hint = undefined;
  sound(move.captured ? 'capture' : 'move', audio);
  renderGame(move.to);
}

function queueBot() {
  game.thinking = true;
  game.message = game.board.inCheck() ? 'foxInCheck' : 'foxMove';
  const round = game;
  botTimer = setTimeout(() => {
    if (round !== game) return;
    const reply = botMove(game.board);
    if (reply) {
      playRoundMove(game, reply);
      saveGame();
      game.animate = true;
    }
    game.thinking = false;
    const end = game.board.outcome();
    if (end) return finish(end);
    game.message = game.board.inCheck() ? 'kingInCheck' : 'yourTurn';
    const square = document.activeElement?.dataset.square;
    renderGame(square);
  }, 460);
}

function finish(result) {
  game.result = result;
  game.selected = undefined;
  game.hint = undefined;
  if (result.winner === 'w') {
    game.newAward = service.complete(activeName, game.activity, game.clean);
    sound('win', audio);
    celebrate(document.querySelector('#confetti'));
  }
  if (!service.localError) service.saveRound(activeName, null);
  render();
  main.querySelector('.result button')?.focus({preventScroll:true});
}

function lockPhoneLandscape() {
  const phone = matchMedia('(pointer: coarse) and (hover: none)').matches &&
    Math.min(window.screen.width, window.screen.height) <= 740;
  if (!phone || !matchMedia('(display-mode: standalone)').matches) return;
  window.screen.orientation?.lock?.('landscape')?.catch(() => {});
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action, id, index, square} = button.dataset;
  if (action === 'language') {
    language = language === 'he' ? 'en' : 'he';
    try { localStorage.setItem('checkmate-language', language); } catch {}
    applyLanguage();
    if (chapters.length) render();
    return;
  }
  if (action === 'themes') {
    renderThemePicker();
    themePicker.showModal();
    themePicker.querySelector('[aria-pressed="true"]')?.focus();
    return;
  }
  if (action === 'theme') {
    theme = themeById(id);
    try { localStorage.setItem('checkmate-theme', theme.id); } catch {}
    applyTheme();
    for (const option of themePicker.querySelectorAll('.theme-option')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
    return;
  }
  if (!chapters.length) return;
  switch (action) {
    case 'avatar':
      chosenAvatar = avatars.find(item => item.id === id);
      for (const item of main.querySelectorAll('[data-action="avatar"]')) item.setAttribute('aria-pressed', String(item === button));
      break;
    case 'new-profile':
      creating = true;
      draftName = '';
      profileError = '';
      renderProfiles();
      main.querySelector('#kid-name')?.focus();
      break;
    case 'cancel-create':
      creating = false;
      renderProfiles();
      break;
    case 'select-profile':
      chooseProfile(service.list()[Number(index)]);
      lockPhoneLandscape();
      break;
    case 'profiles':
      creating = false;
      openScreen('profiles');
      break;
    case 'map':
    case 'trophies':
      openScreen(action);
      break;
    case 'world':
      worldIndex = Number(index);
      renderMap();
      break;
    case 'play':
      startActivity(Number(index));
      break;
    case 'square':
      tapSquare(square);
      break;
    case 'hint':
      game.hint = game.puzzle.hint();
      game.selected = game.hint?.from;
      game.rejected = undefined;
      game.message = game.hint ? 'hintSquares' : 'freshStart';
      if (game.puzzle.level.piece === 'n') game.message = 'knightHint';
      renderGame(game.hint?.from);
      break;
    case 'restart':
      startActivity(game.index, true);
      break;
    case 'promote':
      playMove(game.promotionMoves?.find(move => move.promotion === id));
      break;
    case 'audio':
      audio = !audio;
      try { localStorage.setItem('checkmate-audio', audio ? 'on' : 'off'); } catch {}
      sound('move', audio);
      renderNavigation();
      break;
    case 'install':
      if (installPrompt) {
        await installPrompt.prompt();
        installPrompt = undefined;
        render();
      }
      break;
  }
});

const arrowSteps = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,1], ArrowDown:[0,-1]};
main.addEventListener('keydown', event => {
  const square = event.target.dataset.square;
  const step = arrowSteps[event.key];
  if (!game || !square || !step) return;
  event.preventDefault();
  const file = files.indexOf(square[0]) + step[0];
  const rank = Number(square[1]) + step[1];
  if (file < 0 || file >= game.board.cols || rank < 1 || rank > game.board.rows) return;
  game.focusSquare = files[file] + rank;
  event.target.tabIndex = -1;
  const target = main.querySelector(`[data-square="${game.focusSquare}"]`);
  target.tabIndex = 0;
  target.focus();
});

document.addEventListener('input', event => {
  if (event.target.id === 'kid-name') draftName = event.target.value;
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'profile-form') return;
  event.preventDefault();
  const name = draftName.trim();
  if (!name) {
    profileError = 'nicknameRequired';
  } else if (service.get(name)) {
    profileError = 'nicknameTaken';
  } else {
    chooseProfile(service.create(name, chosenAvatar.id));
    lockPhoneLandscape();
    return;
  }
  document.querySelector('#profile-message').textContent = t(profileError);
});

window.addEventListener('online', () => service.sync());
window.addEventListener('focus', () => service.sync());
window.addEventListener('storage', event => {
  if (event.key !== stateKey || !chapters.length) return;
  service.refresh();
  if (screen === 'game') renderHeader();
  else if (!draftName && !creating) render();
});
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  if (chapters.length && screen !== 'game') render();
});

async function loadChess() {
  const local = () => import('./assets/chess-1.4.0.mjs');
  let timer;
  try {
    const source = await Promise.race([
      import(cdn).catch(local),
      new Promise(resolve => { timer = setTimeout(() => resolve(local()), 1800); }),
    ]);
    installChess(source.Chess);
  } finally {
    clearTimeout(timer);
  }
}

async function boot() {
  const [data] = await Promise.all([fetch('./levels.json').then(result => {
    if (!result.ok) throw new Error('Curriculum unavailable');
    return result.json();
  }), loadChess()]);
  chapters = data.chapters;
  trail = chapters.flatMap((chapter, world) => [...chapter.levels, chapter.boss].map(entry => ({...entry, world})));
  chapters.forEach((chapter, world) => {
    const entries = trail.filter(entry => entry.world === world);
    chapter.levels = entries.slice(0,-1);
    chapter.boss = entries.at(-1);
  });
  render();
  service.sync();
  lockPhoneLandscape();
}

applyLanguage();
applyTheme();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./service-worker.js').catch(() => {});
boot().catch(error => {
  console.error(error);
  main.innerHTML = `<section class="panel"><h1 class="static-text" data-i18n="loadError">${t('loadError')}</h1><p class="static-text" data-i18n="reload">${t('reload')}</p></section>`;
});
