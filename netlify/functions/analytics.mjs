import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
const HASH="581719d64da9f230a6dc539d1e72a4c02f12e17d06fb33eb215489b59d2cafaf";
const propertyIds=new Set(["red-snapper-side-a","oleander-side-b","red-snapper-side-b","oleander-side-a","campeche-side-a","campeche-side-b","prospect-ave","carter-creek","general"]);
const eventIds=new Set(["booking","contact","form_submit"]);
const headers={"Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8","X-Robots-Tag":"noindex, nofollow"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const auth=(req)=>{
 const token=(req.headers.get("authorization")||"").match(/^Bearer ([A-Za-z0-9_-]{24,80})$/)?.[1];
 if(!token)return false;
 return timingSafeEqual(createHash("sha256").update(token).digest(),Buffer.from(HASH,"hex"));
};
const store=()=>getStore({name:"lurie-click-counts-v1",consistency:"strong"});
const originOK=req=>["https://lurieestates.com","https://www.lurieestates.com"].includes(req.headers.get("origin")||"") && (req.headers.get("sec-fetch-site")||"same-origin")==="same-origin";
const getDate=(d=new Date())=>d.toISOString().slice(0,10);
const ago=(d,n)=>new Date(d.getTime()-n*86400000);
async function increment(db,day,event,id){
 const key="month/"+day.slice(0,7);
 for(let attempt=0;attempt<6;attempt++){
   const current=await db.getWithMetadata(key,{type:"json"});
   const data=current?.data||{}; const row=data[day]||{};
   const total=Object.values(row).reduce((sum,n)=>sum+(Number.isSafeInteger(n)?n:0),0);
   if(total>=2000)return false;
   const metric=event+"|"+id;
   row[metric]=(Number.isSafeInteger(row[metric])?row[metric]:0)+1;data[day]=row;
   const result=await db.setJSON(key,data,current?{onlyIfMatch:current.etag}:{onlyIfNew:true});
   if(result.modified)return true;
 }
 return false;
}
async function report(db,n){
 const now=new Date(),dates=Array.from({length:n},(_,i)=>getDate(ago(now,i))).reverse(),months=[...new Set(dates.map(d=>d.slice(0,7)))];
 const parts=await Promise.all(months.map(m=>db.get("month/"+m,{type:"json"})));
 const all=Object.assign({},...parts.filter(Boolean));
 const rows=Object.fromEntries([...propertyIds].map(id=>[id,{booking:0,contact:0,form_submit:0}]));
 const byDay=[];
 for(const day of dates){
   const counts={booking:0,contact:0,form_submit:0};
   for(const [metric,value] of Object.entries(all[day]||{})){
     const [event,id]=metric.split("|");
     if(!eventIds.has(event)||!propertyIds.has(id)||!Number.isSafeInteger(value)||value<0)continue;
     counts[event]+=value; rows[id][event]+=value;
   }
   byDay.push({day,...counts});
 }
 const totals=byDay.reduce((a,b)=>({booking:a.booking+b.booking,contact:a.contact+b.contact,form_submit:a.form_submit+b.form_submit}),{booking:0,contact:0,form_submit:0});
 return {days:n,start:dates[0],end:dates.at(-1),totals,properties:rows,byDay};
}
export default async req=>{
 try{
   const url=new URL(req.url);
   if(req.method==="GET"&&url.searchParams.get("health")==="1")return json({status:"ready"});
   if(req.method==="GET"){
     if(!auth(req))return json({error:"Unauthorized"},401);
     const n=Number(url.searchParams.get("days")||30);
     if(![7,30,90].includes(n))return json({error:"Invalid date range"},400);
     return json(await report(store(),n));
   }
   if(req.method!=="POST")return json({error:"Method not allowed"},405);
   if(url.searchParams.get("selftest")==="1"){
     if(!auth(req))return json({error:"Unauthorized"},401);
     const db=store(),key="test/"+randomUUID();
     try{await db.setJSON(key,{ok:true});const val=await db.get(key,{type:"json"});return json({ok:val?.ok===true});}
     finally{await db.delete(key);}
   }
   if(!originOK(req))return json({error:"Origin not allowed"},403);
   if(req.headers.get("dnt")==="1"||req.headers.get("sec-gpc")==="1")return new Response(null,{status:204,headers});
   const raw=await req.text();if(raw.length>300)return json({error:"Invalid event"},400);
   let entry;try{entry=JSON.parse(raw)}catch{return json({error:"Invalid event"},400)}
   if(!entry||typeof entry!=="object"||!eventIds.has(entry.event)||!propertyIds.has(entry.property))return json({error:"Invalid event"},400);
   if(entry.event==="booking"&&(entry.property==="general"||entry.property==="carter-creek"))return json({error:"Invalid event"},400);
   if(entry.event==="form_submit"&&entry.property!=="general")return json({error:"Invalid event"},400);
   const ok=await increment(store(),getDate(),entry.event,entry.property);
   return ok?new Response(null,{status:204,headers}):json({error:"Count limit reached or retry unavailable"},429);
 }catch{return json({error:"Analytics temporarily unavailable"},503);}
};