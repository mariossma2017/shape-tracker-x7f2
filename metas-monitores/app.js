const STORAGE_KEY = 'lemar_metas_monitores_v1';
const BASE_PAYMENT = 700;
const MAX_PAYMENT = 840;
const RULES = [
  {id:'rnc',name:'RNC por responsabilidade por milhão de km',type:'SETOR',better:'menor',weight:20,target:21,unit:'índice',format:v=>fmt(v,1),attain:v=>v<=21?1.2:0,range:'Até 21,0'},
  {id:'dss',name:'DSS realizados presencialmente',type:'INDIVIDUAL',better:'maior',weight:25,target:28,unit:'quantidade',format:v=>fmt(v,0),attain:v=>v<20?0:v<28?.8:v<36?1:1.2,range:'20 / 28 / 36'},
  {id:'speed',name:'Alertas de velocidade por milhão de km',type:'SETOR',better:'menor',weight:10,target:12000,unit:'índice',format:v=>fmt(v,0),attain:v=>v<=12000?1.2:0,range:'Até 12.000'},
  {id:'disciplinary',name:'Tratativa das orientações disciplinares',type:'SETOR',better:'maior',weight:30,target:.8,unit:'percentual',format:v=>pct(v),attain:v=>v>=.8?1.2:0,range:'80% ou mais'},
  {id:'critical',name:'Acompanhamento de motoristas críticos',type:'INDIVIDUAL',better:'maior',weight:15,target:2,unit:'quantidade',format:v=>fmt(v,0),attain:v=>v<1?0:v<2?.8:v<3?1:1.2,range:'1 / 2 / 3'}
];
// A meta personalizada usa um campo independente, sem converter os DSS históricos.
const VAGNER_CONTENT_START = '2026-12';
const VAGNER_CONTENT_RULE = {
  ...RULES.find(r=>r.id==='dss'),
  id:'ssmaContent', name:'Produção dos conteúdos de SSMA',
  unit:'percentual', target:1, format:v=>pct(v),
  attain:v=>v===.8?.8:v===1?1:v===1.2?1.2:0,
  range:'80% / 100% / 120%', delivery:true
};
const normalizeMonitor = name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
function isVagner(m){return !!m&&(normalizeMonitor(m.name)==='vagner-alegre'||m.id==='vagner-alegre')}
function rulesFor(m,month=state.activeMonth){
  return isVagner(m)&&month>=VAGNER_CONTENT_START
    ? RULES.map(r=>r.id==='dss'?VAGNER_CONTENT_RULE:r)
    : RULES;
}
const defaultState={version:1,activeMonth:new Date().toISOString().slice(0,7),monitors:[],months:{}};
let state=loadState();let currentView='general';let showMonitorNames=true;

