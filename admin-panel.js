import { AdminClient } from './admin-client.js';
import { avatars, avatarOf } from './storage.js';
import { activityText, text } from './language.js';
import { reportingZone } from './play-time.js';

const labels = {
  title:['חדר מנהלי המסע','Caretaker’s room'],
  intro:['כאן מנהלים את השחקנים ואת ההתקדמות בכל המכשירים.','Manage shared players and progress across devices.'],
  close:['סגירה','Close'],
  key:['מפתח מנהל','Admin key'],
  signIn:['כניסה','Sign in'],
  signOut:['יציאה','Sign out'],
  players:['שחקנים','Players'],
  new:['הוספת שחקן','Add player'],
  empty:['אין עדיין שחקנים.','No players yet.'],
  choose:['בחרו שחקן לעריכה.','Choose a player to edit.'],
  name:['כינוי','Nickname'],
  avatar:['חיה מלווה','Animal buddy'],
  stars:['כוכבים','Stars'],
  level:['שלב נוכחי ביסודות השחמט','Basic Chess level'],
  streak:['רצף התחלתי','Starting streak'],
  unlock:['פתיחה עד לשלב הזה','Unlock through this level'],
  progress:['חידות וגביעים','Puzzles and trophies'],
  save:['שמירה בכל המכשירים','Save across devices'],
  remove:['הסרת שחקן','Remove player'],
  confirm:['הקלידו את הכינוי כדי לאשר את הסרת השחקן וההתקדמות שלו.','Type the nickname to confirm removal of this player and their progress.'],
  cancel:['ביטול','Cancel'],
  saving:['מעדכנים…','Updating…'],
  saved:['השינויים נשמרו.','Changes saved.'],
  removed:['השחקן הוסר.','Player removed.'],
  unauthorized:['מפתח המנהל לא התקבל.','The admin key was rejected.'],
  rate_limited:['יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.','Too many attempts. Try again in a few minutes.'],
  setup:['לחדר המנהלים דרושה הגדרה בשרת Google Apps Script.','The Google Apps Script admin setup is still required.'],
  offline:['השרת אינו זמין כרגע. נסו שוב.','The service is unavailable. Try again.'],
  busy:['השרת עסוק. נסו שוב.','The service is busy. Try again.'],
  conflict:['הפרופיל השתנה. טענו מחדש לפני העריכה.','The profile changed. Reload before editing again.'],
  duplicate:['הכינוי כבר בשימוש.','That nickname is already in use.'],
  invalid:['בדקו את הכינוי ואת הערכים המספריים.','Check the nickname and number fields.'],
  mismatch:['הכינוי אינו תואם.','The nickname doesn’t match.'],
  reload:['טעינה מחדש','Reload profiles'],
  statsTitle:['סקירת שחקנים','Player overview'],
  activePlayers:['שיחקו השבוע','Played this week'],
  weeklyTime:['זמן משחק השבוע','Play time this week'],
  weeklyNote:['השבוע מתחיל ביום שני, לפי שעון טורונטו. נספר רק זמן משחק פעיל.','The week starts Monday in Toronto. Only active gameplay is counted.'],
  lastPlayed:['משחק אחרון','Last played'],
  trophies:['גביעים','Trophies'],
  solved:['חידות שנפתרו','Puzzles solved'],
  wins:['משחקים שהושלמו','Matches completed'],
  trackedTime:['זמן מאז תחילת המדידה','Time since tracking began'],
  underMinute:['פחות מדקה','Under 1 min'],
  hourShort:['שע׳','hr'],
  minuteShort:['דק׳','min'],
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

export class AdminPanel {
  constructor(dialog, {language, chapters, onChange, client = new AdminClient()}) {
    this.dialog = dialog;
    this.language = language;
    this.chapters = chapters;
    this.onChange = onChange;
    this.client = client;
    this.session = 0;
    dialog.addEventListener('click', event => this.click(event));
    dialog.addEventListener('submit', event => this.submit(event));
    dialog.addEventListener('close', () => {
      this.signOut();
      this.dialog.replaceChildren();
    });
  }

  get lang() {
    return this.language();
  }

  label(key) {
    return (labels[key] ?? labels.offline)[this.lang === 'en' ? 1 : 0];
  }

  open() {
    if (this.dialog.open) return;
    this.render();
    this.dialog.showModal();
    this.dialog.querySelector('input')?.focus();
  }

  signOut() {
    this.client.signOut();
    this.session++;
    this.profiles = null;
    this.draft = null;
    this.notice = '';
  }

  render() {
    this.dialog.innerHTML = `
      <header class="admin-header"><div><h2 id="admin-title">${this.label('title')}</h2><p>${this.label('intro')}</p></div>
        <button type="button" class="secondary" data-admin="close">${this.label('close')}</button></header>
      <p class="admin-notice" data-admin-status role="status">${this.notice ? this.label(this.notice) : ''}</p>
      ${this.profiles ? this.manageMarkup() : `<form class="admin-login" data-admin-form="login">
        <label for="admin-key">${this.label('key')}</label><input id="admin-key" name="key" type="password" required autocomplete="off" maxlength="256">
        <button class="primary">${this.label('signIn')}</button></form>`}`;
  }

  manageMarkup() {
    const players = this.profiles.map((profile,index) => ({profile,index,stats:this.progress(profile)}))
      .sort((a,b) => a.profile.KidName.localeCompare(b.profile.KidName));
    const totals = [
      [players.length,this.label('players')],
      [players.filter(player => player.stats.weeklySeconds > 0).length,this.label('activePlayers')],
      [this.duration(players.reduce((sum,player) => sum+player.stats.weeklySeconds,0)),this.label('weeklyTime')],
    ];
    const headings = [this.label('name'),text(this.lang,'basicCourse'),text(this.lang,'basicIICourse'),text(this.lang,'basicIIICourse'),
      this.label('weeklyTime'),this.label('stars'),this.label('trophies'),this.label('lastPlayed')];
    return `<section class="admin-workspace" aria-labelledby="stats-title">
      <header class="admin-stats-heading">
        <div><h3 id="stats-title">${this.label('statsTitle')}</h3><p>${this.label('weeklyNote')}</p></div>
        <div class="admin-actions">
          <button type="button" class="secondary" data-admin="new">${this.label('new')}</button>
          <button type="button" class="secondary" data-admin="reload">${this.label('reload')}</button>
          <button type="button" class="text-button" data-admin="signOut">${this.label('signOut')}</button>
        </div>
      </header>
      <div class="admin-totals">${totals.map(([value,label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('')}</div>
      ${players.length ? `<div class="admin-table-scroll" tabindex="0" role="region" aria-label="${this.label('statsTitle')}">
        <table class="admin-table"><thead><tr>${headings.map(heading => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
        <tbody>${players.map(({profile,index,stats}) => `<tr>
          <th scope="row"><button type="button" class="admin-player" data-admin="select" data-index="${index}" aria-pressed="${this.draft === profile}">
            <span aria-hidden="true">${avatarOf(profile).emoji}</span> <bdi>${escape(profile.KidName)}</bdi>
          </button></th>
          <td><bdi dir="ltr">${stats.basic} / 85</bdi></td>
          <td><bdi dir="ltr">${stats.basicII} / 105</bdi></td>
          <td><bdi dir="ltr">${stats.basicIII} / 105</bdi></td>
          <td>${this.duration(stats.weeklySeconds)}</td><td>${escape(profile.Stars)}</td><td>${stats.trophies}</td>
          <td>${this.lastPlayed(stats.lastPlayed)}</td>
        </tr>`).join('')}</tbody></table></div>` : `<p>${this.label('empty')}</p>`}
      <section class="admin-editor" aria-label="${this.label('progress')}">
        ${this.draft ? this.editMarkup() : `<p>${this.label('choose')}</p>`}
      </section>
    </section>`;
  }

  progress(profile) {
    const ids = new Set(profile.CompletedJSON);
    const counts = {basic:0,basicII:0,basicIII:0,trophies:0,puzzles:0,matches:0};
    for (const id of ids) {
      if (/^(level_|practice_|boss_)/.test(id)) counts.basic++;
      if (/^basic_ii_(warmup|match)_\d+$/.test(id)) counts.basicII++;
      if (/^basic_iii_(warmup|match)_\d+$/.test(id)) counts.basicIII++;
      if (/^boss_[1-5]$/.test(id)) counts.trophies++;
      if (/^(level_|basic_iii?_warmup_)/.test(id)) counts.puzzles++;
      if (/^(practice_|boss_|basic_iii?_match_)/.test(id)) counts.matches++;
    }
    const activity = profile.activity;
    return {...counts, weeklySeconds:Number(activity?.weeklySeconds) || 0,
      totalSeconds:Number(activity?.totalSeconds) || 0,lastPlayed:Number(activity?.lastPlayed) || null};
  }

  duration(seconds) {
    if (seconds > 0 && seconds < 60) return this.label('underMinute');
    const minutes = Math.floor(seconds/60);
    const hours = Math.floor(minutes/60);
    return [hours ? `${hours} ${this.label('hourShort')}` : '',`${minutes%60} ${this.label('minuteShort')}`].filter(Boolean).join(' ');
  }

  lastPlayed(timestamp) {
    if (!timestamp) return '—';
    const format = new Intl.DateTimeFormat(this.lang, {
      timeZone:reportingZone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit',
    });
    return escape(format.format(timestamp));
  }

  edit(profile) {
    this.draft = profile;
    this.render();
    const field = this.dialog.querySelector('input[name="nickname"]');
    field?.focus({preventScroll:true});
    field?.scrollIntoView({block:'nearest'});
  }

  editMarkup() {
    const profile = this.draft;
    const stats = this.progress(profile);
    const isActivity = id => this.chapters().some(chapter => chapter.activities.some(activity => activity.id === id));
    const groups = this.chapters().map(chapter => `<details>
      <summary>${escape(activityText(this.lang, chapter, 'title'))}</summary>
      <div class="admin-stages">${chapter.activities.map(activity => `<label>
        <input type="checkbox" name="stages" value="${activity.id}" ${profile.CompletedJSON.includes(activity.id) ? 'checked' : ''}>
        <span>${activity.number ? `${activity.number}. ` : activity.practiceGoal ? '♟ ' : '🏆 '}${escape(activityText(this.lang, activity, 'title'))}</span>
      </label>`).join('')}</div></details>`).join('');
    const preserved = profile.CompletedJSON.filter(id => !id.startsWith('avatar_') && !isActivity(id));
    const maxLevel = this.chapters().flatMap(chapter => chapter.levels).length + 1;
    return `${profile.KidName ? `<dl class="admin-detail-stats">
      <div><dt>${this.label('solved')}</dt><dd>${stats.puzzles}</dd></div>
      <div><dt>${this.label('wins')}</dt><dd>${stats.matches}</dd></div>
      <div><dt>${this.label('trackedTime')}</dt><dd>${this.duration(stats.totalSeconds)}</dd></div>
    </dl>` : ''}<form data-admin-form="edit">
      <div class="admin-fields">
        <label>${this.label('name')}<input type="text" name="nickname" dir="auto" maxlength="20" value="${escape(profile.KidName)}" required></label>
        <label>${this.label('avatar')}<select name="avatar">${avatars.map(item => `<option value="${item.id}" ${avatarOf(profile).id === item.id ? 'selected' : ''}>${item.emoji} ${text(this.lang,item.id)}</option>`).join('')}</select></label>
        <label>${this.label('stars')}<input type="number" name="stars" min="0" max="99999" value="${escape(profile.Stars)}" required></label>
        <label>${this.label('level')}<input type="number" name="level" min="1" max="${maxLevel}" value="${Math.min(profile.CurrentLevel,maxLevel)}" required></label>
        <label>${this.label('streak')}<input type="number" name="streak" min="0" max="9999" value="${escape(profile.streak)}" required></label>
      </div>
      <div class="admin-progress-head"><h3>${this.label('progress')}</h3><button class="secondary" type="button" data-admin="unlock">${this.label('unlock')}</button></div>
      <div class="admin-groups">${groups}</div>
      ${preserved.map(id => `<input type="hidden" name="stages" value="${escape(id)}">`).join('')}
      <div class="admin-actions">
        <button type="submit" class="primary">${this.label('save')}</button>
        ${profile.KidName ? `<button type="button" class="admin-danger secondary" data-admin="confirm">${this.label('remove')}</button>` : ''}
      </div>
    </form>
    ${profile.KidName ? `<form class="admin-confirm" data-admin-form="remove" hidden>
      <label>${this.label('confirm')} <bdi>${escape(profile.KidName)}</bdi><input type="text" name="nickname" dir="auto" autocomplete="off" required></label>
      <button class="admin-danger secondary">${this.label('remove')}</button>
      <button type="button" class="text-button" data-admin="cancel">${this.label('cancel')}</button>
    </form>` : ''}`;
  }

  click(event) {
    const button = event.target.closest('[data-admin]');
    if (!button) return;
    switch (button.dataset.admin) {
      case 'close': this.dialog.close(); break;
      case 'signOut': this.signOut(); this.render(); break;
      case 'select': this.edit(this.profiles[Number(button.dataset.index)]); break;
      case 'new': this.edit({KidName:'',CurrentLevel:1,Stars:0,CompletedJSON:['avatar_fox'],streak:0}); break;
      case 'reload': this.run(() => this.client.change('admin.list'), profiles => {
        this.profiles = profiles;
        this.draft = null;
        this.render();
      }); break;
      case 'confirm': {
        const confirmation = this.dialog.querySelector('[data-admin-form="remove"]');
        confirmation.hidden = false;
        confirmation.querySelector('input').focus();
        break;
      }
      case 'cancel': this.dialog.querySelector('[data-admin-form="remove"]').hidden = true; break;
      case 'unlock': {
        const form = button.form;
        const level = form.elements.level;
        if (!level.reportValidity()) break;
        const stages = this.chapters().filter(chapter => chapter.levels.length).flatMap(chapter => chapter.activities);
        const firstAfter = stages.findIndex(activity => activity.number === Number(level.value));
        const done = new Set(stages.slice(0, firstAfter < 0 ? stages.length : firstAfter).map(activity => activity.id));
        for (const box of form.querySelectorAll('input[type="checkbox"]')) if (done.has(box.value)) box.checked = true;
        break;
      }
    }
  }

  submit(event) {
    event.preventDefault();
    const form = event.target;
    const values = new FormData(form);
    if (form.dataset.adminForm === 'login') {
      this.run(() => this.client.signIn(values.get('key')), profiles => {
        this.profiles = profiles;
        this.notice = '';
        this.render();
        this.dialog.querySelector('[data-admin="new"]')?.focus();
      });
      return;
    }
    const origin = {original:this.draft.KidName, revision:this.draft.revision ?? ''};
    if (form.dataset.adminForm === 'remove') {
      if (values.get('nickname').trim() !== origin.original) return this.status('mismatch');
      this.run(() => this.client.change('admin.remove', origin), profiles => this.updated(profiles, 'removed'));
      return;
    }
    const profile = {
      KidName:values.get('nickname').trim(), CurrentLevel:Number(values.get('level')), Stars:Number(values.get('stars')),
      CompletedJSON:[`avatar_${values.get('avatar')}`, ...values.getAll('stages')],
    };
    this.run(() => this.client.change('admin.save', {...origin, profile, streak:Number(values.get('streak'))}),
      profiles => this.updated(profiles, 'saved', profile.KidName));
  }

  status(key) {
    this.notice = key;
    this.dialog.querySelector('[data-admin-status]').textContent = key ? this.label(key) : '';
  }

  async run(work, done) {
    if (this.busy) return;
    this.busy = true;
    const session = this.session;
    this.status('saving');
    this.dialog.setAttribute('aria-busy','true');
    try {
      const result = await work();
      if (this.session === session && this.dialog.open) done(result);
      else this.client.signOut();
    } catch (error) {
      if (this.session === session && this.dialog.open) this.status(error.message);
    } finally {
      this.busy = false;
      this.dialog.removeAttribute('aria-busy');
    }
  }

  updated(profiles, notice, name) {
    this.profiles = profiles;
    this.draft = profiles.find(profile => profile.KidName === name);
    this.notice = notice;
    this.render();
    this.onChange();
  }
}
