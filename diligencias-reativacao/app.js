/* Diligências de Reativação — protótipo independente, local-first.
 * Código estático público; NENHUM dado de diligência é enviado à Vercel.
 * Dados, inclusive fotografias, são cifrados localmente em IndexedDB (AES-256-GCM).
 * Não substitui gestão institucional de sigilo fiscal, custódia ou autorização de uso.
 */
'use strict';
const VERSION='1.0.0';
const LS_DB='dief-reativacao-v1';
const DB_STORE='kv';
const VAULT_KEY='cofre';
const KDF_ITERATIONS=310000;
const MAX_PHOTOS_PER_VISIT=15;
const SOURCE_URL='https://www.legisweb.com.br/legislacao/?id=250889';
const $=sel=>document.querySelector(sel);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const onlyDigits=x=>String(x||'').replace(/\D/g,'');
const id=()=>crypto.randomUUID();
const localDate=(d=new Date())=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Boa_Vista',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`};
const localHour=(d=new Date())=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Boa_Vista',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
const brDate=x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x)?x.split('-').reverse().join('/'):x||'—';
const fmtStamp=x=>x?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Boa_Vista'}):'—';
const fmtCNPJ=x=>{const n=onlyDigits(x);return n.length===14?n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):x||'—'};
const MOTIVOS={gim:'Omissão de GIM — art. 124, II, d',pgdas:'Omissão de PGDAS-D — art. 124, II, d',cnpj:'Irregularidade no CNPJ/JUCERR — art. 129, V'};
const PHYSICAL=[
 {id:'endereco',title:'Estabelecimento localizado no endereço cadastrado?',base:'Art. 124, II, b; art. 120, I'},
 {id:'logradouro',title:'Logradouro, complemento e bairro conferem com o cadastro?',base:'Art. 120, I — identificação do endereço'},
 {id:'numero',title:'Numeração do imóvel identificável e compatível?',base:'Art. 120, I — identificação do endereço'},
 {id:'fachada',title:'Identificação visual da empresa observada na fachada ou entrada?',base:'Elemento probatório; ausência de placa não implica indeferimento por si só'},
 {id:'funciona',title:'Há evidências de funcionamento da empresa no local?',base:'Art. 124, II, b'},
 {id:'atividade',title:'Atividade observada é compatível com o CNAE/objeto declarado?',base:'Arts. 120, IV, e 129, VII'},
 {id:'instalacoes',title:'Instalações, espaço, equipamentos e estrutura são compatíveis com a atividade?',base:'Art. 120, IV — considerar exceção para operações sem trânsito físico no local'},
 {id:'residencia',title:'Uso residencial, se existente, é compatível com o regime e suas exceções?',base:'Art. 120, III — preservar prerrogativas legais do MEI'},
 {id:'exclusividade',title:'Não foi identificada ocupação incompatível do endereço por outro contribuinte?',base:'Art. 120, II e §§ 1º-2º — verificar situação cadastral de terceiros'},
 {id:'vinculo',title:'Há elementos que vinculam a empresa à ocupação do local?',base:'Verificação probatória complementar'},
 {id:'estoque',title:'Estoque, serviços ou instalações observadas sustentam a operação declarada?',base:'Verificação probatória, conforme natureza da atividade'},
 {id:'acesso',title:'Foi possível acessar e verificar as dependências necessárias?',base:'Verificação probatória; registrar limitações da visita'}
];
const FISCAL=[
 {id:'causa',title:'Causa da suspensão ou baixa comprovadamente sanada?',base:'Art. 133, caput — requisito central'},
 {id:'gim',title:'Omissões de GIM regularizadas nos períodos exigíveis?',base:'Art. 124, II, d, 1 — quando aplicável'},
 {id:'pgdas',title:'Omissões de PGDAS-D regularizadas nos períodos exigíveis?',base:'Art. 124, II, d, 3 — quando aplicável'},
 {id:'efd',title:'Obrigações EFD-ICMS/IPI verificadas e regularizadas?',base:'Art. 124, II, d, 2 — quando aplicável'},
 {id:'dsot',title:'Obrigações tributárias principais regulares após consulta ao DSOT?',base:'Art. 133, § 3º — registrar eventuais débitos e parcelamentos'},
 {id:'advertencias',title:'Advertências/pendências do DSOT regularizadas?',base:'Art. 124, II, h — advertências não sanadas por mais de 90 dias'},
 {id:'desembaraco',title:'Documentação fiscal pendente de desembaraço regularizada?',base:'Art. 124, II, g — documentos há mais de 120 dias'},
 {id:'cnpj',title:'Situação cadastral no CNPJ está regularizada?',base:'Art. 129, V — quando aplicável'},
 {id:'jucerr',title:'Situação na Junta Comercial está regularizada?',base:'Art. 129, V — quando aplicável'},
 {id:'fac',title:'FAC e documentação exigível constam do processo SEI?',base:'Art. 133, § 1º; documentos ARBV — quando exigíveis'},
 {id:'socios',title:'Foram avaliados impedimentos de titular/sócios?',base:'Art. 120, V — não presumir restrição sem consulta pertinente'},
 {id:'coexistencia',title:'Foi avaliada eventual sobreposição cadastral no endereço?',base:'Art. 120, II e §§ 1º-2º'},
 {id:'icms',title:'Atividade é compatível com a condição de contribuinte do ICMS?',base:'Art. 129, VII'},
 {id:'outras',title:'Outras obrigações principais e acessórias exigíveis estão regulares?',base:'Art. 133, § 3º — análise individualizada'},
 {id:'taxa',title:'Documentos/taxa de expediente do requerimento foram conferidos?',base:'Orientações cadastrais da ARBV — conforme exigibilidade'}
];
const STATUS_PHYS=[['sim','Constatado','yes'],['nao','Não constatado','no'],['na','N/A','na'],['pendente','Pendente','unknown']];
const STATUS_FISC=[['sim','Regular','yes'],['nao','Irregular','no'],['na','N/A','na'],['pendente','Não verificado','unknown']];
const STATUS_TEXT={sim:'Sim / regular',nao:'Não / irregular',na:'Não se aplica',pendente:'Não verificado'};
const EMPTY_STATE=()=>({version:1,profile:{auditor:''},companies:[]});
let db=null,envelope=null,state=null,aesKey=null,screen='home',activeId=null,activeTab='cadastro',activeVisitId=null;
let timerSave=null,writing=Promise.resolve(),saveRevision=0,lastSavedRevision=0,idleTimer=null,hiddenAt=0,searchText='';
const getCompany=()=>state?.companies.find(x=>x.id===activeId);
const getVisit=(c=getCompany())=>c?.visits.find(x=>x.id===activeVisitId)||c?.visits[0]||null;
function toast(msg){const n=$('#toast');n.textContent=msg;n.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>n.classList.remove('show'),3000)}
function fail(msg){toast(msg);console.warn('[Diligências]',msg)}
function openDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open(LS_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(DB_STORE))req.result.createObjectStore(DB_STORE)};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function dbGet(k){return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readonly'),r=tx.objectStore(DB_STORE).get(k);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}
function dbPut(k,v){return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).put(v,k);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
function dbDel(k){return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).delete(k);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
const toB64=b=>{const bytes=new Uint8Array(b);let result='';for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(result)};
const fromB64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function deriveKey(pw,salt,iterations=KDF_ITERATIONS){const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encrypt(obj,key,salt,iter=KDF_ITERATIONS){const iv=crypto.getRandomValues(new Uint8Array(12));const plaintext=new TextEncoder().encode(JSON.stringify(obj));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plaintext);return {version:1,kdf:'PBKDF2-SHA256',iterations:iter,salt:toB64(salt),iv:toB64(iv),ciphertext:toB64(ciphertext),savedAt:new Date().toISOString()}}
async function decrypt(e,key){const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(e.iv)},key,fromB64(e.ciphertext));return JSON.parse(new TextDecoder().decode(plaintext))}
function validEnvelope(e){return !!e&&e.version===1&&e.kdf==='PBKDF2-SHA256'&&Number.isInteger(e.iterations)&&e.iterations>=200000&&e.iterations<=1500000&&typeof e.salt==='string'&&typeof e.iv==='string'&&typeof e.ciphertext==='string'}
async function createVault(pw){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await deriveKey(pw,salt);const val=EMPTY_STATE(),env=await encrypt(val,key,salt);await dbPut(VAULT_KEY,env);envelope=env;aesKey=key;state=val;screen='home';refreshShell();render()}
async function unlock(pw){try{const key=await deriveKey(pw,fromB64(envelope.salt),envelope.iterations);const x=await decrypt(envelope,key);if(!x||!Array.isArray(x.companies))throw Error('formato inválido');aesKey=key;state=x;screen='home';refreshShell();render();return true}catch(e){fail('Senha incorreta ou arquivo de dados inválido.');return false}}
function scheduleSave(){if(!state||!aesKey)return;saveRevision++;const n=$('#saveStatus');if(n)n.textContent='Alterações pendentes';clearTimeout(timerSave);timerSave=setTimeout(()=>persist(),450)}
function persist(){if(!state||!aesKey)return writing;const revision=saveRevision;const snapshot=structuredClone(state),key=aesKey,salt=fromB64(envelope.salt),iter=envelope.iterations;
 writing=writing.catch(()=>{}).then(async()=>{const sealed=await encrypt(snapshot,key,salt,iter);await dbPut(VAULT_KEY,sealed);envelope=sealed;lastSavedRevision=revision;const n=$('#saveStatus');if(n)n.textContent=saveRevision===revision?'Salvo e cifrado neste aparelho':'Salvando…'}).catch(e=>fail('Falha ao gravar neste aparelho. Verifique espaço livre e faça backup.'));
 return writing}
