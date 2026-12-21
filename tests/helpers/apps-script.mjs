import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const ADMIN_KEY = 'mock-admin-key-do-not-use-in-production';
const code = readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8');

export function appsScript(profiles = [], {now = Date.now(), rows, quiet = false, adminKey = ADMIN_KEY} = {}) {
  const props = {PROFILE_SHEET_ID:'test',ADMIN_KEY:adminKey};
  const headers = ['KidName','CurrentLevel','Stars','CompletedJSON'];
  const values = rows?.map(row => [...row]) ?? [headers, ...profiles.map(profile => [
    profile.KidName,profile.CurrentLevel,profile.Stars,JSON.stringify(profile.CompletedJSON),
  ])];
  const table = records => ({
    getLastRow:() => records.length,
    getRange:(row, col, count, width) => ({
      setNumberFormat() {},
      getValues:() => records.slice(row-1,row+count-1).map(entry => entry.slice(col-1,col+width-1)),
      setValues:([entry]) => records[row-1].splice(col-1,width,...entry),
    }),
    appendRow:entry => records.push(Array.from(entry)),
    insertRowsBefore:(row,count) => records.splice(row-1,0,...Array.from({length:count},()=>[])),
    deleteRow:row => records.splice(row-1,1),
  });
  const sheets = new Map([['Sheet1',table(values)]]);
  const spreadsheet = {
    getSheetByName:name => sheets.get(name),
    insertSheet:name => {
      const sheet = table([]);
      sheets.set(name,sheet);
      return sheet;
    },
  };
  const context = vm.createContext({
    Date:class extends Date { static now() { return now; } },
    SpreadsheetApp:{openById:() => spreadsheet,flush() {}},
    PropertiesService:{getScriptProperties:() => ({
      getProperty:name => props[name],
      getProperties:() => ({...props}),
      setProperties:changes => Object.assign(props, changes),
      deleteProperty:name => delete props[name],
    })},
    LockService:{getScriptLock:() => ({tryLock:() => true,releaseLock() {}})},
    Utilities:{
      DigestAlgorithm:{SHA_256:'sha256'}, Charset:{UTF_8:'utf8'},
      computeDigest:(algorithm,value,encoding) => [...createHash(algorithm).update(value,encoding).digest()],
      getUuid:randomUUID,
      formatDate:(date,zone) => {
        const parts = new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
        const fields = Object.fromEntries(parts.map(part=>[part.type,part.value]));
        return `${fields.year}-${fields.month}-${fields.day}`;
      },
    },
    ContentService:{
      MimeType:{JSON:'json'},
      createTextOutput:content => ({setMimeType:() => content}),
    },
    console:quiet ? {error() {}} : console,
  });
  vm.runInContext(code,context);
  const GET = () => JSON.parse(context.doGet());
  const POST = body => JSON.parse(context.doPost({postData:{contents:JSON.stringify(body)}}));
  return {GET,POST,values, advance:ms => { now += ms; }};
}
