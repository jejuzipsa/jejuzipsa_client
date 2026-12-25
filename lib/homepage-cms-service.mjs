import {validateContent,createPublication,publicContent} from './homepage-cms.mjs';
// Adapter contract: readActive(), readVersion(version), commit(publication, expectedVersion).
// commit must atomically persist the immutable version and advance the active pointer.
export function createCmsService({store,clock=()=>new Date().toISOString()}) {
 const authorize=account=>{
  if(account?.role!=='site_admin'||typeof account.id!=='string'||!account.id.trim()) throw new Error('FORBIDDEN');
 };
 async function publish(account,content,expectedVersion,restoredFrom=null){
  authorize(account);
  const active=await store.readActive();
  const publication=createPublication({content,previousVersion:active?.version??0,expectedVersion,actor:account.id,timestamp:clock(),restoredFrom});
  await store.commit(publication,expectedVersion);
  return publicContent(publication);
 }
 return {
  async readPublic(){const active=await store.readActive();return active?publicContent(active):null;},
  async readAdmin(account){authorize(account);return store.readActive();},
  async publish(account,content,expectedVersion){return publish(account,validateContent(content),expectedVersion);},
  async restore(account,version,expectedVersion){
   authorize(account);
   if(!Number.isSafeInteger(version)||version<1)throw new Error('INVALID_RESTORE');
   const old=await store.readVersion(version);
   if(!old||old.version!==version)throw new Error('VERSION_NOT_FOUND');
   return publish(account,old.content,expectedVersion,version);
  }
 };
}