const el=id=>document.getElementById(id);const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));const money=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);const fmt=(v,d=0)=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});const pct=v=>`${fmt((v||0)*100,0)}%`;const monthLabel=m=>{const [y,mo]=m.split('-');return new Date(Number(y),Number(mo)-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'})};
function loadState(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY))||structuredClone(defaultState)}catch{return structuredClone(defaultState)}}
function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));render()}
function monthData(id){state.months[state.activeMonth]??={};state.months[state.activeMonth][id]??={};return state.months[state.activeMonth][id]}
function sectorData(){state.months[state.activeMonth]??={};const bucket=state.months[state.activeMonth];if(!bucket._sector){const legacy=state.monitors.map(m=>bucket[m.id]).find(Boolean)||{};bucket._sector={rnc:legacy.rnc??null,speed:legacy.speed??null,disciplinary:legacy.disciplinary??null}}return bucket._sector}
function goalBaseValue(rule){return rule.type==='SETOR'?BASE_PAYMENT*.4*(rule.weight/60):BASE_PAYMENT*.6*(rule.weight/40)}
function score(id){const individual=monthData(id);const shared=sectorData();const goals=rulesFor(state.monitors.find(m=>m.id===id)).map(r=>{const raw=r.type==='SETOR'?shared[r.id]:individual[r.id];const has=raw!==undefined&&raw!==null&&raw!=='';const a=has?r.attain(Number(raw)):0;const baseValue=Math.round(goalBaseValue(r)*100)/100;return {...r,raw,has,attainment:a,points:r.weight*a,baseValue,maxValue:Math.round(baseValue*1.2*100)/100,value:Math.round(baseValue*a*100)/100}});const points=goals.reduce((s,g)=>s+g.points,0);const sectorPayment=Math.round(goals.filter(g=>g.type==='SETOR').reduce((s,g)=>s+g.value,0)*100)/100;const individualPayment=Math.round(goals.filter(g=>g.type==='INDIVIDUAL').reduce((s,g)=>s+g.value,0)*100)/100;const payment=Math.round((sectorPayment+individualPayment)*100)/100;const achievement=payment/BASE_PAYMENT;const band=achievement<.8?0:achievement<1?80:achievement<1.2?100:120;return{goals,points,payment,sectorPayment,individualPayment,missed:Math.max(0,Math.round((MAX_PAYMENT-payment)*100)/100),achievement,band}}
function initials(name){return name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}
function toast(msg){const t=el('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400)}
function renderNav(){el('monitorNav').innerHTML=state.monitors.map(m=>`<button class="nav-item ${currentView===m.id?'active':''}" data-view="${esc(m.id)}"><span class="avatar">${esc(initials(m.name))}</span><span><strong>${esc(m.name)}</strong><small>${money(score(m.id).payment)}</small></span></button>`).join('');document.querySelector('.nav-item.general').classList.toggle('active',currentView==='general');document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{currentView=b.dataset.view;render()})}
function reportHeader(label){return `<div class="report-header"><div class="report-brand-wrap"><img class="report-logo" src="assets/logo-ssma.png" alt="Logo SSMA"><div class="report-brand">LEMAR <span style="color:#b49200">TRANSPORTES</span><small style="display:block;font-size:11px;letter-spacing:.08em;color:#666;margin-top:3px">SEGURANÇA • SAÚDE • MEIO AMBIENTE</small></div></div><div class="report-meta"><strong>${esc(label)}</strong><br>${monthLabel(state.activeMonth)}</div></div>`}
function render(){el('monthInput').value=state.activeMonth;el('mainContent').classList.toggle('general-report',currentView==='general');renderNav();if(currentView==='general')renderGeneral();else{const m=state.monitors.find(x=>x.id===currentView);if(!m){currentView='general';return render()}renderIndividual(m)}}
function kpis(s){return `<div class="kpi-grid"><div class="kpi green"><small>Prêmio total</small><strong>${money(s.payment)}</strong><span class="value-pill green">Somatório das cinco metas</span></div><div class="kpi yellow"><small>Resultado do setor</small><strong>${money(s.sectorPayment)}</strong><span>40% do valor-base • máximo ${money(336)}</span></div><div class="kpi"><small>Resultado individual</small><strong>${money(s.individualPayment)}</strong><span>60% do valor-base • máximo ${money(504)}</span></div><div class="kpi red"><small>Faltou para o máximo</small><strong>${money(s.missed)}</strong><span class="value-pill red">Máximo: ${money(MAX_PAYMENT)}</span></div></div>`}
function analysis(s){const weak=s.goals.filter(g=>g.attainment<1.2);if(!weak.length)return `Premiação máxima de ${money(MAX_PAYMENT)}: todas as metas atingiram 120%. O foco agora é manter a consistência no próximo ciclo.`;const zero=weak.filter(g=>g.attainment===0);const names=(zero.length?zero:weak).map(g=>g.name).join(', ');return `${s.achievement>=1?'Bom resultado no ciclo.':'O resultado exige atenção.'} ${zero.length?'As metas sem valor conquistado foram':'As principais oportunidades de evolução são'}: ${names}. Cada indicador é contabilizado separadamente e faltaram ${money(s.missed)} para a premiação máxima.`}
function renderIndividual(m){const s=score(m.id);el('mainContent').innerHTML=`${reportHeader(`Relatório individual — ${m.name}`)}<section class="page-head"><div><div class="eyebrow">RELATÓRIO INDIVIDUAL • ${monthLabel(state.activeMonth).toUpperCase()}</div><h1>${esc(m.name)}</h1><p>Desempenho, remuneração e oportunidades de evolução.</p></div><div class="actions no-print"><button class="btn secondary" id="renameBtn">Renomear</button><button class="btn danger" id="deleteBtn">Excluir</button><button class="btn dark" id="printBtn">Exportar PDF individual</button></div></section>${kpis(s)}<div class="grid-2"><section class="panel"><div class="panel-head"><div><h2>Resultado financeiro por meta</h2><span class="panel-sub">Os campos amarelos são editáveis</span></div></div><div class="goal-list">${s.goals.map(g=>goalRow(m,g)).join('')}</div></section><section><div class="panel"><div class="panel-head"><h2>Composição da premiação</h2><span class="panel-sub">valor conquistado por indicador</span></div><div class="chart-list">${s.goals.map(g=>`<div class="chart-item"><header><span>${shortName(g.name)}</span><strong>${money(g.value)} / ${money(g.maxValue)}</strong></header><div class="chart-track"><div class="chart-fill ${g.attainment===1.2?'green':''}" style="width:${Math.min(100,g.attainment/1.2*100)}%"></div></div></div>`).join('')}</div></div><div class="analysis-box"><h3>Análise do desempenho</h3><p>${analysis(s)}</p></div></section></div><section class="panel critical-notes-panel"><div class="panel-head"><div><h2>Observações — acompanhamento de motoristas críticos</h2><span class="panel-sub">Registro individual por monitor e competência • incluído no PDF</span></div></div><div style="padding:18px"><label for="criticalNotes" style="display:block;font-weight:600;margin-bottom:8px">Observações do acompanhamento</label><textarea id="criticalNotes" rows="5" placeholder="Registre os motoristas acompanhados, ações realizadas, evolução e próximos passos..." style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #d1d5db;border-radius:8px;font:inherit;resize:vertical">${esc(monthData(m.id).criticalNotes||'')}</textarea><small id="criticalNotesStatus" class="no-print" style="display:block;margin-top:6px">Salvamento automático ao sair do campo.</small></div></section>`;bindIndividual(m)}
function shortName(n){return n.replace('INDICADOR DE ','').replace('ÍNDICE DE ','').replace(' por milhão de km','').slice(0,44)}
function goalRow(m,g){
  const cls=g.attainment===1.2?'good':g.attainment>=.8?'warn':'bad';
  const isPercent=g.unit==='percentual';
  const displayValue=g.has?(isPercent?Number(g.raw)*100:g.raw):'';
  const shared=g.type==='SETOR';
  const attrs=`data-monitor="${esc(m.id)}" data-goal="${g.id}" data-percent="${isPercent}" aria-label="Real do mês para ${g.name}"`;
  const control=g.delivery
    ? `<select class="actual-input delivery-input" ${attrs}>${[['','Selecionar'],[0,'0%'],[80,'80%'],[100,'100%'],[120,'120%']].map(([v,label])=>`<option value="${v}" ${String(displayValue)===String(v)?'selected':''}>${label}</option>`).join('')}</select>`
    : `<input class="actual-input ${shared?'shared-input':''}" type="number" step="1" min="0" ${isPercent?'max="100"':''} value="${displayValue}" ${attrs} ${shared?'readonly':''}>`;
  const criteria=g.delivery?`<div class="delivery-criteria">
    <div><b>80%</b><span>Produzir os conteúdos de SSMA</span><strong>${money(g.baseValue*.8)}</strong></div>
    <div><b>100%</b><span>Produzir os conteúdos e realizar DSS com os motoristas</span><strong>${money(g.baseValue)}</strong></div>
    <div><b>120%</b><span>Produzir os conteúdos e realizar os treinamentos práticos da integração</span><strong>${money(g.maxValue)}</strong></div>
  </div>`:'';
  return `<div class="goal-row ${shared?'shared-goal':''} ${g.delivery?'delivery-goal':''}"><div class="goal-title"><strong>${g.name}</strong><small>${g.type} • Meta: ${g.range} • Base ${money(g.baseValue)}${shared?' • Preenchimento centralizado':''}</small></div>${control}<div class="attainment ${cls}">${pct(g.attainment)}</div><div class="points">${money(g.value)}</div>${criteria}</div>`;
}
function bindIndividual(m){const notes=el('criticalNotes');if(notes){notes.addEventListener('change',()=>{monthData(m.id).criticalNotes=notes.value;localStorage.setItem(STORAGE_KEY,JSON.stringify(state));el('criticalNotesStatus').textContent='Observações salvas.'});}document.querySelectorAll('.actual-input').forEach(input=>input.onchange=()=>{monthData(input.dataset.monitor)[input.dataset.goal]=input.value===''?null:(input.dataset.percent==='true'?Number(input.value)/100:Number(input.value));saveState()});el('printBtn').onclick=()=>window.print();el('renameBtn').onclick=()=>{const n=prompt('Novo nome do monitor:',m.name)?.trim();if(n){m.name=n;saveState()}};el('deleteBtn').onclick=()=>{if(confirm(`Excluir ${m.name}? O histórico deste monitor também será removido.`)){state.monitors=state.monitors.filter(x=>x.id!==m.id);Object.values(state.months).forEach(x=>delete x[m.id]);currentView='general';saveState()}}}
const goalLabels={
  rnc:'RNC por milhão de km',
  dss:'DSS realizados presencialmente',
  ssmaContent:'Produção dos conteúdos de SSMA',
  speed:'Alertas de velocidade',
  disciplinary:'Tratativas disciplinares',
  critical:'Acompanhamento de motoristas críticos'
};
function goalTone(attainment){return attainment>=1.2?'max':attainment>=1?'met':attainment>=.8?'partial':'low'}
function monitorComparison(scores){
  if(!scores.length)return `<section class="panel comparison-panel"><div class="panel-head"><h2>Resultado por monitor</h2></div><p class="empty">Cadastre os monitores para comparar os resultados mensais.</p></section>`;
  return `<section class="comparison-panel" aria-labelledby="comparisonTitle">
    <div class="comparison-heading"><div><h2 id="comparisonTitle">Resultado por monitor</h2><p>Premiação individual e atingimento de cada meta</p></div>
      <div class="comparison-key"><span><i class="key-dot low"></i>0%</span><span><i class="key-dot partial"></i>80%</span><span><i class="key-dot met"></i>100%</span><span><i class="key-dot max"></i>120%</span></div>
    </div>
    <div class="monitor-comparison-grid">
      ${state.monitors.map((m,i)=>{
        const result=scores[i];
        const name=showMonitorNames?m.name:`Monitor ${String(i+1).padStart(2,'0')}`;
        return `<article class="monitor-comparison-card">
          <div class="monitor-card-top"><div class="monitor-card-identity"><span class="monitor-card-avatar">${esc(showMonitorNames?initials(name):String(i+1).padStart(2,'0'))}</span><h3>${esc(name)}</h3></div>
            <span class="award-label">Prêmio conquistado</span>
            <strong class="monitor-award">${money(result.payment)}</strong>
            <div class="monitor-card-summary"><span>${pct(result.achievement)} da base</span><span>Máx. ${money(MAX_PAYMENT)}</span></div>
          </div>
          <div class="monitor-deliveries">
            ${result.goals.map(g=>{
              const tone=g.has?goalTone(g.attainment):'pending';
              return `<div class="monitor-delivery ${tone}"><div class="monitor-delivery-row"><span>${esc(goalLabels[g.id]||g.name)}</span><b class="delivery-pct" title="${g.has?'Atingimento da meta':'Resultado ainda não lançado'}">${g.has?pct(g.attainment):'—'}</b></div><div class="monitor-track"><span style="width:${Math.min(100,g.attainment/1.2*100)}%"></span></div></div>`;
            }).join('')}
          </div>
        </article>`;
      }).join('')}
    </div>
    ${scores.some(s=>s.goals.some(g=>!g.has))?'<p class="comparison-note">— Resultado não lançado; não gera premiação até o preenchimento.</p>':''}
  </section>`;
}
function sectorIndicators(scores){
  const order=[RULES[0],RULES[1],VAGNER_CONTENT_RULE,...RULES.slice(2)];
  return order.flatMap(r=>{
    const gs=scores.flatMap(s=>s.goals.filter(g=>g.id===r.id));
    if(!gs.length&&(scores.length||r.id==='ssmaContent'))return [];
    return [{...r,avgAtt:gs.reduce((a,g)=>a+g.attainment,0)/(gs.length||1),maxed:gs.filter(g=>g.attainment===1.2).length,eligible:gs.length}];
  });
}
function renderGeneral(){
  const scores=state.monitors.map(m=>score(m.id));
  const count=scores.length||1;
  const avg=scores.reduce((a,s)=>a+s.points,0)/count;
  const note=Math.min(100,avg/120*100);
  const light=note>90?'green':note>=70?'yellow':'red';const lightLabel=light==='green'?'VERDE':light==='yellow'?'AMARELO':'VERMELHO';
  const payroll=scores.reduce((a,s)=>a+s.payment,0);
  const missed=scores.reduce((a,s)=>a+s.missed,0);
  const bands=[0,80,100,120].map(b=>scores.filter(s=>s.band===b).length);
  const deg=bands.map(x=>x/count*360);const d1=deg[0],d2=d1+deg[1],d3=d2+deg[2];
  const sector=sectorIndicators(scores);
  const shared=sectorData();
  const sectorControls=RULES.filter(r=>r.type==='SETOR').map(r=>{
    const raw=shared[r.id];const value=raw===null||raw===undefined?'':r.unit==='percentual'?Number(raw)*100:raw;
    return `<label class="sector-control"><span>${r.name}</span><small>Meta: ${r.range}</small><input class="sector-control-input" type="number" min="0" step="1" ${r.unit==='percentual'?'max="100"':''} value="${value}" data-goal="${r.id}" data-percent="${r.unit==='percentual'}"></label>`;
  }).join('');
  el('mainContent').innerHTML=`
    ${reportHeader(showMonitorNames?'Relatório mensal de desempenho':'Relatório geral do setor — dados anonimizados')}
    <section class="page-head general-page-head"><div><div class="eyebrow">VISÃO GERAL DO SETOR • ${monthLabel(state.activeMonth).toUpperCase()}</div><h1>Performance dos monitores</h1><p>${showMonitorNames?'Resultados consolidados do mês':'Relatório sem identificação nominal'}</p></div><div class="actions no-print"><label class="privacy-toggle"><input type="checkbox" id="hideNames" ${showMonitorNames?'':'checked'}> Ocultar nomes</label><button class="btn dark" id="printGeneralBtn">Exportar PDF geral</button></div></section>
    <div class="kpi-grid"><div class="kpi traffic ${light}"><small>Nota geral do setor</small><div class="traffic-value"><span class="traffic-light ${light}"></span><strong>${fmt(note,1)}%</strong></div><span>Farol ${lightLabel} • Verde acima de 90%</span></div><div class="kpi green"><small>Remuneração total</small><strong>${money(payroll)}</strong><span>${state.monitors.length} monitores avaliados</span></div><div class="kpi red"><small>Valor não conquistado</small><strong>${money(missed)}</strong><span>comparado ao potencial máximo</span></div><div class="kpi"><small>Na faixa máxima</small><strong>${bands[3]}</strong><span>${fmt(bands[3]/count*100,0)}% do setor</span></div></div>
    ${monitorComparison(scores)}
    <section class="sector-details">
      <div class="sector-details-title"><h2>Indicadores consolidados do setor</h2><span>${monthLabel(state.activeMonth)}</span></div>
      <section class="panel sector-control-panel"><div class="panel-head"><div><h2>Metas compartilhadas do setor</h2><span class="panel-sub">Preencha uma vez; os valores serão aplicados a todos os monitores</span></div></div><div class="sector-control-grid">${sectorControls}</div></section>
      <div class="grid-2"><section class="panel"><div class="panel-head"><h2>Distribuição das faixas</h2><span class="panel-sub">sem nomes</span></div><div class="donut-wrap"><div class="donut" style="background:${scores.length?`conic-gradient(var(--red) 0 ${d1}deg,#f59e0b ${d1}deg ${d2}deg,var(--yellow) ${d2}deg ${d3}deg,var(--green) ${d3}deg 360deg)`:'#e5e7eb'}"></div><div class="legend">${[['#c73535','0%',bands[0]],['#f59e0b','80%',bands[1]],['#f4c400','100%',bands[2]],['#16834a','120%',bands[3]]].map(x=>`<div class="legend-row"><span class="dot" style="background:${x[0]}"></span><strong>${x[1]}</strong><span>${x[2]} monitor(es)</span></div>`).join('')}</div></div></section>
      <section class="panel"><div class="panel-head"><h2>Atingimento por indicador</h2><span class="panel-sub">média dos monitores elegíveis</span></div><div class="sector-metrics">${sector.map(s=>`<div class="sector-row"><header><span>${esc(goalLabels[s.id]||s.name)}</span><strong>${pct(s.avgAtt)}</strong></header><div class="chart-track" style="margin-top:8px"><div class="chart-fill ${s.avgAtt>=1.2?'green':''}" style="width:${Math.min(100,s.avgAtt/1.2*100)}%"></div></div><small>${s.maxed} de ${s.eligible} na faixa máxima</small></div>`).join('')}</div></section></div>
      <div class="analysis-box"><h3>Leitura executiva do setor</h3><p>${generalAnalysis(scores,sector,payroll,missed,note)}</p></div>
    </section>`;
  el('hideNames').onchange=e=>{showMonitorNames=!e.target.checked;renderGeneral()};
  el('printGeneralBtn').onclick=()=>window.print();
  document.querySelectorAll('.sector-control-input').forEach(input=>input.onchange=()=>{sectorData()[input.dataset.goal]=input.value===''?null:(input.dataset.percent==='true'?Number(input.value)/100:Number(input.value));saveState()});
}
function generalAnalysis(scores,sector,payroll,missed,note){if(!scores.length)return 'Preencha as metas compartilhadas, cadastre os monitores e informe as metas individuais para gerar a análise.';const critical=[...sector].sort((a,b)=>a.avgAtt-b.avgAtt)[0];const max=scores.filter(s=>s.band===120).length;return `A nota geral do setor é ${fmt(note,1)}%. O setor possui ${scores.length} monitor(es), com ${max} na faixa máxima. Cada indicador foi contabilizado individualmente na composição do resultado. A remuneração calculada é ${money(payroll)} e o valor não conquistado é ${money(missed)}. O indicador que mais exige atenção é “${critical.name}”, com atingimento médio de ${pct(critical.avgAtt)}.`}

el('monthInput').onchange=e=>{state.activeMonth=e.target.value;saveState()};
el('addMonitorBtn').onclick=()=>{el('monitorName').value='';el('monitorDialog').showModal()};
el('monitorForm').onsubmit=e=>{if(e.submitter?.value==='cancel')return;const name=el('monitorName').value.trim();if(!name){e.preventDefault();return}let id=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');if(state.monitors.some(m=>m.id===id))id+=`-${Date.now().toString().slice(-4)}`;state.monitors.push({id,name});currentView=id;saveState();toast('Monitor adicionado')};
el('exportJsonBtn').onclick=()=>{const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`backup-metas-monitores-${state.activeMonth}.json`;a.click();URL.revokeObjectURL(a.href);toast('Backup JSON exportado')};
el('importJsonInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const imported=JSON.parse(await file.text());if(!imported.monitors||!imported.months)throw new Error();if(confirm('Importar este backup substituirá os dados atuais. Continuar?')){state=imported;currentView='general';saveState();toast('Backup restaurado')}}catch{alert('Arquivo JSON inválido ou incompatível.')}e.target.value=''};
render();

function registerWebMcp(){
  const context=document.modelContext;if(!context?.registerTool)return;
  const register=tool=>Promise.resolve(context.registerTool(tool)).catch(()=>{});
  register({name:'read_sector_summary',title:'Consultar resumo do setor',description:'Retorna o resumo anonimizado da competência atual, sem nomes dos monitores.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute(){const scores=state.monitors.map(m=>score(m.id));return{competencia:state.activeMonth,quantidadeMonitores:scores.length,remuneracaoTotal:scores.reduce((a,s)=>a+s.payment,0),valorNaoConquistado:scores.reduce((a,s)=>a+s.missed,0)}}});
  register({name:'set_sector_month_results',title:'Lançar metas do setor',description:'Atualiza uma vez as três metas compartilhadas do setor para a competência informada.',inputSchema:{type:'object',properties:{competencia:{type:'string',pattern:'^\\d{4}-\\d{2}$'},rnc:{type:'number',minimum:0},speed:{type:'number',minimum:0},disciplinary:{type:'number',minimum:0,maximum:1}},required:['competencia','rnc','speed','disciplinary'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){state.activeMonth=input.competencia;state.months[input.competencia]??={};state.months[input.competencia]._sector={rnc:input.rnc,speed:input.speed,disciplinary:input.disciplinary};saveState();return{competencia:input.competencia,metasSetor:state.months[input.competencia]._sector}}});
  register({name:'set_monitor_month_results',title:'Lançar metas individuais',description:'Atualiza as duas metas individuais. Para Vagner Alegre a partir de dezembro de 2026, use ssmaContent (0, 0.8, 1 ou 1.2) no lugar de dss.',inputSchema:{type:'object',properties:{monitorId:{type:'string'},competencia:{type:'string',pattern:'^\\d{4}-\\d{2}$'},dss:{type:'number',minimum:0},ssmaContent:{type:'number',enum:[0,.8,1,1.2]},critical:{type:'number',minimum:0}},required:['monitorId','competencia','critical'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){
    const monitor=state.monitors.find(m=>m.id===input.monitorId);
    if(!monitor)throw new Error('Monitor não encontrado');
    const contentRule=rulesFor(monitor,input.competencia).some(r=>r.id==='ssmaContent');
    if(contentRule&&(![0,.8,1,1.2].includes(input.ssmaContent)||input.dss!==undefined))throw new Error('Informe ssmaContent (0, 0.8, 1 ou 1.2), sem dss.');
    if(!contentRule&&(!Number.isFinite(input.dss)||input.dss<0||input.ssmaContent!==undefined))throw new Error('Informe dss, sem ssmaContent.');
    state.activeMonth=input.competencia;state.months[input.competencia]??={};state.months[input.competencia][input.monitorId]??={};
    const individual=state.months[input.competencia][input.monitorId];
    if(contentRule)individual.ssmaContent=input.ssmaContent;else individual.dss=input.dss;
    individual.critical=input.critical;saveState();
    const result=score(input.monitorId);return{monitorId:input.monitorId,competencia:input.competencia,resultadoSetor:result.sectorPayment,resultadoIndividual:result.individualPayment,premioTotal:result.payment,faltouParaMaximo:result.missed};
  }})

}
registerWebMcp();