async function flush(){if(timerSave){clearTimeout(timerSave);timerSave=null}if(saveRevision>lastSavedRevision)await persist();else await writing}
async function lockVault(){await flush();aesKey=null;state=null;activeId=null;activeVisitId=null;screen='home';refreshShell();render()}
function resetIdle(){clearTimeout(idleTimer);if(state)idleTimer=setTimeout(()=>lockVault(),20*60*1000)}
function refreshShell(){$('#bottomNav').hidden=!state;$('#lockBtn').hidden=!state;document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',screen===b.dataset.route||(screen==='detail'&&b.dataset.route==='home')));resetIdle()}
function wrap(content){return `<div class="container">${content}</div>`}
function render(){refreshShell();if(!state)return renderLocked();if(screen==='new')return renderNew();if(screen==='settings')return renderSettings();if(screen==='detail')return renderDetail();return renderHome()}
function renderLocked(){const newVault=!envelope;$('#main').innerHTML=wrap(`<div class="intro">
 <div class="eyebrow">Protótipo independente · uso individual</div>
 <h1>Organize diligências com evidências e checklist completo.</h1>
 <p class="subtitle">Reativação cadastral • Visitas físicas • Obrigações fiscais • Minutas para o SEI</p>
 <section class="panel stack"><h2>${newVault?'Criar cofre local':'Desbloquear cofre local'}</h2>
 <p class="small muted">${newVault?'Defina uma senha forte. Os registros e fotografias serão cifrados no armazenamento deste navegador.':'Digite sua senha para abrir as fichas guardadas neste navegador.'}</p>
 <div class="field"><label for="vaultPw">Senha do cofre</label><input id="vaultPw" type="password" autocomplete="off" minlength="12" placeholder="${newVault?'Pelo menos 12 caracteres':'Sua senha'}"></div>
 ${newVault?'<div class="field"><label for="vaultPw2">Confirmar senha</label><input id="vaultPw2" type="password" autocomplete="off" minlength="12" placeholder="Repita a senha"></div>':''}
 <button class="btn primary full" data-action="${newVault?'createVault':'unlock'}">${newVault?'Criar cofre e começar':'Desbloquear fichas'}</button>
 <div class="warn-box"><strong>Atenção ao sigilo fiscal.</strong> O aplicativo é um protótipo particular, não um sistema oficial da SEFAZ-RR. Os dados ficam apenas neste aparelho, mesmo estando o código hospedado na Vercel. Não insira informações sigilosas reais nem fotografias fiscais sem autorização para essa forma de custódia. Apagar dados do navegador pode apagar suas fichas.</div>
 </section></div>`)}
function counts(){const companies=state.companies,visits=companies.flatMap(x=>x.visits.map(v=>({c:x,v}))),today=localDate();return {companies:companies.length,today:visits.filter(x=>x.v.date===today).length,visits:visits.length}}
function renderHome(){const n=counts(),all=state.companies.slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));const filtered=all.filter(x=>[x.razao,x.fantasia,x.cnpj,x.ie,x.sei].some(v=>String(v||'').toLowerCase().includes(searchText.toLowerCase())));
 $('#main').innerHTML=wrap(`<div class="hero"><div><div class="eyebrow">Painel de trabalho</div><h1>Reativação cadastral</h1><p class="subtitle">Uma ficha por empresa, com quantas diligências forem necessárias.</p></div><button class="btn primary" data-route="new">＋ Nova ficha</button></div>
 <div class="stats"><div class="stat"><strong>${n.companies}</strong><span>Empresas</span></div><div class="stat"><strong>${n.today}</strong><span>Visitas hoje</span></div><div class="stat"><strong>${n.visits}</strong><span>Diligências</span></div></div>
 <div class="info-box notice"><strong>Privacidade:</strong> fichas e fotos cifradas neste aparelho. Sem conta compartilhada, nuvem de dados ou sincronização entre celulares. Gere o PDF para juntar ao processo por meio autorizado.</div>
 <section class="panel"><div class="panel-header"><h2>Processos cadastrados</h2><span class="count">${filtered.length} ficha(s)</span></div>
 <input class="search" id="searchCases" aria-label="Buscar empresas" placeholder="Buscar razão social, CNPJ, IE ou SEI" value="${attr(searchText)}">
 <div class="company-list" id="companyList">${companiesHTML(filtered)}</div></section>`)}
