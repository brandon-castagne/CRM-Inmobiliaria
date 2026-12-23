'use strict';
/* Guarda el CRM en la base de datos del artefacto (capacidad "db" de Claude).
   Un documento por cliente, visita, captación y pendiente, más config/settings.
   Las mismas filas las puede leer y escribir Claude desde otro chat: por eso todo
   lo que llega se normaliza antes de mostrarse, y se guarda solo lo que cambió. */
const COLS=['clients','visits','captations','tasks'];
const SETTINGS_PATH='config/settings';
// Texto igual para el mismo contenido, sin importar el orden de los campos.
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(n=>[n,x[n]])):x);
const clone=v=>JSON.parse(JSON.stringify(v));

const Nube={
  db:null,ready:false,dead:false,
  known:new Map(),    // ruta -> contenido que ya está (o está yendo) a la nube
  pending:new Map(),  // ruta -> contenido por escribir (null = borrar)
  inflight:new Set(),
  seen:new Set(),
  retry:null,

  async start(onChange,onStatus){
    this.onChange=onChange;this.onStatus=onStatus;
    this.known.set(SETTINGS_PATH,canon(DEFAULT_SETTINGS));
    const slow=setTimeout(()=>onStatus('slow'),10000);
    this.clearSlow=()=>clearTimeout(slow);
    this.db=window.claude?.use?await window.claude.use('db'):null;
    if(!this.db){clearTimeout(slow);this.dead=true;onStatus('unavailable');return;}
    const fail=e=>{clearTimeout(slow);this.dead=true;console.error(e);onStatus('lost');};
    COLS.forEach(c=>this.db.collection(c).onSnapshot(s=>this.receive(c,s),fail));
    this.db.doc(SETTINGS_PATH).onSnapshot(s=>this.receiveSettings(s),fail);
  },
  mark(name,snap){
    if(snap.metadata.fromCache||this.seen.has(name))return;
    this.seen.add(name);
    if(this.seen.size===COLS.length+1){this.ready=true;this.clearSlow();this.onStatus('ready');}
  },
  busy(path){return this.pending.has(path)||this.inflight.has(path);},
  receive(col,snap){
    const local=new Map(data[col].map(r=>[r.id,r])),list=[],here=new Set();
    snap.docs.forEach(d=>{
      const path=col+'/'+d.id;here.add(path);
      if(this.busy(path)){if(local.has(d.id))list.push(local.get(d.id));return;} // gana lo que se está guardando aquí
      const rec=normalizeRecord(col,d.id,clone(d.data()));
      if(!rec){this.known.delete(path);return;}
      this.known.set(path,canon(rec));list.push(rec);
    });
    local.forEach((r,id)=>{const path=col+'/'+id;if(!here.has(path)&&this.busy(path))list.push(r);});
    [...this.known.keys()].forEach(p=>{if(p.startsWith(col+'/')&&!here.has(p)&&!this.busy(p))this.known.delete(p);});
    data[col]=list;
    this.mark(col,snap);this.onChange();
  },
  receiveSettings(snap){
    if(snap.exists&&!this.busy(SETTINGS_PATH)){data.settings={...DEFAULT_SETTINGS,...clone(snap.data())};this.known.set(SETTINGS_PATH,canon(data.settings));}
    this.mark('settings',snap);this.onChange();
  },
  /* Compara lo que hay en pantalla con lo ya guardado y sube solo las diferencias. */
  save(){
    if(!this.ready){toast('Todavía estoy cargando tus datos');return;}
    const now=new Map([[SETTINGS_PATH,data.settings]]);
    COLS.forEach(c=>data[c].forEach(r=>now.set(c+'/'+r.id,r)));
    now.forEach((r,path)=>{const j=canon(r);if(this.known.get(path)!==j){this.known.set(path,j);this.pending.set(path,JSON.parse(j));}});
    [...this.known.keys()].forEach(path=>{if(!now.has(path)){this.known.delete(path);this.pending.set(path,null);}});
    this.pump();
  },
  pump(){
    if(this.dead)return this.onStatus('lost');
    for(const path of this.pending.keys()){
      if(this.inflight.size>=4)break;
      if(!this.inflight.has(path))this.write(path);
    }
    this.onStatus(this.pending.size?'saving':'saved');
  },
  async write(path){
    const body=this.pending.get(path);this.inflight.add(path);
    let error=null;
    try{const ref=this.db.doc(path);if(body)await ref.set(body);else await ref.delete();if(this.pending.get(path)===body)this.pending.delete(path);}
    catch(e){error=e;console.error(path,e);}
    this.inflight.delete(path);
    if(!error){if(!this.retry)this.pump();return;}
    this.onStatus('error',error);
    if(['revoked','not_granted','capability_disabled'].includes(error.code)){this.dead=true;return this.onStatus('lost');}
    // Límite de velocidad o corte pasajero: esperar y seguir. Lo pendiente no se pierde mientras la página esté abierta.
    if(!this.retry)this.retry=setTimeout(()=>{this.retry=null;this.pump();},error.code==='quota_exceeded'||error.code==='invalid_argument'?60000:6000+Math.random()*3000);
  },
};

