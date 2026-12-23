'use strict';
/* Avisos: copia al Google Calendar del usuario las citas del CRM que tienen hora.
   El CRM manda. Cada evento lleva una referencia (CRMREF-tasks-<id>) en la descripción y en
   cada pasada se compara lo que hay en el calendario con lo que debería haber: así no se
   duplica nada aunque otro chat de Claude cree el evento o una llamada quede a medias.
   Al calendario solo va el título y la hora: nunca celulares, códigos ni direcciones. */
const CAL='Google Calendar',CAL_TZ='America/La_Paz',CAL_DAYS=180;
const CRM_URL='https://claude.ai/artifact/HCq2PbZLB3wsZnWERyrmL7';
const calTime=local=>Date.parse(local+':00-04:00'); // Bolivia no cambia de hora
const calLocal=ms=>new Date(ms-4*3600e3).toISOString().slice(0,19);

const Calendario={
  mcp:null,checked:false,running:false,again:false,timer:null,last:'',error:'',when:'',
  on(){return !!(this.mcp&&S().calendar);},
  async start(){this.mcp=await window.claude?.use?.('mcp')??null;this.checked=true;this.paint();this.soon();},
  /* Qué citas deben estar en el calendario ahora mismo. */
  wanted(){
    const now=Date.now(),max=now+CAL_DAYS*864e5,out=new Map();
    const add=(ref,title,date,min)=>{const start=calTime(date);if(start>now&&start<max)out.set(ref,{title,start,end:start+min*60000});};
    data.tasks.forEach(t=>{if(!t.done&&t.date.length>10)add('tasks-'+t.id,t.title,t.date,t.type==='reunion'?60:30);});
    data.visits.forEach(v=>{
      if(v.status!=='programada')return;
      const name=S().calNames?(clientById(v.clientId)?.name||'').trim().split(/\s+/)[0]:'';
      add('visits-'+v.id,name?'Visita con '+name:'Visita',v.date,60);
    });
    return out;
  },
  /* Tras un cambio: esperar un momento y pasar solo si las citas cambiaron. */
  soon(){
    if(!this.on()||!Nube.ready||Nube.dead)return;
    const changed=()=>JSON.stringify([...this.wanted()])!==this.last;
    if(!changed())return;
    clearTimeout(this.timer);this.timer=setTimeout(()=>{if(changed())this.run();},1500);
  },
  async call(tool,input){
    const r=await this.mcp.callTool(CAL,tool,input,{cache:false}),p=r?.payload;
    if(!p||typeof p!=='object')throw {code:'upstream_error',message:'respuesta inesperada de '+tool};
    return p;
  },
  async existing(){
    const found=[],base={fullText:'CRMREF',startTime:calLocal(Date.now()),endTime:calLocal(Date.now()+(CAL_DAYS+30)*864e5),timeZone:CAL_TZ,pageSize:250};
    let token='';
    for(let i=0;i<8;i++){
      const p=await this.call('list_events',token?{...base,pageToken:token}:base);
      if(!Array.isArray(p.events)&&!('timeZone' in p))throw {code:'upstream_error',message:'lista de eventos sin formato conocido'};
      (p.events||[]).forEach(e=>{const m=/CRMREF-((?:tasks|visits)-[\w.~:@+-]+)/.exec(e.description||'');if(m)found.push({ref:m[1],id:e.id,title:e.summary||'',start:Date.parse(e.start?.dateTime||'')});});
      token=p.nextPageToken||'';if(!token)return found;
    }
    throw {code:'upstream_error',message:'demasiados eventos'};
  },
  async run(){
    if(!this.on()||!Nube.ready||Nube.dead)return false;
    if(this.running){this.again=true;return false;}
    clearTimeout(this.timer);this.running=true;this.error='';this.paint();
    try{
      const want=this.wanted(),sig=JSON.stringify([...want]),done=new Set();
      for(const e of await this.existing()){
        const w=done.has(e.ref)?null:want.get(e.ref);
        if(w){
          done.add(e.ref);
          if(e.title!==w.title||e.start!==w.start)await this.call('update_event',{eventId:e.id,summary:w.title,startTime:calLocal(w.start),endTime:calLocal(w.end),timeZone:CAL_TZ});
        }else if(!(e.start<=Date.now()))await this.call('delete_event',{eventId:e.id}); // lo que ya empezó queda como historial
      }
      for(const [ref,w] of want)if(!done.has(ref))await this.call('create_event',{summary:w.title,startTime:calLocal(w.start),endTime:calLocal(w.end),timeZone:CAL_TZ,visibility:'private',
        description:`Detalles en Mi CRM: ${CRM_URL}\nRef: CRMREF-${ref}`,overrideReminders:[{method:'popup',minutes:60},{method:'popup',minutes:10}]});
      this.last=sig;this.when=tf.format(new Date());
    }catch(e){console.error('calendario',e);this.error=this.explain(e);}
    this.running=false;this.paint();
    if(this.again){this.again=false;this.soon();}
    return !this.error;
  },
  explain(e){
    return {needs_reauth:'vuelve a conectar Google Calendar en Claude → Ajustes → Conectores',
      server_not_connected:'conecta Google Calendar en Claude → Ajustes → Conectores',
      selection_required:'tienes más de un Google Calendar conectado; elige uno cuando Claude te pregunte',
      approval_required:'falta tu permiso; toca Reintentar y acepta',
      not_in_manifest:'no diste permiso para usar Google Calendar en esta página',
      blocked_by_policy:'Claude no permite usar Google Calendar desde esta página',
      rate_limited:'demasiados cambios seguidos; reintenta en unos minutos',
      tool_error:'Google Calendar rechazó el cambio; reintenta'}[e?.code]||'Google Calendar no respondió; reintenta en un momento';
  },
  async enable(){
    if(!this.mcp||!Nube.ready)return;
    data.settings.calendar=true;saveData();this.last='';this.paint();
    if(await this.run())toast('Avisos activados');
  },
  paint(){
    const on=this.on(),retry='<button type="button" class="secondary" data-cal="run">Reintentar</button>';
    const state=this.running?'Actualizando…':this.error?`<span class="warn">⚠ Avisos sin actualizar: ${esc(this.error)}.</span>`:this.when?`Actualizado: ${esc(this.when)}`:'Activado.';
    $('#calBox').innerHTML=!this.checked?'<p class="muted small">Comprobando…</p>'
      :!this.mcp?'<p class="muted small">No disponible en esta vista de Claude.</p>'
      :on?`<p class="small" role="status" style="margin:10px 0">${state}</p><div class="stack">${this.error?retry:''}<label class="check"><input type="checkbox" id="calNames" ${S().calNames?'checked':''} /> Mostrar el nombre del cliente en las visitas</label><button type="button" class="ghost" data-cal="off">Desactivar avisos</button></div>`
      :'<div class="stack"><button type="button" class="primary" data-cal="on">Activar avisos</button></div>';
    const n=$('#calNote'),offer=this.mcp&&!on&&Nube.ready&&this.wanted().size>0;
    n.hidden=!(offer||on&&this.error);
    n.innerHTML=offer?'<button type="button" class="secondary full" data-cal="on">🔔 Avisarme antes de cada cita</button>':on&&this.error?`<p class="small" role="status">${state}</p>${retry}`:'';
    $('#timeHint').hidden=!on;
  },
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-cal]');if(!b)return;
  if(b.dataset.cal==='on')Calendario.enable();
  else if(b.dataset.cal==='run')Calendario.run();
  else{data.settings.calendar=false;saveData();Calendario.error='';Calendario.paint();toast('Los avisos ya creados siguen en tu calendario');}
});
document.addEventListener('change',e=>{if(e.target.id==='calNames'){data.settings.calNames=e.target.checked;saveData();}});