function companiesHTML(arr){return arr.length?arr.map(c=>{const visit=c.visits?.[0],proposal=c.parecer?.resultado||'pendente';return `<button type="button" class="company-card" data-open="${attr(c.id)}"><div class="logo">${esc((c.razao||'E').trim().slice(0,1).toUpperCase())}</div><div class="company-details"><strong>${esc(c.razao||'Empresa sem nome')}</strong><small>${esc(fmtCNPJ(c.cnpj))} · IE ${esc(c.ie||'—')} · ${c.visits.length} visita(s)</small><small>${esc(MOTIVOS[c.motivo]?.split(' — ')[0]||'Motivo não definido')} · atualização ${esc(brDate(c.updatedAt.slice(0,10)))}</small></div><span class="pill ${proposal==='favoravel'?'good':proposal==='desfavoravel'?'bad':'pending'}">${proposal==='favoravel'?'Favorável':proposal==='desfavoravel'?'Desfavorável':'Em análise'}</span><span class="arrow">›</span></button>`}).join(''):'<div class="empty"><div class="emoji">▤</div><h3>Nenhuma ficha encontrada</h3><p class="hint">Cadastre uma empresa para iniciar a diligência.</p></div>'}
function renderNew(){$('#main').innerHTML=wrap(`<button class="back" data-route="home">← Voltar aos processos</button><div class="hero"><div><div class="eyebrow">Cadastro</div><h1>Nova empresa</h1><p class="subtitle">Identifique a empresa e o processo SEI antes da visita.</p></div></div>
 <form id="newForm" class="panel stack">
 <div class="grid2"><div class="field"><label>Razão social *</label><input name="razao" maxlength="180" required placeholder="Nome empresarial"></div><div class="field"><label>Nome fantasia</label><input name="fantasia" maxlength="130"></div></div>
 <div class="grid2"><div class="field"><label>CNPJ *</label><input name="cnpj" inputmode="numeric" maxlength="18" required placeholder="00.000.000/0000-00"></div><div class="field"><label>Inscrição estadual</label><input name="ie" maxlength="30" placeholder="24.000000-0"></div></div>
 <div class="grid2"><div class="field"><label>Processo SEI</label><input name="sei" maxlength="60" placeholder="Número do processo"></div><div class="field"><label>CNAE principal</label><input name="cnae" maxlength="120" placeholder="Código e atividade"></div></div>
 <div class="field"><label>Hipótese de origem *</label><select name="motivo" required><option value="">Selecione o motivo</option>${Object.entries(MOTIVOS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
 <div class="grid2"><div class="field"><label>Município</label><input name="municipio" value="Boa Vista" maxlength="80"></div><div class="field"><label>CEP</label><input name="cep" inputmode="numeric" maxlength="10"></div></div>
 <div class="grid2"><div class="field"><label>Logradouro</label><input name="logradouro" maxlength="150"></div><div class="field"><label>Número</label><input name="numero" maxlength="35"></div></div>
 <div class="grid2"><div class="field"><label>Bairro</label><input name="bairro" maxlength="80"></div><div class="field"><label>Complemento</label><input name="complemento" maxlength="90"></div></div>
 <button class="btn primary full" type="submit">Criar ficha e primeira diligência</button></form>`)}
function freshVisit(){return {id:id(),date:localDate(),hour:localHour(),auditor:state?.profile.auditor||'',tipo:'Primeira visita',responsavel:'',situacao:'realizada',check:{},notes:{},observacoes:'',photos:[],createdAt:new Date().toISOString()}}
function newCompany(data){return {id:id(),razao:data.razao||'',fantasia:data.fantasia||'',cnpj:onlyDigits(data.cnpj)||'',ie:data.ie||'',sei:data.sei||'',cnae:data.cnae||'',motivo:data.motivo||'gim',municipio:data.municipio||'',cep:data.cep||'',logradouro:data.logradouro||'',numero:data.numero||'',bairro:data.bairro||'',complemento:data.complemento||'',situacaoCnpj:'',regime:'',ato:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),visits:[freshVisit()],fiscal:{dataConsulta:'',check:{},notes:{},periodosGim:'',periodosPgdas:'',dsotDetalhe:'',desembaracoDetalhe:'',outrasPendencias:''},parecer:{resultado:'pendente',fundamentacao:'',encaminhamento:'Encaminhar à ARBV para providências administrativas cabíveis.',responsavel:''}}}
function tabButton(x,label){return `<button class="tab ${activeTab===x?'active':''}" data-tab="${x}">${label}</button>`}
function renderDetail(){const c=getCompany();if(!c){screen='home';return renderHome()}const v=getVisit(c);activeVisitId=v?.id||null;const counts=countChecks(c);
 $('#main').innerHTML=wrap(`<div class="page-actions"><button class="back" data-route="home">← Todos os processos</button><span class="pill pending">Ficha local cifrada</span></div>
 <div class="hero"><div><div class="eyebrow">Processo de reativação · ${esc(c.sei||'SEI não informado')}</div><h1>${esc(c.razao||'Empresa')}</h1><p class="subtitle">${esc(fmtCNPJ(c.cnpj))} · IE ${esc(c.ie||'—')} · ${esc(MOTIVOS[c.motivo])}</p></div></div>
 <div class="stats"><div class="stat"><strong>${c.visits.length}</strong><span>Visita(s)</span></div><div class="stat"><strong>${counts.done}</strong><span>Itens verificados</span></div><div class="stat"><strong>${counts.problems}</strong><span>Pontos divergentes</span></div></div>
 <div class="tabs" role="tablist" aria-label="Etapas da ficha">
 ${tabButton('cadastro','01 · Cadastro')}${tabButton('diligencia','02 · Visita física')}${tabButton('fiscal','03 · Fiscal / DSOT')}${tabButton('parecer','04 · Parecer')}${tabButton('relatorio','05 · Relatório')}</div>
 <div id="tabContent">${renderTab(c,v)}</div><div class="sticky-save"><span id="saveStatus" class="small muted">Salvo e cifrado neste aparelho</span><button type="button" class="btn small" data-action="save">Salvar agora</button></div>`)}
