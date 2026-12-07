// Install as the profile Web App entry point. Configuration is in Script Properties.
const PROFILE_HEADERS = ['KidName', 'CurrentLevel', 'Stars', 'CompletedJSON'];
const REVISION_PREFIX = 'profile-revision:';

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
      admin:(store.properties.getProperty('ADMIN_KEY') || '').length >= 32 ? 1 : 0,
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
    if (body.action) {
      if (!checkKey_(properties.getProperty('ADMIN_KEY'), body.adminKey)) return {error:'unauthorized'};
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
  const sheet = spreadsheet.getSheetByName(properties.getProperty('PROFILE_SHEET_NAME') || 'Profiles');
  if (!sheet) throw new Error('Profile sheet is missing');
  const headers = sheet.getRange(1, 1, 1, 4).getValues()[0];
  if (PROFILE_HEADERS.some((name, index) => headers[index] !== name)) throw new Error('Profile sheet headers do not match');
  return {sheet, properties};
}

function checkKey_(expected, supplied) {
  if (typeof expected !== 'string' || expected.length < 32 || typeof supplied !== 'string' || supplied.length > 256) return false;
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
  if (!Array.isArray(completed) || completed.length > 180 ||
      completed.some(value => typeof value !== 'string' || value.length > 128)) return null;
  return {KidName,CurrentLevel,Stars,CompletedJSON:[...new Set(completed)]};
}

function readProfiles_(store, includeDeleted = false) {
  const count = store.sheet.getLastRow() - 1;
  if (count < 1) return [];
  const rows = store.sheet.getRange(2,1,count,4).getValues();
  return rows.flatMap((values,index) => {
    const profile = profile_(Object.fromEntries(PROFILE_HEADERS.map((header,i) => [header,values[i]])), false);
    if (!profile) return [];
    const state = revision_(store.properties, profile.KidName);
    if (state?.deleted && !includeDeleted) return [];
    return [{row:index+2, profile, state}];
  });
}

function findProfile_(rows, name) {
  return typeof name === 'string' ? rows.find(item => identity_(item.profile.KidName) === identity_(name)) : undefined;
}

function writeProfile_(store, row, profile) {
  const values = [profile.KidName,profile.CurrentLevel,profile.Stars,JSON.stringify(profile.CompletedJSON)];
  if (row) store.sheet.getRange(row,1,1,4).setValues([values]);
  else store.sheet.appendRow(values);
  SpreadsheetApp.flush();
}

function adminList_(store) {
  return {ok:true, profiles:readProfiles_(store).map(({profile,state}) => ({
    ...profile, revision:state?.revision ?? '', streak:state?.streak ?? 0,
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
