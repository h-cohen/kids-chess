import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const ADMIN_KEY = 'mock-admin-key-do-not-use-in-production';
const code = readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8');

export function appsScript(profiles = []) {
  const props = {PROFILE_SHEET_ID:'test',ADMIN_KEY};
  const headers = ['KidName','CurrentLevel','Stars','CompletedJSON'];
  const values = [headers, ...profiles.map(profile => [
    profile.KidName,profile.CurrentLevel,profile.Stars,JSON.stringify(profile.CompletedJSON),
  ])];
  const sheet = {
    getLastRow:() => values.length,
    getRange:(row, col, count, width) => ({
      getValues:() => values.slice(row-1,row+count-1).map(entry => entry.slice(col-1,col+width-1)),
      setValues:([entry]) => { values[row-1] = [...entry,...values[row-1].slice(entry.length)]; },
    }),
    appendRow:entry => values.push(entry),
    deleteRow:row => values.splice(row-1,1),
  };
  const context = vm.createContext({
    SpreadsheetApp:{openById:() => ({getSheetByName:() => sheet}),flush() {}},
    PropertiesService:{getScriptProperties:() => ({
      getProperty:name => props[name],
      getProperties:() => ({...props}),
      setProperties:changes => Object.assign(props, changes),
    })},
    LockService:{getScriptLock:() => ({tryLock:() => true,releaseLock() {}})},
    Utilities:{
      DigestAlgorithm:{SHA_256:'sha256'}, Charset:{UTF_8:'utf8'},
      computeDigest:(algorithm,value,encoding) => [...createHash(algorithm).update(value,encoding).digest()],
      getUuid:randomUUID,
    },
    ContentService:{
      MimeType:{JSON:'json'},
      createTextOutput:content => ({setMimeType:() => content}),
    },
    console,
  });
  vm.runInContext(code,context);
  const GET = () => JSON.parse(context.doGet());
  const POST = body => JSON.parse(context.doPost({postData:{contents:JSON.stringify(body)}}));
  return {GET,POST,values};
}