function countChecks(c){const v=getVisit(c),arr=[...Object.values(v?.check||{}),...Object.values(c.fiscal?.check||{})];return {done:arr.filter(x=>x&&x!=='pendente').length,problems:arr.filter(x=>x==='nao').length,total:PHYSICAL.length+FISCAL.length}}
function input(label,key,value,extra=''){return `<div class="field"><label>${esc(label)}</label><input ${extra} data-field="${attr(key)}" value="${attr(value||'')}"></div>`}
function textarea(label,key,value,rows=3){return `<div class="field"><label>${esc(label)}</label><textarea data-field="${attr(key)}" rows="${rows}">${esc(value||'')}</textarea></div>`}
function select(label,key,value,choices){return `<div class="field"><label>${esc(label)}</label><select data-field="${attr(key)}">${choices.map(([v,t])=>`<option value="${attr(v)}" ${String(value)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select></div>`}
function renderTab(c,v){switch(activeTab){case 'cadastro':return cadastroTab(c);case 'diligencia':return visitaTab(c,v);case 'fiscal':return fiscalTab(c);case 'parecer':return parecerTab(c);case 'relatorio':return relatorioTab(c,v);default:return cadastroTab(c)}}
function cadastroTab(c){return `<section class="panel stack"><div class="section-top"><h2>Identificação e enquadramento</h2><span class="pill">SEI → DIEF → ARBV</span></div>
 <div class="grid2">${input('Razão social','razao',c.razao)}${input('Nome fantasia','fantasia',c.fantasia)}${input('CNPJ','cnpj',fmtCNPJ(c.cnpj),'inputmode="numeric"')}${input('Inscrição estadual','ie',c.ie)}</div>
 <div class="grid2">${input('Processo SEI','sei',c.sei)}${input('CNAE principal','cnae',c.cnae)}</div>
 ${select('Motivo que originou a suspensão/baixa','motivo',c.motivo,Object.entries(MOTIVOS))}
 <div class="grid2">${input('Município','municipio',c.municipio)}${input('CEP','cep',c.cep)}${input('Logradouro','logradouro',c.logradouro)}${input('Número','numero',c.numero)}${input('Bairro','bairro',c.bairro)}${input('Complemento','complemento',c.complemento)}</div>
 <div class="grid2">${input('Situação cadastral no CNPJ (verificada)','situacaoCnpj',c.situacaoCnpj)}${input('Regime tributário','regime',c.regime)}</div>
 ${input('Ato de suspensão / baixa (nº e data)','ato',c.ato)}
 <div class="info-box"><strong>Art. 133 do RICMS-RR:</strong> verificar cessação da causa, obrigações principais e acessórias e impedimentos do art. 120. A decisão final cabe à autoridade competente, com tramitação via ARBV.</div></section>`}
function visitsSelector(c,v){return `<div class="panel"><div class="panel-header"><h2>Visitas da empresa</h2><button class="btn small primary" data-action="newVisit">＋ Nova visita</button></div><div class="visit-list">${c.visits.slice().sort((x,y)=>(y.date+' '+y.hour).localeCompare(x.date+' '+x.hour)).map(x=>`<button class="visit-card ${v?.id===x.id?'current':''}" data-visit="${attr(x.id)}"><div><strong>${esc(brDate(x.date))} às ${esc(x.hour||'—')}</strong><p>${esc(x.tipo)} · ${esc(x.auditor||'Auditor não informado')} · ${x.photos.length} foto(s)</p></div><span class="arrow">›</span></button>`).join('')}</div></div>`}
function checkList(items,record,kind){const statuses=kind==='fis'?STATUS_FISC:STATUS_PHYS;return `<div class="check-block">${items.map((q,index)=>{const v=record.check?.[q.id]||'pendente',n=record.notes?.[q.id]||'';return `<div class="check-item"><div class="question">${index+1}. ${esc(q.title)}</div><div class="legal">${esc(q.base)}</div><div class="choice-grid">${statuses.map(([k,label,cl])=>`<button type="button" class="choice ${v===k?'selected '+cl:''}" data-check="${kind}:${attr(q.id)}" data-status="${k}">${label}</button>`).join('')}</div><input class="note-input" data-note="${kind}:${attr(q.id)}" placeholder="Observação ou evidência relacionada (opcional)" value="${attr(n)}"></div>`}).join('')}</div>`}
function visitaTab(c,v){if(!v)return '<div class="panel">Nenhuma visita registrada.</div>';const filled=PHYSICAL.filter(q=>v.check?.[q.id]&&v.check[q.id]!=='pendente').length;
 return `${visitsSelector(c,v)}<div class="space"></div><section class="panel stack"><div class="section-top"><h2>Registro da diligência física</h2><span class="pill">${filled}/${PHYSICAL.length} verificados</span></div>
 <div class="grid2">${input('Data da diligência','visit.date',v.date,'type="date"')}${input('Hora de início','visit.hour',v.hour,'type="time"')}${input('Auditor responsável','visit.auditor',v.auditor)}${select('Tipo de visita','visit.tipo',v.tipo,[['Primeira visita','Primeira visita'],['Retorno','Retorno / complementação'],['Verificação externa','Verificação externa']])}</div>
 <div class="grid2">${input('Pessoa encontrada / identificação funcional','visit.responsavel',v.responsavel)}${select('Condição da visita','visit.situacao',v.situacao,[['realizada','Realizada'],['parcial','Parcial'],['sem_acesso','Sem acesso ao imóvel'],['nao_localizado','Endereço não localizado']])}</div>
 <div class="warn-box">Os itens físicos são constatações para instruir o parecer, não uma decisão automática de deferimento. A ausência de placa e a inexistência de estoque podem ter explicações legítimas conforme a atividade.</div>
 <div><h3>Checklist físico</h3><p class="section-note">Marque o resultado observado e documente as divergências.</p>${checkList(PHYSICAL,v,'fisica')}</div>
 ${textarea('Relato circunstanciado da visita','visit.observacoes',v.observacoes,5)}</section>
 <div class="space"></div><section class="panel"><div class="panel-header"><div><h2>Registro fotográfico</h2><p class="hint">Fachada, número, ambiente, equipamentos e evidências pertinentes.</p></div><span class="pill">${v.photos.length}/${MAX_PHOTOS_PER_VISIT}</span></div>
 <div class="camera-box"><div class="field" style="margin-bottom:12px"><label>Categoria das próximas fotos</label><select id="photoTag"><option value="Fachada">Fachada</option><option value="Numeração">Numeração / endereço</option><option value="Interior">Interior</option><option value="Instalações">Instalações / equipamentos</option><option value="Outras">Outras evidências</option></select></div>
 <label for="photoInput">▣ Tirar ou adicionar fotos</label><input id="photoInput" type="file" accept="image/*" capture="environment" multiple><p class="hint">Fotos são reduzidas e cifradas no próprio navegador; não são enviadas a servidor.</p></div>
 <div class="photo-grid">${v.photos.map(p=>`<div class="photo-card"><img src="${attr(p.data)}" alt="Fotografia de ${attr(p.tag)}"><div class="photo-details"><strong class="small">${esc(p.tag)}</strong><small>${esc(fmtStamp(p.date))}</small><input data-photo-note="${attr(p.id)}" placeholder="Descrição da evidência" value="${attr(p.note||'')}"><button class="btn danger small" style="margin-top:8px" type="button" data-remove-photo="${attr(p.id)}">Excluir foto</button></div></div>`).join('')}</div></section>`}
function fiscalTab(c){const f=c.fiscal,done=FISCAL.filter(q=>f.check[q.id]&&f.check[q.id]!=='pendente').length;return `<section class="panel stack"><div class="section-top"><h2>Conferência fiscal e cadastral</h2><span class="pill">${done}/${FISCAL.length} verificados</span></div>
 <div class="warn-box"><strong>Conferência manual:</strong> este aplicativo não consulta DSOT, SIAT, EFD, PGDAS-D ou dados da RFB. O auditor registra apenas o resultado confirmado em fonte autorizada.</div>
 ${input('Data da consulta fiscal','fiscal.dataConsulta',f.dataConsulta,'type="date"')}
 <div class="check-note">Omissões: art. 124, II, “d” • DSOT: arts. 124, II, “h”, e 133, § 3º • Desembaraço: art. 124, II, “g” • Regularização CNPJ/JUCERR: art. 129, V.</div>
 ${checkList(FISCAL,f,'fiscal')}
 <div class="grid2">${textarea('Competências de GIM conferidas','fiscal.periodosGim',f.periodosGim)}${textarea('Competências do PGDAS-D conferidas','fiscal.periodosPgdas',f.periodosPgdas)}</div>
 ${textarea('DSOT — situação, débitos, exigibilidade, parcelamentos e observações','fiscal.dsotDetalhe',f.dsotDetalhe)}
 ${textarea('Documentos fiscais não desembaraçados — quantidade, períodos e regularização','fiscal.desembaracoDetalhe',f.desembaracoDetalhe)}
 ${textarea('Outras pendências e consultas efetuadas','fiscal.outrasPendencias',f.outrasPendencias)}
 <div class="info-box">Fundamento central: art. 133, § 3º, RICMS-RR. A baixa anterior não extingue débitos (art. 132). Considerar a situação jurídica de cada exigência, sem presumir que toda indicação do DSOT impede reativação.</div></section>`}
function parecerTab(c){const checks=countChecks(c);const missing=checks.total-checks.done;const flags=[...PHYSICAL.filter(x=>getVisit(c)?.check[x.id]==='nao').map(x=>'Física: '+x.title),...FISCAL.filter(x=>c.fiscal.check[x.id]==='nao').map(x=>'Fiscal: '+x.title)];return `<section class="panel stack">
 <div class="section-top"><h2>Elementos para o parecer</h2><span class="pill pending">Minuta — não é decisão oficial</span></div>
 <div class="audit-summary"><div><strong>${checks.done}</strong><small>Verificados</small></div><div><strong>${checks.problems}</strong><small>Divergentes</small></div><div><strong>${missing}</strong><small>Não verificados</small></div></div>
 <div class="progress-outer"><div class="progress-inner" style="width:${Math.round(checks.done/checks.total*100)}%"></div></div>
 ${flags.length?`<div class="danger-box"><strong>Divergências registradas</strong><ul>${flags.map(f=>`<li>${esc(f)}</li>`).join('')}</ul></div>`:'<div class="info-box">Nenhuma divergência marcada como irregular até o momento. Isso não substitui a avaliação dos itens pendentes.</div>'}
 ${select('Proposta de encaminhamento','parecer.resultado',c.parecer.resultado,[['pendente','Sem conclusão / em análise'],['favoravel','Favorável à reativação'],['desfavoravel','Desfavorável à reativação'],['exigencia','Diligência / exigência complementar']])}
 ${textarea('Fundamentação técnica individualizada','parecer.fundamentacao',c.parecer.fundamentacao,7)}
 ${textarea('Encaminhamento à ARBV','parecer.encaminhamento',c.parecer.encaminhamento,3)}
 ${input('Auditor responsável pela minuta','parecer.responsavel',c.parecer.responsavel)}
 <div class="warn-box">O parecer deve identificar as provas utilizadas e as pendências. O aplicativo não decide a reativação; a proposta selecionada é manifestação preliminar a ser revista e assinada no SEI.</div>
 <button class="btn dark full" data-action="print">▤ Gerar relatório / Salvar em PDF</button></section>`}
function relatorioTab(c,v){const checks=countChecks(c);return `<section class="panel stack"><h2>Relatório da diligência</h2>
 <p class="subtitle">Gere um relatório com identificação da empresa, histórico de visitas, checklist físico, situação fiscal, fotografias e proposta fundamentada. O documento sai como <strong>minuta</strong>, sem assinatura digital.</p>
 <div class="grid2"><div class="stat"><strong>${c.visits.length}</strong><span>Visitas registradas</span></div><div class="stat"><strong>${c.visits.reduce((n,v)=>n+v.photos.length,0)}</strong><span>Fotos documentadas</span></div></div>
 <div class="info-box"><strong>Como salvar em PDF:</strong> toque em “Gerar relatório” e escolha “Salvar como PDF” no menu de impressão do celular ou computador.</div>
 <button class="btn primary full" data-action="print">▤ Gerar relatório PDF</button>
 <button class="btn full" data-action="copySummary">Copiar resumo para o parecer SEI</button>
 <p class="hint">O relatório inclui as fotografias no próprio PDF por meio da impressão do navegador. Não há envio das imagens à Vercel.</p>
 <div class="divider"></div><h3>Manutenção</h3><button class="btn danger small" data-action="deleteCompany">Excluir esta ficha localmente</button></section>`}
function renderSettings(){$('#main').innerHTML=wrap(`<div class="hero"><div><div class="eyebrow">Privacidade e armazenamento</div><h1>Segurança local</h1><p class="subtitle">Cofre criptografado neste navegador, sem transmissão de fichas ao servidor.</p></div></div>
 <section class="panel stack"><h2>Seu perfil neste aparelho</h2>${input('Nome do auditor (preenchimento automático)','profile.auditor',state.profile.auditor)}
 <div class="info-box"><strong>Proteção:</strong> AES-256-GCM com chave derivada da sua senha por PBKDF2-SHA256 (${KDF_ITERATIONS.toLocaleString('pt-BR')} iterações). Nenhum CPF, senha ou imagem é enviado ao serviço de hospedagem. O cofre é bloqueado automaticamente após 20 minutos sem interação.</div>
 <div class="warn-box"><strong>Limitação importante:</strong> esta senha protege os dados guardados neste dispositivo. Ela não é login multiusuário institucional, não oferece recuperação de senha e não autoriza, por si só, a custódia de informações fiscais sigilosas em dispositivos particulares.</div></section>
 <section class="panel stack"><h2>Backup cifrado</h2><p class="small muted">Baixe um arquivo cifrado com todas as fichas e fotos. Guarde-o apenas em local autorizado. Para recuperar, será necessária a senha original.</p>
 <button class="btn dark" data-action="backup">⬇ Baixar backup cifrado (.json)</button>
 <div class="field"><label>Restaurar backup cifrado</label><input type="file" accept="application/json,.json" id="restoreFile"><span class="hint">A restauração substitui as fichas deste dispositivo após confirmação.</span></div>
 <div class="divider"></div><button class="btn" data-action="lock">Bloquear cofre agora</button><button class="btn danger" data-action="clear">Apagar todas as fichas deste navegador</button></section>
 <section class="panel stack"><h2>Sobre a ferramenta</h2><p class="small">Versão ${VERSION} · aplicativo experimental independente, inspirado no fluxo ARBV → DIEF → ARBV. Não é um sistema oficial de expediente ou de decisão fiscal.</p><p class="small">Fontes consultadas: RICMS-RR, arts. 120, 124, 129, 132 e 133; documentos de reativação na página pública da SEFAZ-RR.</p><a href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer">Consultar RICMS-RR ↗</a></section>`)}
function updateModel(field,val){const c=getCompany();if(!c&&!field.startsWith('profile.'))return;let target=c,key=field;
 if(field.startsWith('visit.')){target=getVisit(c);key=field.slice(6)}
 else if(field.startsWith('fiscal.')){target=c.fiscal;key=field.slice(7)}
 else if(field.startsWith('parecer.')){target=c.parecer;key=field.slice(8)}
 else if(field.startsWith('profile.')){target=state.profile;key=field.slice(8)}
 if(!target)return;target[key]=field==='cnpj'?onlyDigits(val):val;if(target!==state.profile)c.updatedAt=new Date().toISOString();scheduleSave()}
function chooseCheck(which,key,val){const c=getCompany(),obj=which==='fiscal'?c?.fiscal:getVisit(c);if(!obj)return;obj.check[key]=val;c.updatedAt=new Date().toISOString();scheduleSave();renderDetail();}
function newVisit(){const c=getCompany();if(!c)return;const v=freshVisit();v.tipo=c.visits.length?'Retorno':'Primeira visita';c.visits.unshift(v);activeVisitId=v.id;activeTab='diligencia';c.updatedAt=new Date().toISOString();scheduleSave();renderDetail();toast('Nova visita criada')}
function compressFile(file){return new Promise((resolve,reject)=>{if(!file.type.startsWith('image/'))return reject(Error('arquivo não é imagem'));const img=new Image(),src=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(src);const max=1400,ratio=Math.min(1,max/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.round(img.width*ratio);canvas.height=Math.round(img.height*ratio);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);try{resolve(canvas.toDataURL('image/jpeg',.76))}catch(e){reject(e)}};img.onerror=()=>{URL.revokeObjectURL(src);reject(Error('não foi possível abrir a imagem'))};img.src=src})}
async function addPhotos(files){const c=getCompany(),v=getVisit(c);if(!c||!v)return;const tag=$('#photoTag')?.value||'Outras';let count=0;for(const file of Array.from(files)){if(v.photos.length>=MAX_PHOTOS_PER_VISIT){toast('Limite de 15 fotos por diligência');break}try{const data=await compressFile(file);v.photos.push({id:id(),tag,data,note:'',date:new Date().toISOString()});count++}catch(e){fail(e.message)}}if(count){c.updatedAt=new Date().toISOString();scheduleSave();renderDetail();toast(`${count} foto(s) salva(s) no cofre local`)}}
function dataCheckRows(items,record){return items.map(x=>({title:x.title,value:record?.check?.[x.id]||'pendente',note:record?.notes?.[x.id]||'',base:x.base}))}
function renderCheckTable(items,record){return `<table><thead><tr><th style="width:52%">Verificação / fundamento</th><th>Resultado</th><th>Observação</th></tr></thead><tbody>${dataCheckRows(items,record).map(x=>`<tr><td>${esc(x.title)}<div class="muted-print">${esc(x.base)}</div></td><td>${esc(STATUS_TEXT[x.value])}</td><td>${esc(x.note||'—')}</td></tr>`).join('')}</tbody></table>`}
function photoSection(v){return v.photos.length?`<div class="photos">${v.photos.map(p=>`<figure><img src="${attr(p.data)}" alt="${attr(p.tag)}"><figcaption>${esc(p.tag)} — ${esc(p.note||'Sem descrição')} · ${esc(fmtStamp(p.date))}</figcaption></figure>`).join('')}</div>`:'<p>Nenhuma fotografia anexada a esta diligência.</p>'}
function printReport(){const c=getCompany();if(!c)return;const company=c,visits=c.visits.slice().sort((a,b)=>(a.date+' '+a.hour).localeCompare(b.date+' '+b.hour));const last=visits.at(-1);
 const out=$('#printArea');out.innerHTML=`<h1 class="report-title">RELATÓRIO DE DILIGÊNCIA — REATIVAÇÃO CADASTRAL</h1><p class="report-sub">Documento de apoio à instrução processual. Minuta independente, não assinada, a conferir pelo auditor responsável.</p>
 <h2>1. Identificação do processo e do contribuinte</h2><table><tbody>
 <tr><th>Razão social</th><td>${esc(c.razao)}</td></tr><tr><th>Nome fantasia</th><td>${esc(c.fantasia||'—')}</td></tr><tr><th>CNPJ / IE</th><td>${esc(fmtCNPJ(c.cnpj))} / ${esc(c.ie||'—')}</td></tr><tr><th>Processo SEI</th><td>${esc(c.sei||'—')}</td></tr><tr><th>Causa da suspensão / baixa</th><td>${esc(MOTIVOS[c.motivo]||'—')}</td></tr><tr><th>Ato de suspensão / baixa</th><td>${esc(c.ato||'—')}</td></tr><tr><th>CNAE</th><td>${esc(c.cnae||'—')}</td></tr><tr><th>Endereço cadastrado</th><td>${esc([c.logradouro,c.numero,c.complemento,c.bairro,c.municipio,'RR',c.cep].filter(Boolean).join(', '))}</td></tr><tr><th>Regime tributário / CNPJ</th><td>${esc((c.regime||'—')+' / '+(c.situacaoCnpj||'—'))}</td></tr></tbody></table>
 <h2>2. Histórico das diligências físicas (${visits.length})</h2>
 ${visits.map((v,index)=>`<h3>Visita ${index+1} — ${esc(brDate(v.date))}, ${esc(v.hour)} | ${esc(v.auditor||'Auditor não indicado')}</h3><p><strong>Tipo:</strong> ${esc(v.tipo)}. <strong>Situação:</strong> ${esc(v.situacao)}. <strong>Pessoa encontrada:</strong> ${esc(v.responsavel||'Não informada')}.</p>${renderCheckTable(PHYSICAL,v)}<p><strong>Relato circunstanciado:</strong> ${esc(v.observacoes||'Não informado.')}</p>${v.photos.length?`<h3>Fotografias da visita ${index+1}</h3>${photoSection(v)}`:''}`).join('')}
 <h2>3. Verificações fiscais e cadastrais</h2><p>Consulta informada em: ${esc(brDate(c.fiscal.dataConsulta))}</p>${renderCheckTable(FISCAL,c.fiscal)}
 <table><tbody><tr><th>GIM — competências</th><td>${esc(c.fiscal.periodosGim||'—')}</td></tr><tr><th>PGDAS-D — competências</th><td>${esc(c.fiscal.periodosPgdas||'—')}</td></tr><tr><th>DSOT — registros</th><td>${esc(c.fiscal.dsotDetalhe||'—')}</td></tr><tr><th>Desembaraço — registros</th><td>${esc(c.fiscal.desembaracoDetalhe||'—')}</td></tr><tr><th>Outras observações</th><td>${esc(c.fiscal.outrasPendencias||'—')}</td></tr></tbody></table>
 <h2>4. Proposta de manifestação técnica</h2><p><strong>Conclusão proposta:</strong> ${esc({pendente:'Sem conclusão',favoravel:'Favorável à reativação',desfavoravel:'Desfavorável à reativação',exigencia:'Diligência ou exigência complementar'}[c.parecer.resultado]||'Sem conclusão')}</p>
 <p><strong>Fundamentação:</strong> ${esc(c.parecer.fundamentacao||'A ser complementada pelo auditor responsável.')}</p><p><strong>Encaminhamento:</strong> ${esc(c.parecer.encaminhamento||'À ARBV para as providências cabíveis.')}</p>
 <h2>5. Referências normativas</h2><p>RICMS-RR (Decreto nº 4.335-E/2001), arts. 120, 124, 129, 132 e 133, conforme aplicáveis à situação; documentação do processo SEI e consultas autorizadas aos sistemas fazendários.</p>
 <p class="print-footer">Gerado em ${esc(fmtStamp(new Date().toISOString()))}, a partir de dados locais do protótipo. Não constitui ato oficial, certificação do DSOT, reativação cadastral nem substitui assinatura eletrônica no SEI.</p>
 <div class="signature">${esc(c.parecer.responsavel||last?.auditor||'Auditor responsável')}<br>Assinatura a ser aposta no SEI</div>`;
 // Impressão nativa: no Android/Chrome escolher destino “Salvar como PDF”.
 window.print();}
function summaryText(c){const v=getVisit(c),lines=[`RELATÓRIO SUMÁRIO — REATIVAÇÃO DE INSCRIÇÃO ESTADUAL`,`Razão social: ${c.razao}`,`CNPJ: ${fmtCNPJ(c.cnpj)}; IE: ${c.ie||'—'}; SEI: ${c.sei||'—'}`,`Motivo: ${MOTIVOS[c.motivo]||'—'}`,`Diligência mais recente: ${brDate(v?.date)} ${v?.hour||''}; Auditor: ${v?.auditor||'—'}`,`Relato: ${v?.observacoes||'Não informado.'}`,`DSOT: ${c.fiscal.dsotDetalhe||'Não informado'}`,`Desembaraço: ${c.fiscal.desembaracoDetalhe||'Não informado'}`,`Conclusão proposta: ${c.parecer.resultado||'pendente'}`,`Fundamentação: ${c.parecer.fundamentacao||'A complementar.'}`,`Encaminhamento: ${c.parecer.encaminhamento||'À ARBV.'}`,`Documento auxiliar, não substitui o parecer assinado no SEI.`];return lines.join('\n')}
function fileDownload(data,name,mime){const blob=new Blob([data],{type:mime}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),12000)}
async function backup(){await flush();const e=await dbGet(VAULT_KEY);if(!validEnvelope(e))throw Error('Backup inválido');fileDownload(JSON.stringify({app:'diligencias-reativacao',format:1,encryptedVault:e},null,2),`backup-diligencias-${localDate()}.json`,'application/json');toast('Backup cifrado criado. Guarde-o em local autorizado.')}
async function restore(file){if(!file)return;try{const obj=JSON.parse(await file.text()),e=obj?.encryptedVault;if(obj.app!=='diligencias-reativacao'||!validEnvelope(e)||e.ciphertext.length>80000000)throw Error('Backup incompatível ou grande demais');if(!confirm('Substituir TODAS as fichas deste navegador pelo backup selecionado? Esta ação não pode ser desfeita.'))return;clearTimeout(timerSave);await flush();await dbPut(VAULT_KEY,e);envelope=e;state=null;aesKey=null;activeId=null;render();toast('Backup restaurado. Digite a senha original.')}catch(err){fail(err.message||'Falha na restauração')}}
function cnpjValido(x){const a=onlyDigits(x);if(a.length!==14||/^(\d)\1+$/.test(a))return false;for(const len of [12,13]){let sum=0,w=len===12?5:6;for(let i=0;i<len;i++){sum+=Number(a[i])*w;w=w===2?9:w-1;}let d=sum%11;d=d<2?0:11-d;if(Number(a[len])!==d)return false}return true}
async function handleAction(action){try{switch(action){
 case 'createVault':{const p=$('#vaultPw')?.value||'',p2=$('#vaultPw2')?.value||'';if(p.length<12)return fail('Use senha com pelo menos 12 caracteres');if(p!==p2)return fail('As senhas não coincidem');await createVault(p);toast('Cofre criado com segurança');break}
 case 'unlock':await unlock($('#vaultPw')?.value||'');break;
 case 'lock':await lockVault();toast('Cofre bloqueado');break;
 case 'newVisit':newVisit();break;
 case 'save':await flush();toast('Alterações salvas e cifradas');break;
 case 'print':await flush();printReport();break;
 case 'backup':await backup();break;
 case 'copySummary':{const c=getCompany();await navigator.clipboard.writeText(summaryText(c));toast('Resumo copiado. Atenção ao sigilo na transferência.');break}
 case 'deleteCompany':{const c=getCompany();if(c&&confirm(`Excluir a ficha de ${c.razao} e TODAS as fotos e visitas deste aparelho?`)){state.companies=state.companies.filter(x=>x.id!==c.id);activeId=null;screen='home';scheduleSave();render();toast('Ficha excluída')}}break;
 case 'clear':if(confirm('Apagar PERMANENTEMENTE todas as fichas cifradas deste navegador?')&&confirm('Confirme mais uma vez: os dados não poderão ser recuperados sem um backup.')){clearTimeout(timerSave);await flush();await dbDel(VAULT_KEY);envelope=null;aesKey=null;state=null;render();toast('Dados locais apagados')}break;
 }}catch(e){fail(e.message||'Falha na operação')}}
