type Row=Record<string,any>;
export const state={rows:[] as Row[],updates:0,notifications:[] as unknown[],deny:false,onUpdate:null as ((row:Row)=>void)|null};
export function reset(row:Row){state.rows=[{...row}];state.updates=0;state.notifications=[];state.deny=false;state.onUpdate=null;}
export const supabaseAdmin={from(table:string){
  if(table!=="battles")throw Error("unexpected table");
  let conditions:Array<(r:Row)=>boolean>=[],newRow:Row|null=null,update:Row|null=null,limit=Infinity,columns="",single=false;
  const q:any={
    select(cols:string){columns=cols;return q},
    eq(key:string,value:any){conditions.push(r=>r[key]===value);return q},
    is(key:string,value:any){conditions.push(r=>r[key]===value);return q},
    neq(key:string,value:any){conditions.push(r=>r[key]!==value);return q},
    order(){return q},
    limit(n:number){limit=n;return q},
    maybeSingle(){single=true;return q},
    update(values:Row){update=values;return q},
    insert(values:Row){newRow=values;return q},
    then(resolve:any,reject:any){
      try{
        let selected=state.rows.filter(r=>conditions.every(f=>f(r))).slice(0,limit);
        if(newRow){const row={id:"created-"+state.rows.length, guest_id:null,...newRow};state.rows.push(row);selected=[row];}
        if(update){
          if(state.deny) return Promise.resolve({data:null,error:{message:"permission denied"}}).then(resolve,reject);
          if(state.onUpdate&&selected[0]){const fn=state.onUpdate;state.onUpdate=null;fn(selected[0]);selected=state.rows.filter(r=>conditions.every(f=>f(r))).slice(0,limit);}
          for(const row of selected){Object.assign(row,update);state.updates++;}
        }
        const data=selected.map(r=>Object.fromEntries(columns.split(",").map(k=>[k.trim(),r[k.trim()]])));
        return Promise.resolve({data:single?data[0]??null:data,error:null}).then(resolve,reject);
      }catch(e){return Promise.reject(e).then(resolve,reject)}
    }
  };return q;
}};
export async function sendPushNotification(user:string,payload:unknown){state.notifications.push({user,payload});}
