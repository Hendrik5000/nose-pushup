const params = new URLSearchParams(location.search);
const guest=params.has("guest");
const fail=params.has("fail");
const empty=params.has("empty");
const outside=params.has("outside");
const inactive=params.has("inactive");
const user={id:"me",is_anonymous:guest};
const season={id:"test-season",name:"Test-Saison",starts_on:"2020-01-01",ends_on:"2099-12-31",active:true};
const legacy=[{season_id:season.id,user_id:"me",points:3100,league:"elite"},{season_id:season.id,user_id:"other",points:999999,league:"elite"}];
let verified=empty?[]:[
 {season_id:season.id,user_id:"me",points:20,league:"bronze"},
 {season_id:season.id,user_id:"friend",points:500,league:"silver"},
 {season_id:season.id,user_id:"other",points:500,league:"silver"},
 {season_id:"past",user_id:"past",points:999999,league:"elite"}
];
if(outside) for(let i=0;i<51;i++) verified.push({season_id:season.id,user_id:"x"+i,points:100,league:"bronze"});
const names=[{id:"me",display_name:"Test Ich",xp:999999,avatar_url:null},{id:"friend",display_name:"Test Freund",xp:999999,avatar_url:null},{id:"other",display_name:"Test Andere",xp:999999,avatar_url:null},{id:"past",display_name:"Test Vorjahr",xp:999999,avatar_url:null}];
export const queries:unknown[]=[];
(window as any).queries=queries;
const tables:Record<string,any[]>={
 seasons:inactive?[]:[season], season_scores:legacy, verified_season_scores:guest?verified.filter(x=>x.user_id===user.id):verified,
 public_profiles:names, profiles:[{id:"me",coins:123}], shop_items:[{id:"shop",name:"Test Theme",kind:"theme",icon:"★",description:"Test",cost:50,sort_order:1}],
 user_items:[], friendships:[{requester_id:"friend",addressee_id:"me",status:"accepted"}]
};
function from(table:string) {
 const filters:any[]=[];const orders:any[]=[];let max=Infinity;let single=false;let projection="";
 const api:any={
 select(s:string){projection=s;return api},eq(k:string,v:any){filters.push((r:any)=>r[k]===v);return api},
 lte(k:string,v:any){filters.push((r:any)=>r[k]<=v);return api},gte(k:string,v:any){filters.push((r:any)=>r[k]>=v);return api},
 or(){return api},in(k:string,vs:string[]){filters.push((r:any)=>vs.includes(r[k]));return api},
 order(k:string,o:any={ascending:true}){orders.push([k,o.ascending]);return api},limit(n:number){max=n;return api},maybeSingle(){single=true;return api},
 then(resolve:any,reject:any){
   queries.push({table,projection,max,single,orders});
   if(!tables[table]) return Promise.reject(Error("unexpected table "+table)).then(resolve,reject);
   if(table==="verified_season_scores"&&fail)return Promise.resolve({data:null,error:{message:"test missing verified source"}}).then(resolve,reject);
   const rows=tables[table].filter(r=>filters.every(f=>f(r))).sort((a,b)=>{for(const [k,asc] of orders){if(a[k]===b[k])continue;return (a[k]>b[k]?1:-1)*(asc?1:-1)}return 0}).slice(0,max)
     .map(r=>projection==="*"?r:Object.fromEntries(projection.split(",").map(k=>[k.trim(),r[k.trim()]])));
   return Promise.resolve({data:single?rows[0]??null:rows,error:null}).then(resolve,reject);
 }
 };return api;
}
export const supabase={auth:{getUser:async()=>({data:{user},error:null})},from,rpc:async()=>({error:null})};