function navigate(route){if(!state)return;screen=route;activeTab='cadastro';render();window.scrollTo(0,0)}
function handleClick(e){resetIdle();const action=e.target.closest('[data-action]');if(action){e.preventDefault();handleAction(action.dataset.action);return}
 const route=e.target.closest('[data-route]');if(route){navigate(route.dataset.route);return}
 const opening=e.target.closest('[data-open]');if(opening){activeId=opening.dataset.open;activeVisitId=null;screen='detail';activeTab='cadastro';render();window.scrollTo(0,0);return}
 const tab=e.target.closest('[data-tab]');if(tab){activeTab=tab.dataset.tab;renderDetail();return}
 const vis=e.target.closest('[data-visit]');if(vis){activeVisitId=vis.dataset.visit;renderDetail();return}
 const check=e.target.closest('[data-check]');if(check){const [where,key]=check.dataset.check.split(':');chooseCheck(where,key,check.dataset.status);return}
 const photo=e.target.closest('[data-remove-photo]');if(photo){const c=getCompany(),v=getVisit(c);if(confirm('Excluir esta fotografia?')){v.photos=v.photos.filter(x=>x.id!==photo.dataset.removePhoto);scheduleSave();renderDetail()}return}}
function handleInput(e){resetIdle();const el=e.target;
 if(el.id==='searchCases'){searchText=el.value;$('#companyList').innerHTML=companiesHTML(state.companies.filter(x=>[x.razao,x.fantasia,x.cnpj,x.ie,x.sei].some(v=>String(v||'').toLowerCase().includes(searchText.toLowerCase()))).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)));return}
 if(el.dataset.field){updateModel(el.dataset.field,el.value);return}
 if(el.dataset.note){const [where,key]=el.dataset.note.split(':'),c=getCompany(),obj=where==='fiscal'?c?.fiscal:getVisit(c);if(obj){obj.notes[key]=el.value;scheduleSave()}return}
 if(el.dataset.photoNote){const v=getVisit();const photo=v?.photos.find(x=>x.id===el.dataset.photoNote);if(photo){photo.note=el.value;scheduleSave()}}}
