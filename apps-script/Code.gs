// Install as the profile Web App entry point. Configuration is in Script Properties.
const PROFILE_HEADERS = ['KidName', 'CurrentLevel', 'Stars', 'CompletedJSON'];
const SHEET1_HEADERS = [...PROFILE_HEADERS, 'LastUpdated'];
const REVISION_PREFIX = 'profile-revision:';
const ACTIVITY_HEADERS = ['ProfileKey','Week','Device','Seconds','LastPlayed'];
const ACTIVITY_ZONE = 'America/Toronto';
const ADMIN_MIN_LENGTH = 5;
const ADMIN_MAX_LENGTH = 256;
const ADMIN_ATTEMPT_LIMIT = 5;
const ADMIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_FAILURES_PROPERTY = 'admin-failed-attempts';

function doGet() {
  return response_(tryRequest_(() => {
    const store = openProfiles_();
    const revisions = {};
    const properties = store.properties.getProperties();
    for (const property of Object.keys(properties)) {
      if (property.startsWith(REVISION_PREFIX)) {
        revisions[property.slice(REVISION_PREFIX.length)] = JSON.parse(properties[property]);
      }
    }
    return {
      admin:validAdminKey_(store.properties.getProperty('ADMIN_KEY')) ? 1 : 0,
      activity:1,
      profiles:readProfiles_(store).map(row => row.profile),
      revisions,
    };
  }));
}

function doPost(event) {
  return response_(tryRequest_(() => {
    const raw = event?.postData?.contents;
    if (typeof raw !== 'string' || raw.length > 16000) return {error:'invalid'};
    let body;
    try { body = JSON.parse(raw); } catch { return {error:'invalid'}; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {error:'invalid'};
    const properties = PropertiesService.getScriptProperties();
    if (body.action === 'activity.record') return recordActivity_(openProfiles_(properties), body);
    if (body.action) {
      const error = authorizeAdmin_(properties,body.adminKey);
      if (error) return {error};
      return editProfiles_(openProfiles_(properties), body);
    }
    return updateProgress_(openProfiles_(properties), body);
  }));
}

function tryRequest_(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {error:'busy'};
  try {
    return work();
  } catch (error) {
    console.error(error.message);
    return {error:'server'};
  } finally {
    lock.releaseLock();
  }
}

function response_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function openProfiles_(properties = PropertiesService.getScriptProperties()) {
  const spreadsheet = SpreadsheetApp.openById(properties.getProperty('PROFILE_SHEET_ID'));
  const sheet = spreadsheet.getSheetByName(properties.getProperty('PROFILE_SHEET_NAME') || 'Sheet1');
  if (!sheet) throw new Error('Profile sheet is missing');
  const hasLastUpdated = ensureProfileHeaders_(sheet);
  return {sheet, spreadsheet, properties, hasLastUpdated};
}

function ensureProfileHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET1_HEADERS);
    SpreadsheetApp.flush();
    return true;
  }
  const first = sheet.getRange(1,1,1,5).getValues()[0];
  if (PROFILE_HEADERS.every((header,index) => header === first[index])) return first[4] === 'LastUpdated';
  const profile = profile_(Object.fromEntries(PROFILE_HEADERS.map((header,index) => [header,first[index]])),false);
  const timestamp = first[4];
  const isTimestamp = Object.prototype.toString.call(timestamp) === '[object Date]' ||
    (typeof timestamp === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(timestamp));
  let isProgress = false;
  try { isProgress = Array.isArray(JSON.parse(first[3])); } catch {}
  if (!profile || !isTimestamp || !Number.isFinite(new Date(timestamp).getTime()) || !isProgress) {
    throw new Error('Profile sheet headers do not match');
  }
  // The original web app could put a player in row 1. Insert above it rather than replacing it.
  sheet.insertRowsBefore(1,1);
  sheet.getRange(1,1,1,SHEET1_HEADERS.length).setValues([SHEET1_HEADERS]);
  SpreadsheetApp.flush();
  return true;
}

function validAdminKey_(key) {
  return typeof key === 'string' && key.length >= ADMIN_MIN_LENGTH && key.length <= ADMIN_MAX_LENGTH;
}

function authorizeAdmin_(properties, supplied) {
  const expected = properties.getProperty('ADMIN_KEY');
  if (!validAdminKey_(expected)) return 'unauthorized';
  const now = Date.now();
  const previous = JSON.parse(properties.getProperty(ADMIN_FAILURES_PROPERTY) || 'null');
  const active = previous?.until > now;
  if (active && previous.count >= ADMIN_ATTEMPT_LIMIT) return 'rate_limited';
  if (checkKey_(expected,supplied)) {
    if (previous) properties.deleteProperty(ADMIN_FAILURES_PROPERTY);
    return null;
  }
  properties.setProperties({[ADMIN_FAILURES_PROPERTY]:JSON.stringify({
    count:active ? previous.count + 1 : 1,
    until:active ? previous.until : now + ADMIN_ATTEMPT_WINDOW_MS,
  })});
  return 'unauthorized';
}