/* Lo que escribe Claude (o un respaldo viejo) puede venir incompleto: completar o descartar. */
const str=v=>typeof v==='string'?v:v==null?'':String(v);
const isoDate=v=>/^\d{4}-\d\d-\d\d/.test(str(v))&&!isNaN(new Date(str(v)))?str(v):'';
const withTime=v=>{const d=isoDate(v);return !d?'':d.length===10?d+'T10:00':/(Z|[+-]\d\d:?\d\d)$/.test(d)?localISO(new Date(d)):d.slice(0,16);};
function normalizeLog(log){return (Array.isArray(log)?log:[]).filter(l=>l&&withTime(l.date)).map((l,i)=>({...l,id:str(l.id)||'l'+i+'-'+str(l.date).replace(/\W/g,''),date:withTime(l.date),type:LOG_ICON[l.type]?l.type:'nota',note:str(l.note)}));}
function normalizeRecord(col,id,r){
  if(!r||typeof r!=='object')return null;
  r.id=id;
  if(col==='visits'){
    r.date=withTime(r.date);if(!r.date||!r.clientId)return null;
    r.code=normalizeCode(r.code)||str(r.code);r.status=VISIT_LABEL[r.status]?r.status:'programada';r.note=str(r.note);
    return r;
  }
  if(col==='tasks'){
    r.title=str(r.title).trim();if(!r.title)return null;
    r.type=Object.hasOwn(TASK_TYPES,r.type)?r.type:'tarea';r.date=isoDate(r.date).length===10?r.date:withTime(r.date);
    r.done=r.done===true;r.doneAt=withTime(r.doneAt);r.note=str(r.note);r.updatedAt=str(r.updatedAt);
    return r;
  }
  r.name=str(r.name).trim();if(!r.name)return null;
  r.phone=str(r.phone);r.phone2=str(r.phone2);r.notes=str(r.notes);
  r.log=normalizeLog(r.log);r.followUp=withTime(r.followUp);r.createdAt=withTime(r.createdAt);
  r.updatedAt=str(r.updatedAt);
  if(col==='clients'){
    r.stage=STAGE_LABEL[r.stage]?r.stage:'nuevo';r.priority=r.priority in PRIORITY_ORDER?r.priority:'tibia';
    r.tags=Array.isArray(r.tags)?r.tags.map(str).filter(Boolean):[];
    r.properties=(Array.isArray(r.properties)?r.properties:[]).map(p=>({...p,code:normalizeCode(p?.code)||'',note:str(p?.note),date:isoDate(p?.date).slice(0,10)})).filter(p=>p.code);
    r.budget=+r.budget||0;
    if(r.closing&&typeof r.closing!=='object')delete r.closing;
  }else{
    r.stage=CAPT_LABEL[r.stage]?r.stage:'prospecto';r.docs=r.docs&&typeof r.docs==='object'?r.docs:{};
    r.capturedAt=isoDate(r.capturedAt).slice(0,10);r.code=normalizeCode(r.code)||'';
  }
  return r;
}
