import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { baseCards, transforms } from './questions.ts';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const text=(s:unknown,max:number)=>{if(typeof s!=='string'||!s.trim()||s.trim().length>max)throw Error('Sprawdź wpisane dane.');return s.trim()};
async function checked(q:any){const r=await q;if(r.error){console.error(r.error);throw Error('Nie udało się zapisać lub odczytać danych. Spróbuj ponownie.')}return r.data}
async function teacher(b:any){const s=await checked(db.from('czynnik_sessions').select('*').eq('id',b.id).eq('teacher_hash',await hash(text(b.token,100))).maybeSingle());if(!s)throw Error('Nieprawidłowy prywatny link nauczyciela.');return s}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return new Response('{}',{status:405,headers});
 try{
 const raw=await req.text();if(raw.length>20000)throw Error('Zbyt dużo danych.');const b=JSON.parse(raw);let out:any={};
 if(b.action==='create'){
 const secret=token(),code=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
 const s=await checked(db.from('czynnik_sessions').insert({code,class_name:text(b.name,80),teacher_hash:await hash(secret)}).select('id,code,class_name,closed').single());out={...s,token:secret};
 }else if(b.action==='info'||b.action==='join'){
 const s=await checked(db.from('czynnik_sessions').select('id,class_name,closed').eq('code',text(b.code,20).toUpperCase()).maybeSingle());
 if(!s||s.closed)throw Error('Sesja nie istnieje lub została zamknięta.');
 if(b.action==='info')out={class_name:s.class_name};else{
 const count=await db.from('czynnik_players').select('id',{count:'exact',head:true}).eq('session_id',s.id);if(count.error||count.count!>=500)throw Error('Sesja osiągnęła limit uczestników.');
 const secret=token(),p=await checked(db.from('czynnik_players').insert({session_id:s.id,name:text(b.name,60),token_hash:await hash(secret)}).select('id,name').single());out={...p,token:secret,class_name:s.class_name};
 }
 }else if(b.action==='save'){
 const p=await checked(db.from('czynnik_players').select('id,session_id').eq('id',b.id).eq('token_hash',await hash(text(b.token,100))).maybeSingle());if(!p)throw Error('Nieprawidłowy dostęp ucznia.');
 const s=await checked(db.from('czynnik_sessions').select('closed').eq('id',p.session_id).single());if(s.closed)throw Error('Nauczyciel zamknął sesję.');
 const r=b.result;if(!Array.isArray(r.answers)||r.answers.length>15||!Array.isArray(r.checks)||r.checks.length!==3)throw Error('Nieprawidłowe odpowiedzi.');
 const seen=new Set();const answers=r.answers.map((a:any)=>{
 const k=a.stage+':'+a.key;if(seen.has(k))throw Error('Powtórzona odpowiedź.');seen.add(k);
 const q=a.stage===1?baseCards.find(c=>c.term===a.key):a.stage===2?transforms.find(c=>c.factor===a.key):null;
 if(!q|| (a.stage===1?!['factor','variable'].includes(a.answer):!Number.isInteger(a.answer)||a.answer<0||a.answer>2))throw Error('Nieprawidłowa odpowiedź.');
 const correct=a.stage===1?(q as any).type:(q as any).correct;
 return {stage:a.stage,key:a.key,answer:a.answer,correct,ok:a.answer===correct};});
 const score=answers.filter((a:any)=>a.ok).length;
 const result={answers,score,stage:Math.min(3,Math.max(1,Number(r.stage)||1)),ownFactor:String(r.ownFactor||'').slice(0,100),ownVariable:String(r.ownVariable||'').slice(0,2000),checks:r.checks.map(Boolean),finished:!!r.finished&&answers.length===15};
 await checked(db.from('czynnik_attempts').upsert({player_id:p.id,run_id:text(r.runId,36),result,updated_at:new Date().toISOString()}));out={saved:true,score};
 }else if(['report','close','delete'].includes(b.action)){
 const s=await teacher(b);
 if(b.action==='delete'){await checked(db.from('czynnik_sessions').delete().eq('id',s.id));out={deleted:true}}
 else if(b.action==='close'){await checked(db.from('czynnik_sessions').update({closed:!!b.closed}).eq('id',s.id));out={closed:!!b.closed}}
 else{const players=await checked(db.from('czynnik_players').select('id,name,created_at,czynnik_attempts(run_id,result,updated_at)').eq('session_id',s.id).order('created_at'));out={id:s.id,code:s.code,class_name:s.class_name,closed:s.closed,created_at:s.created_at,players}}
 }else throw Error('Nieznana operacja.');
 return new Response(JSON.stringify(out),{headers});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:'Błąd żądania.'}),{headers,status:400})}
});