function checkKey_(expected, supplied) {
  if (!validAdminKey_(supplied)) return false;
  const a = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, expected, Utilities.Charset.UTF_8);
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, supplied, Utilities.Charset.UTF_8);
  let mismatch = 0;
  for (let index = 0; index < a.length; index++) mismatch |= a[index] ^ b[index];
  return mismatch === 0;
}

function identity_(name) {
  return name.trim().toLowerCase();
}

function revisionKey_(name) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity_(name), Utilities.Charset.UTF_8);
  return REVISION_PREFIX + bytes.map(byte => (byte & 255).toString(16).padStart(2,'0')).join('');
}

function revision_(properties, name) {
  return JSON.parse(properties.getProperty(revisionKey_(name)) || 'null');
}

function setRevisions_(properties, changes) {
  const updates = {};
  for (const [name, state] of changes) updates[revisionKey_(name)] = JSON.stringify(state);
  properties.setProperties(updates);
}

function number_(value, max) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function profile_(row, input) {
  if (typeof row?.KidName !== 'string') return null;
  const KidName = row.KidName.trim();
  if (!KidName || (input && (KidName.length > 20 || /^[=+@-]/.test(KidName) || /[\u0000-\u001F\u007F]/.test(KidName)))) return null;
  const CurrentLevel = Number(row.CurrentLevel);
  const Stars = Number(row.Stars);
  if (!number_(CurrentLevel, 9999) || CurrentLevel < 1 || !number_(Stars, 99999)) return null;
  let completed = row.CompletedJSON;
  if (!input && typeof completed === 'string') {
    try { completed = JSON.parse(completed); } catch { completed = []; }
  }
  if (!Array.isArray(completed) || completed.length > 450 ||
      completed.some(value => typeof value !== 'string' || value.length > 128)) return null;
  return {KidName,CurrentLevel,Stars,CompletedJSON:[...new Set(completed)]};
}

function readProfiles_(store, includeDeleted = false) {
  const count = store.sheet.getLastRow() - 1;
  if (count < 1) return [];
  const rows = store.sheet.getRange(2,1,count,store.hasLastUpdated ? 5 : 4).getValues();
  return rows.flatMap((values,index) => {
    const profile = profile_(Object.fromEntries(PROFILE_HEADERS.map((header,i) => [header,values[i]])), false);
    if (!profile) return [];
    const state = revision_(store.properties, profile.KidName);
    if (state?.deleted && !includeDeleted) return [];
    if (store.hasLastUpdated) profile.LastUpdated = values[4] ?? '';
    return [{row:index+2, profile, state}];
  });
}

function findProfile_(rows, name) {
  return typeof name === 'string' ? rows.find(item => identity_(item.profile.KidName) === identity_(name)) : undefined;
}

function writeProfile_(store, row, profile) {
  const values = [profile.KidName,profile.CurrentLevel,profile.Stars,JSON.stringify(profile.CompletedJSON)];
  if (store.hasLastUpdated) values.push(new Date(Date.now()).toISOString());
  if (row) store.sheet.getRange(row,1,1,values.length).setValues([values]);
  else store.sheet.appendRow(values);
  SpreadsheetApp.flush();
}

function adminList_(store) {
  const stats = activitySummary_(store);
  return {ok:true, profiles:readProfiles_(store).map(({profile,state}) => ({
    ...profile, revision:state?.revision ?? '', streak:state?.streak ?? 0,
    activity:stats.get(revisionKey_(profile.KidName)) ?? {weeklySeconds:0,totalSeconds:0,lastPlayed:null},
  }))};
}

function editProfiles_(store, body) {
  if (body.action === 'admin.list') return adminList_(store);
  if (body.action !== 'admin.save' && body.action !== 'admin.remove') return {error:'invalid'};
  const rows = readProfiles_(store, true);
  const source = findProfile_(rows, body.original);
  if (body.original && (!source || source.state?.deleted ||
      (source.state?.revision ?? '') !== body.revision)) return {error:'conflict'};

  if (body.action === 'admin.remove') {
    if (!source) return {error:'conflict'};
    setRevisions_(store.properties, [[source.profile.KidName, {revision:Utilities.getUuid(),deleted:true}]]);
    store.sheet.deleteRow(source.row);
    editActivityOwner_(store, source.profile.KidName);
    SpreadsheetApp.flush();
    return adminList_(store);
  }

  const profile = profile_(body.profile, true);
  if (!profile || !number_(body.streak, 9999)) return {error:'invalid'};
  const target = findProfile_(rows, profile.KidName);
  if (target && !target.state?.deleted && target.row !== source?.row) return {error:'duplicate'};
  const renamed = source && identity_(source.profile.KidName) !== identity_(profile.KidName);
  const changes = [[profile.KidName, {revision:Utilities.getUuid(),streak:body.streak}]];
  if (renamed) changes.push([source.profile.KidName, {revision:Utilities.getUuid(),deleted:true}]);

  if (target?.state?.deleted && renamed) {
    // Reuse the retired row and remove the former nickname.
    writeProfile_(store,target.row,profile);
    store.sheet.deleteRow(source.row);
    SpreadsheetApp.flush();
  } else {
    writeProfile_(store,source?.row ?? target?.row,profile);
  }
  setRevisions_(store.properties, changes);
  if (renamed) editActivityOwner_(store,source.profile.KidName,profile.KidName);
  return adminList_(store);
}