function handleChange(e){const el=e.target;if(el.id==='photoInput'&&el.files?.length){addPhotos(el.files);el.value='';return}if(el.id==='restoreFile'&&el.files?.length){restore(el.files[0]);el.value='';return}}
async function submitNew(e){if(e.target.id!=='newForm')return;e.preventDefault();const f=new FormData(e.target),a=Object.fromEntries(f.entries());if(!a.razao.trim()||!a.cnpj.trim()||!a.motivo)return fail('Informe razão social, CNPJ e motivo');if(!cnpjValido(a.cnpj)&&!confirm('O CNPJ informado não passou na validação. Criar a ficha mesmo assim para conferência?'))return;
 const c=newCompany(a);state.companies.unshift(c);activeId=c.id;activeVisitId=c.visits[0].id;screen='detail';activeTab='diligencia';scheduleSave();render();window.scrollTo(0,0);toast('Ficha criada. Inicie o checklist da visita.')}
async function init(){const main=$('#main');main.innerHTML=wrap('<div class="panel" style="margin-top:50px">Carregando armazenamento seguro…</div>');if(!window.crypto?.subtle||!window.indexedDB){main.innerHTML=wrap('<div class="panel danger-box">Este navegador não oferece criptografia/armazenamento seguro. Use Chrome ou Safari atualizado em HTTPS.</div>');return}
 try{db=await openDb();envelope=await dbGet(VAULT_KEY);if(envelope&&!validEnvelope(envelope)){main.innerHTML=wrap('<div class="panel danger-box">O cofre local está em formato incompatível. Nenhum dado foi alterado.</div>');return}render()}catch(e){main.innerHTML=wrap('<div class="panel danger-box">Armazenamento não disponível neste navegador. Verifique permissões e modo privado.</div>')}
 document.addEventListener('click',handleClick);document.addEventListener('input',handleInput);document.addEventListener('change',handleChange);document.addEventListener('submit',submitNew);$('#lockBtn').addEventListener('click',()=>handleAction('lock'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();if(state)flush()}else if(state&&hiddenAt&&Date.now()-hiddenAt>10*60*1000)lockVault()});
 window.addEventListener('beforeunload',event=>{if(state&&saveRevision>lastSavedRevision){event.preventDefault();event.returnValue=''}});
 // Service worker somente para tornar a interface disponível quando não houver sinal.
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 }
init();