function updateProgress_(store, body) {
  const incoming = profile_(body, true);
  if (!incoming) return {error:'invalid'};
  const state = revision_(store.properties, incoming.KidName);
  if (state?.deleted || (state?.revision ?? '') !== (body.Revision ?? '')) return {error:'stale_profile'};
  const saved = findProfile_(readProfiles_(store), incoming.KidName);
  if (!saved) {
    writeProfile_(store, undefined, incoming);
    return {ok:true};
  }
  const prior = saved.profile;
  const completed = new Set([...prior.CompletedJSON, ...incoming.CompletedJSON.filter(id => !id.startsWith('avatar_'))]);
  const newlySolved = incoming.CompletedJSON.filter(id => /^level_\d+_\d+$/.test(id) && !prior.CompletedJSON.includes(id)).length;
  const previouslySolved = prior.CompletedJSON.filter(id => /^level_\d+_\d+$/.test(id) && !incoming.CompletedJSON.includes(id)).length;
  writeProfile_(store, saved.row, {
    KidName:prior.KidName,
    CurrentLevel:Math.max(prior.CurrentLevel, incoming.CurrentLevel),
    Stars:Math.max(prior.Stars + newlySolved, incoming.Stars + previouslySolved),
    CompletedJSON:[...completed],
  });
  return {ok:true};
}


function activityWeek_(timestamp) {
  const date = new Date(Utilities.formatDate(new Date(timestamp),ACTIVITY_ZONE,'yyyy-MM-dd')+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay()+6)%7);
  return date.toISOString().slice(0,10);
}

function activitySheet_(store, create) {
  const name = 'CheckmateActivity';
  let sheet = store.spreadsheet.getSheetByName(name);
  if (!sheet && create) {
    sheet = store.spreadsheet.insertSheet(name);
    sheet.appendRow(ACTIVITY_HEADERS);
    sheet.getRange('A:C').setNumberFormat('@');
  }
  if (sheet) {
    const headers = sheet.getRange(1,1,1,5).getValues()[0];
    if (ACTIVITY_HEADERS.some((header,index) => header !== headers[index])) throw new Error('Activity sheet headers do not match');
  }
  return sheet;
}

function activityRows_(sheet) {
  const count = (sheet?.getLastRow() ?? 0) - 1;
  return count > 0 ? sheet.getRange(2,1,count,5).getValues() : [];
}

function recordActivity_(store, body) {
  if (typeof body.KidName !== 'string' || typeof body.device !== 'string' ||
      !/^[a-f0-9]{32}$/.test(body.device) || !number_(body.seconds,610000) || body.seconds < 1 ||
      !number_(body.lastPlayed,Date.now()+300000) || body.week !== activityWeek_(body.lastPlayed)) return {error:'invalid'};
  const row = findProfile_(readProfiles_(store),body.KidName);
  if (!row || (row.state?.revision ?? '') !== (body.revision ?? '')) return {error:'stale_profile'};
  const id = revisionKey_(row.profile.KidName);
  const source = body.revision ? body.device + ':' + body.revision : body.device;
  const sheet = activitySheet_(store,true);
  const rows = activityRows_(sheet);
  const index = rows.findIndex(([profile,week,device]) => profile === id && week === body.week && device === source);
  if (index === -1) sheet.appendRow([id,body.week,source,body.seconds,body.lastPlayed]);
  else {
    const [, , , seconds,lastPlayed] = rows[index];
    if (body.seconds > seconds || body.lastPlayed > lastPlayed) {
      sheet.getRange(index+2,4,1,2).setValues([[Math.max(seconds,body.seconds),Math.max(lastPlayed,body.lastPlayed)]]);
    }
  }
  SpreadsheetApp.flush();
  return {ok:true};
}

function activitySummary_(store) {
  const summary = new Map();
  const currentWeek = activityWeek_(Date.now());
  for (const [id,week, ,seconds,lastPlayed] of activityRows_(activitySheet_(store,false))) {
    const record = summary.get(id) ?? {weeklySeconds:0,totalSeconds:0,lastPlayed:null};
    record.totalSeconds += Number(seconds);
    if (week === currentWeek) record.weeklySeconds += Number(seconds);
    record.lastPlayed = Math.max(record.lastPlayed ?? 0,Number(lastPlayed));
    summary.set(id,record);
  }
  return summary;
}

function editActivityOwner_(store, original, nickname) {
  const sheet = activitySheet_(store,false);
  const rows = activityRows_(sheet);
  const prior = revisionKey_(original);
  for (let index = rows.length-1; index >= 0; index--) {
    if (rows[index][0] !== prior) continue;
    if (nickname) sheet.getRange(index+2,1,1,1).setValues([[revisionKey_(nickname)]]);
    else sheet.deleteRow(index+2);
  }
}
