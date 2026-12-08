// SnackBox Demo: nur erfundene Daten im Browser, nichts wird gesendet.
// ═══════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════
const ADMIN_KEY = 'snackbox_admin_session';
const USER_KEY = 'snackbox_user_identity';
const DEFAULT_THRESHOLD = 3;
const DEMO_MODE = true;
let state = { consumos:[], products:[], people:[], config:{pin:'1234', stock_threshold:'3'}, pagamentos:[], compras:[], consumosLoaded:null };
let isAdmin=false, selectedName=null, selectedProduct=null,
    editingProductId=null, activeCat='all', pendingAdminView=null, drawerOpen=false, selectedQty=1,
    pendingZahlungPerson=null, pendingZahlungMonth=null;
let einkaufItems=[];

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════
window.onload = function() {
  loadAll();
};

// ═══════════════════════════════════════════════════════
// API
// ═══════════════════════════════════════════════════════
function showLoading(msg) {
  document.getElementById('loading-text').textContent = msg || 'Bitte warten…';
  document.getElementById('loading-overlay').classList.remove('hidden');
}
function hideLoading() {
  document.getElementById('loading-overlay').classList.add('hidden');
}


const DEMO_MONTH = new Date().toISOString().slice(0, 7);
const demoDate = day => `${DEMO_MONTH}-${String(day).padStart(2, '0')}`;
const demoStore = {
  products: [
    {id:'p1', name:'Nussriegel', cat:'snack', price:2.50, cost:1.15, stock:8, status:'ativo'},
    {id:'p2', name:'Schokolade', cat:'snack', price:2.00, cost:0.90, stock:2, status:'ativo'},
    {id:'p3', name:'Mineralwasser', cat:'drink', price:1.50, cost:0.55, stock:12, status:'ativo'},
    {id:'p4', name:'Eistee', cat:'drink', price:2.00, cost:0.80, stock:1, status:'ativo'},
    {id:'p5', name:'Obstbecher', cat:'andere', price:3.00, cost:1.40, stock:5, status:'ativo'}
  ],
  people: ['Lara', 'Marco', 'Sofia', 'Jonas'],
  config: {pin:'1234', stock_threshold:'3'},
  pagamentos: [
    {id:'pay1', pessoa:'Lara', mes:DEMO_MONTH, valor:20, metodo:'twint', data:demoDate(3), nota:'Demo'},
    {id:'pay2', pessoa:'Marco', mes:DEMO_MONTH, valor:15, metodo:'bar', data:demoDate(4), nota:'Demo'}
  ],
  compras: [
    {id:'buy1', descricao:'Snack-Nachschub', valor:18.40, data:demoDate(2), mes:DEMO_MONTH, nota:'Demo'}
  ],
  consumos: [
    {id:'c1', person:'Lara', productId:'p1', productName:'Nussriegel', cat:'snack', price:2.50, unitPrice:2.50, qty:1, timestamp:demoDate(5)+'T09:15:00.000Z', estado:'activo'},
    {id:'c2', person:'Marco', productId:'p3', productName:'Mineralwasser', cat:'drink', price:3.00, unitPrice:1.50, qty:2, timestamp:demoDate(6)+'T12:30:00.000Z', estado:'activo'}
  ],
  einkauf: [
    {productId:'p2', productName:'Schokolade', cat:'snack', stockAtual:2, qtyComprar:8, reservado:false},
    {productId:'p4', productName:'Eistee', cat:'drink', stockAtual:1, qtyComprar:9, reservado:false}
  ],
  fundoAjustes: []
};

const cloneDemo = value => JSON.parse(JSON.stringify(value));

async function demoApi(action, body={}) {
  switch (action) {
    case 'getBasicData':
      return cloneDemo({products:demoStore.products, people:demoStore.people, config:demoStore.config, pagamentos:demoStore.pagamentos, compras:demoStore.compras});
    case 'getEinkauf':
      return cloneDemo({items:demoStore.einkauf});
    case 'getConsumos':
      return cloneDemo({consumos:demoStore.consumos.filter(r => !body.month || String(r.timestamp).slice(0,7) === body.month)});
    case 'addConsumo':
      demoStore.consumos.push({...body, id:'demo-'+Date.now(), estado:'activo'});
      return {ok:true};
    case 'cancelConsumo': {
      const row=demoStore.consumos.find(r=>String(r.id)===String(body.id));
      if(row){row.estado='cancelado';row.canceladoPor=body.canceladoPor;row.canceladoEm=new Date().toISOString();}
      return {ok:true,canceladoEm:row?.canceladoEm};
    }
    case 'deleteConsumo':
      demoStore.consumos=demoStore.consumos.filter(r=>String(r.id)!==String(body.id));
      return {ok:true};
    case 'adjustStock': {
      const p=demoStore.products.find(p=>p.id===body.id);
      if(p)p.stock=Math.max(0,Number(p.stock||0)+Number(body.delta||0));
      return {ok:true};
    }
    case 'saveProduct': {
      if(body.id){const p=demoStore.products.find(p=>p.id===body.id);if(p)Object.assign(p,body);return {ok:true,id:body.id};}
      const id='p'+Date.now();demoStore.products.push({...body,id});return {ok:true,id};
    }
    case 'setProductStatus': {
      const p=demoStore.products.find(p=>p.id===body.id);if(p)p.status=body.status;return {ok:true};
    }
    case 'deleteProduct':
      demoStore.products=demoStore.products.filter(p=>p.id!==body.id);return {ok:true};
    case 'savePeople':
      demoStore.people=[...(body.people||[])];return {ok:true};
    case 'saveConfig':
      demoStore.config[body.key]=String(body.value);return {ok:true};
    case 'saveEinkauf':
      demoStore.einkauf=cloneDemo(body.items||[]);return {ok:true};
    case 'confirmPurchase': {
      const p=demoStore.products.find(p=>p.id===body.productId);
      if(p)p.stock=Number(p.stock||0)+Number(body.qty||0);
      demoStore.einkauf=demoStore.einkauf.filter(i=>i.productId!==body.productId);
      const id='buy'+Date.now();
      demoStore.compras.push({id,descricao:body.descricao,valor:Number(body.valor||0),data:body.data,mes:String(body.data||'').slice(0,7),nota:body.nota,produtoId:body.productId,qty:body.qty});
      return {ok:true,id,novoStock:p?.stock||0};
    }
    case 'getKasseData': {
      const pagamentosMes=demoStore.pagamentos.filter(p=>p.mes===body.month);
      const comprasMes=demoStore.compras.filter(c=>c.mes===body.month);
      const fundoAcumulado=demoStore.fundoAjustes.reduce((sum,a)=>sum+(a.tipo==='saida'?-1:1)*Number(a.valor||0),0);
      const valorStock=demoStore.products.reduce((sum,p)=>sum+Number(p.stock||0)*Number(p.cost||0),0);
      return cloneDemo({pagamentosMes,comprasMes,fundoAcumulado,valorStock});
    }
    case 'saveCaixaAjuste':
      demoStore.fundoAjustes.push({...body,id:'adj'+Date.now()});return {ok:true};
    case 'saveCompra': {
      const id='buy'+Date.now();demoStore.compras.push({...body,id});return {ok:true,id};
    }
    case 'savePagamento': {
      const id='pay'+Date.now();demoStore.pagamentos.push({...body,id});return {ok:true,id};
    }
    default:
      throw new Error('Ação de demonstração não suportada: '+action);
  }
}

async function api(action, body={}) {
  return demoApi(action, body);
}

async function loadAll() {
  showLoading('Daten werden geladen…');
  try {
    const data = await api('getBasicData');
    state.products   = data.products   || [];
    state.people     = data.people     || [];
    state.config     = data.config     || {pin:'1234', stock_threshold:'3'};
    state.pagamentos = data.pagamentos || [];
    state.compras    = data.compras    || [];
    state.consumos   = [];
    state.consumosLoaded = null;
    renderNames();
checkAdminSession();
api('getEinkauf').then(r=>{if(r&&r.items)einkaufItems=r.items;}).catch(()=>{});
    hideLoading();
  } catch(e) {
    hideLoading();
    showToast('Verbindungsfehler: ' + e.message, 'error');
  }
}

// ── Carrega consumos de um mês (lazy: só quando Dashboard/Kasse/Zahlungen abrem) ──
async function loadConsumosByMonth(month) {
  if (state.consumosLoaded === month) return;
  try {
    const data = await api('getConsumos', { month });
    state.consumos = data.consumos || [];
    state.consumosLoaded = month;
  } catch(e) {
    showToast('Fehler beim Laden: ' + e.message, 'error');
    throw e;
  }
}

// ═══════════════════════════════════════════════════════
// DRAWER
// ═══════════════════════════════════════════════════════
function toggleDrawer(){drawerOpen?closeDrawer():openDrawer();}
function openDrawer(){drawerOpen=true;document.getElementById('drawer').classList.add('open');document.getElementById('drawer-overlay').classList.add('open');document.getElementById('btn-hamburger').classList.add('open');}
function closeDrawer(){drawerOpen=false;document.getElementById('drawer').classList.remove('open');document.getElementById('drawer-overlay').classList.remove('open');document.getElementById('btn-hamburger').classList.remove('open');}
function drawerNav(v){closeDrawer();if(['dashboard','products','settings','einkauf','kasse','zahlungen'].includes(v)&&!isAdmin){openPinModal(v);return;}showViewDirect(v);}
function syncDrawer(v){['register','dashboard','products','settings','einkauf','kasse','zahlungen'].forEach(id=>{const el=document.getElementById('di-'+id);if(el)el.classList.toggle('active',id===v);});}
function showAdminDrawer(show){
  ['di-dashboard','di-products','di-settings','di-einkauf','di-kasse','di-zahlungen','drawer-logout'].forEach(id=>{const el=document.getElementById(id);if(el)el.style.display=show?'flex':'none';});
  document.getElementById('drawer-logout').style.display=show?'block':'none';
  document.getElementById('drawer-admin-label').style.display=show?'block':'none';
}

// ═══════════════════════════════════════════════════════
// ADMIN AUTH
// ═══════════════════════════════════════════════════════
function toggleAdmin(){isAdmin?logoutAdmin():openPinModal('dashboard');}
function checkAdminSession(){
  if(localStorage.getItem(ADMIN_KEY)==='1'){
    isAdmin=true;
    document.body.classList.add('admin-mode');
    document.getElementById('lock-icon').textContent='🔓';
    showAdminDrawer(true);
  }
  const savedUser=localStorage.getItem(USER_KEY);
  if(savedUser&&state.people.includes(savedUser)){
    selectedName=savedUser;
    showUserTab(savedUser);
    goStep(2);
  }
}
function openPinModal(targetView){
  pendingAdminView=targetView||'dashboard';
  document.getElementById('pin-d1').value='';
  document.getElementById('pin-error').textContent='';
  document.getElementById('modal-pin').classList.remove('hidden');
  setTimeout(()=>document.getElementById('pin-d1').focus(),150);
}
function pinInput(el,nextId){if(el.value.length===1){el.classList.add('filled');const n=document.getElementById(nextId);if(n)n.focus();}}
function pinBack(el,e,prevId){if(e.key==='Backspace'&&el.value===''){const p=document.getElementById(prevId);if(p){p.value='';p.classList.remove('filled');p.focus();}}}
function pinSubmit(){
  const entered=document.getElementById('pin-d1').value.trim();
if(entered.length<1)return;
  const correctPin = String(state.config.pin || '1234');
  if(entered===correctPin){
    isAdmin=true;closeModal('modal-pin');
    document.body.classList.add('admin-mode');
    document.getElementById('lock-icon').textContent='🔓';
    showAdminDrawer(true);
    if(pendingAdminView)showViewDirect(pendingAdminView);
    showToast('Admin-Modus aktiv ✓');
  localStorage.setItem(ADMIN_KEY,'1');
  }else{
    document.getElementById('pin-error').textContent='Falscher PIN.';
    document.getElementById('pin-d1').value='';
    document.getElementById('pin-d1').focus();
  }
}
function logoutAdmin(){
  isAdmin=false;document.body.classList.remove('admin-mode');
  document.getElementById('lock-icon').textContent='🔒';
  showAdminDrawer(false);closeDrawer();showViewDirect('register');localStorage.removeItem(ADMIN_KEY);
  showToast('Admin abgemeldet.');
}

// ═══════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════
function showView(v,e){
  if(['dashboard','products','settings','einkauf'].includes(v)&&!isAdmin){openPinModal(v);return;}
  showViewDirect(v);
  if(e){document.querySelectorAll('.nav-tab').forEach(t=>t.classList.remove('active'));e.target.classList.add('active');}
}
async function showViewDirect(v){
  document.querySelectorAll('.view').forEach(el=>el.classList.remove('active'));
  document.getElementById('view-'+v).classList.add('active');
  document.querySelectorAll('.nav-tab').forEach(t=>{const oc=t.getAttribute('onclick')||'';t.classList.toggle('active',oc.includes("'"+v+"'"));});
  syncDrawer(v);
  if(v==='register')renderNames();
  if(v==='dashboard')await renderDashboard();
  if(v==='products')renderProducts();
  if(v==='settings')renderSettings();
  if(v==='mein-konto')renderMeinKonto();
  if(v==='einkauf')renderEinkauf();
  if(v==='kasse')await renderKasse();
  if(v==='zahlungen')await renderZahlungen();
}
function goStep(n){document.querySelectorAll('.step').forEach(el=>el.classList.remove('active'));document.getElementById('step-'+n).classList.add('active');if(n===2)renderProductGrid();}

// ═══════════════════════════════════════════════════════
// REGISTER
// ═══════════════════════════════════════════════════════
function renderNames(){
  document.getElementById('name-grid').innerHTML=state.people.map(name=>
    `<button class="name-btn${selectedName===name?' selected':''}" data-on-click="selectName('${name}')">${name}</button>`
  ).join('');
}
function selectName(name){
  selectedName=name;
  localStorage.setItem(USER_KEY, name);
  showUserTab(name);
  renderNames();goStep(2);
}
function showUserTab(name){
  const tab=document.getElementById('tab-mein-konto');
  const di=document.getElementById('di-mein-konto');
  if(tab){tab.style.display='inline-block';tab.textContent='👤 '+name;}
  if(di){di.style.display='flex';di.querySelector('.di-icon').nextSibling.textContent=' '+name;}
}
function resetUserIdentity(){
  localStorage.removeItem(USER_KEY);
  selectedName=null;
  const tab=document.getElementById('tab-mein-konto');
  const di=document.getElementById('di-mein-konto');
  if(tab)tab.style.display='none';
  if(di)di.style.display='none';
  showViewDirect('register');
  showToast('Gerät zurückgesetzt.');
}
function renderProductGrid(){
  const thr=parseInt(state.config.stock_threshold)||DEFAULT_THRESHOLD;
  const visible=state.products.filter(p=>(p.status||'ativo')!=='inativo');
  const prods=activeCat==='all'?visible:visible.filter(p=>p.cat===activeCat);
  document.getElementById('product-grid').innerHTML=prods.map(p=>{
    const s=p.stock??99,out=s===0,low=s>0&&s<=thr;
    const sl=out?`<span class="p-stock out">Ausverkauft</span>`:low?`<span class="p-stock low">⚠ Noch ${s} übrig</span>`:`<span class="p-stock ok">✓ ${s} verfügbar</span>`;
    return`<button class="product-btn${out?' out-of-stock':''}${low?' low-stock':''}" data-on-click="selectProduct('${p.id}')">
      ${out?'<span class="out-badge">Leer</span>':''}
      <span class="p-cat">${p.cat==='snack'?'🍫 Snack':'🥤 Getränk'}</span>
      <span class="p-name">${p.name}</span>
      <span class="p-price">${p.price.toFixed(2)} Fr</span>${sl}
    </button>`;
  }).join('');
}
function filterCat(cat,el){activeCat=cat;document.querySelectorAll('.cat-btn').forEach(b=>b.classList.remove('active'));el.classList.add('active');renderProductGrid();}
function changeQty(delta){
  const prod=state.products.find(p=>p.id===selectedProduct.id);
  const maxStock=prod?prod.stock:99;
  selectedQty=Math.max(1,Math.min(selectedQty+delta, maxStock));
  document.getElementById('confirm-qty').textContent=selectedQty;
  document.getElementById('confirm-price').textContent=(selectedProduct.price*selectedQty).toFixed(2)+' Fr';
}
function selectProduct(id){
  selectedProduct=state.products.find(p=>p.id===id);
  if(!selectedProduct||(selectedProduct.stock??99)===0)return;
  selectedQty=1;
  document.getElementById('confirm-qty').textContent='1';
  document.getElementById('confirm-name').textContent=selectedName;
  document.getElementById('confirm-product').textContent=selectedProduct.name;
  document.getElementById('confirm-price').textContent=selectedProduct.price.toFixed(2)+' Fr';
  goStep(3);
}
async function confirmConsumption(){
  showLoading('Wird gespeichert…');
  try{
    const unitPrice=selectedProduct.price;
    const totalPrice=parseFloat((unitPrice*selectedQty).toFixed(2));
    const record={person:selectedName,productId:selectedProduct.id,productName:selectedProduct.name,price:totalPrice,unitPrice:unitPrice,qty:selectedQty,cat:selectedProduct.cat,timestamp:new Date().toISOString()};
    await api('addConsumo',record);
    // update local state
    const prod=state.products.find(p=>p.id===selectedProduct.id);
    if(prod&&prod.stock>=0)prod.stock=Math.max(0,prod.stock-selectedQty);
    state.consumos.push({...record,id:Date.now().toString()});
    hideLoading();
    document.getElementById('success-msg').textContent=`${selectedName} · ${selectedProduct.name} · ${selectedProduct.price.toFixed(2)} Fr`;
    goStep(4);
  }catch(e){hideLoading();showToast('Fehler beim Speichern: '+e.message,'error');}
}
function resetRegister(){selectedName=null;selectedProduct=null;activeCat='all';document.querySelectorAll('.cat-btn').forEach((b,i)=>b.classList.toggle('active',i===0));renderNames();goStep(1);}
function continueRegister(){
  selectedProduct=null;selectedQty=1;
  activeCat='all';
  document.querySelectorAll('.cat-btn').forEach((b,i)=>b.classList.toggle('active',i===0));
  renderProductGrid();
  goStep(2);
}

// ═══════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════
function getMonths(){
  // Independente do que já está carregado (lazy load): gera os últimos 12 meses
  const m=new Set();
  const n=new Date();
  for(let i=0;i<12;i++){
    const d=new Date(n.getFullYear(),n.getMonth()-i,1);
    m.add(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
  }
  return Array.from(m).sort().reverse();
}
function monthLabel(ym){const[y,m]=ym.split('-');return['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'][parseInt(m)-1]+' '+y;}
function getStockAlerts(){const thr=parseInt(state.config.stock_threshold)||DEFAULT_THRESHOLD;return{out:state.products.filter(p=>(p.stock??99)===0),low:state.products.filter(p=>{const s=p.stock??99;return s>0&&s<=thr;})};}
function renderStockAlerts(cid){
  const{out,low}=getStockAlerts();let h='';
  if(out.length)h+=`<div class="alert-box"><div class="alert-icon">🚨</div><div><div class="alert-title">Ausverkauft: sofort nachfüllen!</div><div class="alert-items">${out.map(p=>p.name).join(' · ')}</div></div></div>`;
  if(low.length)h+=`<div class="alert-box warning"><div class="alert-icon">⚠️</div><div><div class="alert-title">Tiefer Lagerstand</div><div class="alert-items">${low.map(p=>`${p.name} (${p.stock} übrig)`).join(' · ')}</div></div></div>`;
  const el=document.getElementById(cid);if(el)el.innerHTML=h;
}
async function renderDashboard(){
  const months=getMonths(),mSel=document.getElementById('dash-month-filter'),pSel=document.getElementById('dash-person-filter');
  const cm=mSel.value||months[0];
  try{ await loadConsumosByMonth(cm); }catch(e){ return; }
  mSel.innerHTML=months.map(m=>`<option value="${m}"${m===cm?' selected':''}>${monthLabel(m)}</option>`).join('');
  const sp=pSel.value;
  // also update export person dropdown
  const expSel=document.getElementById('export-person');if(expSel){expSel.innerHTML='<option value="all">Alle Personen</option>'+state.people.map(p=>`<option value="${p}">${p}</option>`).join('');}
  pSel.innerHTML='<option value="all">Alle Personen</option>'+state.people.map(p=>`<option value="${p}"${p===sp?' selected':''}>${p}</option>`).join('');
  const fp=pSel.value||'all';
  let flt=state.consumos.filter(r=>{const d=new Date(r.timestamp),ym=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;return ym===cm&&(fp==='all'||r.person===fp);});
  const activeFlt=flt.filter(r=>(r.estado||'activo')==='activo');
  const tot=activeFlt.reduce((s,r)=>s+parseFloat(r.price),0),up=new Set(activeFlt.map(r=>r.person)).size,{out,low}=getStockAlerts();
  document.getElementById('kpi-total').textContent=tot.toFixed(2)+' Fr';
  document.getElementById('kpi-count').textContent=flt.length;
  document.getElementById('kpi-people').textContent=up;
  document.getElementById('kpi-avg').textContent=(up?tot/up:0).toFixed(2)+' Fr';
  document.getElementById('kpi-alerts').textContent=out.length+low.length;
  document.getElementById('dash-month-badge').textContent=monthLabel(cm);
  renderStockAlerts('stock-alerts-dash');
  const bp={};activeFlt.forEach(r=>{if(!bp[r.person])bp[r.person]={count:0,total:0};bp[r.person].count++;bp[r.person].total+=parseFloat(r.price);});
  const ent=Object.entries(bp).sort((a,b)=>b[1].total-a[1].total);
  document.getElementById('table-by-person').innerHTML=ent.length?ent.map(([n,d])=>`<tr><td class="td-name">${n}</td><td class="td-muted">${d.count} Konsumation${d.count!==1?'en':''}</td><td class="td-price">${d.total.toFixed(2)} Fr</td></tr>`).join(''):`<tr><td colspan="3"><div class="empty-state"><div class="es-icon">📭</div><p>Keine Einträge für diesen Zeitraum.</p></div></td></tr>`;
  const srt=[...flt].sort((a,b)=>new Date(b.timestamp)-new Date(a.timestamp));
  const activeRecords=srt.filter(r=>(r.estado||'activo')==='activo');
  const cancelledRecords=srt.filter(r=>r.estado==='cancelado');
  document.getElementById('table-records').innerHTML=activeRecords.length?activeRecords.map(r=>{
    const d=new Date(r.timestamp),dt=`${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
    const qty=r.qty||1;
    return`<tr><td class="td-muted">${dt}</td><td class="td-name">${r.person}</td><td>${r.productName} <span class="tag ${r.cat==='snack'?'tag-snack':'tag-drink'}">${r.cat==='snack'?'Snack':'Getränk'}</span></td><td style="text-align:center;">${qty}</td><td class="td-price">${parseFloat(r.price).toFixed(2)} Fr</td><td style="display:flex;gap:6px;"><button class="btn-cancel" data-on-click="cancelRecord('${r.id}','${r.person}',true)">Storno</button><button class="btn btn-danger btn-sm" data-on-click="deleteRecord('${r.id}')">✕</button></td></tr>`;
  }).join(''):`<tr><td colspan="6"><div class="empty-state"><div class="es-icon">📭</div><p>Keine Einträge.</p></div></td></tr>`;
  // Storniert section
  const stEl=document.getElementById('storniert-section');
  if(stEl){
    stEl.innerHTML=`<div class="storniert-toggle" data-on-click="toggleStorniert(this)">
      <span class="st-label">🚫 Stornierte Einträge</span>
      <span class="st-count">${cancelledRecords.length}</span>
      <span class="st-arrow">▾</span>
    </div>
    <div class="storniert-body">
      <div class="table-wrap"><table>
        <thead><tr><th>Datum/Zeit</th><th>Person</th><th>Produkt</th><th>Anz.</th><th>Betrag</th><th>Storniert von</th><th>Storniert am</th></tr></thead>
        <tbody>${cancelledRecords.length?cancelledRecords.map(r=>{
          const d=new Date(r.timestamp),dt=`${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
          const qty=r.qty||1;
          let cancelledAt='';
          if(r.canceladoEm){const cd=new Date(r.canceladoEm);cancelledAt=`${cd.getDate().toString().padStart(2,'0')}.${(cd.getMonth()+1).toString().padStart(2,'0')} ${cd.getHours().toString().padStart(2,'0')}:${cd.getMinutes().toString().padStart(2,'0')}`;}
          return`<tr class="row-cancelled"><td class="td-muted">${dt}</td><td>${r.person}</td><td>${r.productName}</td><td style="text-align:center;">${qty}</td><td>${parseFloat(r.price).toFixed(2)} Fr</td><td class="td-muted">${r.canceladoPor||'—'}</td><td class="td-muted">${cancelledAt||'—'}</td></tr>`;
        }).join(''):'<tr><td colspan="7"><div class="empty-state"><p>Keine stornierten Einträge.</p></div></td></tr>'}</tbody>
      </table></div>
    </div>`;
  }
}
function toggleStorniert(el){
  el.classList.toggle('open');
  const body=el.nextElementSibling;
  body.classList.toggle('open');
}

async function cancelRecord(id, person, isAdmin){
  const cancelledBy = isAdmin ? 'Admin' : (selectedName || person);
  if(!confirm(`Eintrag von ${person} stornieren? Stock wird zurückgesetzt.`))return;
  showLoading('Wird storniert…');
  try{
    const res=await api('cancelConsumo',{id, canceladoPor: cancelledBy});
    if(res.ok){
      const r=state.consumos.find(x=>String(x.id)===String(id));
      if(r){
        r.estado='cancelado';
        r.canceladoPor=cancelledBy;
        r.canceladoEm=res.canceladoEm||new Date().toISOString();
        // restore stock locally
        const prod=state.products.find(p=>p.id===r.productId);
        if(prod)prod.stock=Math.min(99,(prod.stock||0)+(r.qty||1));
      }
      hideLoading();
      renderDashboard();
      showToast('Eintrag storniert. Stock wiederhergestellt.');
    } else {
      hideLoading();
      showToast('Fehler: '+(res.error||'unbekannt'),'error');
    }
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

async function deleteRecord(id){
  if(!confirm('Diesen Eintrag löschen?'))return;
  showLoading('Wird gelöscht…');
  try{await api('deleteConsumo',{id});state.consumos=state.consumos.filter(r=>String(r.id)!==String(id));hideLoading();renderDashboard();showToast('Eintrag gelöscht.');}
  catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}
function renderMeinKonto(){
  if(!selectedName)return;
  document.getElementById('mein-konto-title').textContent='Hallo, '+selectedName+'!';
  const now=new Date();
  const cm=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const myRecords=state.consumos.filter(r=>{
    const d=new Date(r.timestamp);
    const ym=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    return r.person===selectedName&&ym===cm;
  }).sort((a,b)=>new Date(b.timestamp)-new Date(a.timestamp));
  const total=myRecords.filter(r=>(r.estado||'activo')==='activo').reduce((s,r)=>s+parseFloat(r.price),0);
  document.getElementById('mk-total').textContent=total.toFixed(2)+' Fr';
  document.getElementById('mk-count').textContent=myRecords.length;
  document.getElementById('mk-records').innerHTML=myRecords.length?myRecords.map(r=>{
    const d=new Date(r.timestamp);
    const dt=d.getDate().toString().padStart(2,'0')+'.'+( d.getMonth()+1).toString().padStart(2,'0')+' '+d.getHours().toString().padStart(2,'0')+':'+d.getMinutes().toString().padStart(2,'0');
    const qty=r.qty||1;
    const isToday=new Date(r.timestamp).toDateString()===new Date().toDateString();
    const cancelBtn=isToday&&(r.estado||'activo')==='activo'?`<button class="btn-cancel" data-on-click="cancelRecord('${r.id}','${r.person}',false)" style="font-size:11px;">Storno</button>`:'';
    const rowClass=(r.estado==='cancelado')?'class="row-cancelled"':'';
    return`<tr ${rowClass}><td class="td-muted">${dt}</td><td>${r.productName}</td><td style="text-align:center;">${qty}</td><td class="td-price">${parseFloat(r.price).toFixed(2)} Fr</td><td>${cancelBtn}</td></tr>`;
  }).join(''):`<tr><td colspan="4"><div class="empty-state"><div class="es-icon">📭</div><p>Noch keine Konsumationen diesen Monat.</p></div></td></tr>`;
}
function getWeekRange(month, week) {
  const [y,m] = month.split('-');
  const starts = [1, 8, 15, 22];
  const ends   = [7, 14, 21, 31];
  const start = starts[week-1];
  const endDay = week === 4 ? new Date(parseInt(y), parseInt(m), 0).getDate() : ends[week-1];
  return { start, end: endDay };
}

function exportCSV(){
  const cm=document.getElementById('dash-month-filter').value;
  const flt=state.consumos.filter(r=>{const d=new Date(r.timestamp);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`===cm;});
  const bp={};activeFlt.forEach(r=>{if(!bp[r.person])bp[r.person]={count:0,total:0};bp[r.person].count++;bp[r.person].total+=parseFloat(r.price);});
  let csv='MONATSÜBERSICHT - '+monthLabel(cm)+'\n\nName,Einträge,Gesamt (Fr)\n';
  Object.entries(bp).sort((a,b)=>b[1].total-a[1].total).forEach(([n,d])=>csv+=`${n},${d.count},${d.total.toFixed(2)}\n`);
  csv+='\n\nDETAILÜBERSICHT\nDatum,Zeit,Person,Produkt,Kategorie,Betrag (Fr)\n';
  flt.sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp)).forEach(r=>{const d=new Date(r.timestamp);csv+=`${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}.${d.getFullYear()},${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')},${r.person},"${r.productName}",${r.cat},${parseFloat(r.price).toFixed(2)}\n`;});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));a.download=`snackbox_${cm}.csv`;a.click();showToast('CSV exportiert!');
}

// ═══════════════════════════════════════════════════════
// PRODUCTS
// ═══════════════════════════════════════════════════════
function renderProducts(){
  renderStockAlerts('stock-alerts-prod');const thr=parseInt(state.config.stock_threshold)||DEFAULT_THRESHOLD;
  const card=p=>{const s=p.stock??99,out=s===0,low=s>0&&s<=thr,sc=out?'out':low?'low':'ok',st=out?'🔴 Ausverkauft':low?`⚠ ${s} übrig`:`✓ ${s}`;
    return`<div class="product-admin-card${low?' low-border':''}${out?' out-border':''}">
      <div class="pa-name">${p.name}</div>
      <div class="pa-row"><span class="pa-cat">${p.cat==='snack'?'🍫 Snack':'🥤 Getränk'}</span><span class="pa-price">${parseFloat(p.price).toFixed(2)} Fr</span></div>
      <div class="pa-row"><span class="pa-cat" style="color:var(--muted);">Einkauf: ${parseFloat(p.cost||0).toFixed(2)} Fr</span></div>
      <div class="pa-stock-row"><span class="pa-stock-label">Lager:</span>
        <div class="stock-ctrl">
          <button class="stock-btn" data-on-click="adjustStock('${p.id}',-1)">−</button>
          <span class="stock-val ${sc}">${st}</span>
          <button class="stock-btn" data-on-click="adjustStock('${p.id}',1)">+</button>
        </div>
      </div>
      <div class="pa-actions">
        <button class="btn btn-secondary btn-sm" data-on-click="openProductModal('${p.id}')">✏️ Bearbeiten</button>
        <button class="btn btn-secondary btn-sm" data-on-click="openDeactivateModal('${p.id}')" title="Deaktivieren und ggf. ersetzen">🔁 Ersetzen</button>
      </div>
    </div>`;};
  const activeProds=state.products.filter(p=>(p.status||'ativo')!=='inativo');
  const inactiveProds=state.products.filter(p=>p.status==='inativo');
  const sn=activeProds.filter(p=>p.cat==='snack'),dr=activeProds.filter(p=>p.cat==='drink');
  document.getElementById('admin-snacks').innerHTML=sn.length?sn.map(card).join(''):'<p style="color:var(--muted);font-size:13px;">Keine Snacks.</p>';
  document.getElementById('admin-drinks').innerHTML=dr.length?dr.map(card).join(''):'<p style="color:var(--muted);font-size:13px;">Keine Getränke.</p>';
  document.getElementById('admin-names').innerHTML=state.people.map(name=>`<div class="name-btn" style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><span>${name}</span><button data-on-click="deletePerson('${name}')" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:16px;padding:0;">✕</button></div>`).join('');
  // Produtos inativos: secção informativa (histórico preservado)
  const inactEl=document.getElementById('admin-inactive-products');
  if(inactEl){
    inactEl.innerHTML=inactiveProds.length?inactiveProds.map(p=>`<div class="product-admin-card" style="opacity:.55;">
      <div class="pa-name">${p.name} <span style="font-size:10px;color:var(--muted);">(inaktiv)</span></div>
      <div class="pa-row"><span class="pa-cat">${p.cat==='snack'?'🍫 Snack':'🥤 Getränk'}</span><span class="pa-price">${parseFloat(p.price).toFixed(2)} Fr</span></div>
      <div class="pa-actions"><button class="btn btn-secondary btn-sm" data-on-click="reactivateProduct('${p.id}')">↩️ Reaktivieren</button></div>
    </div>`).join(''):'<p style="color:var(--muted);font-size:13px;">Keine inaktiven Produkte.</p>';
  }
}
async function adjustStock(id,delta){
  const p=state.products.find(x=>x.id===id);if(!p)return;
  const newVal=Math.max(0,(p.stock??0)+delta);
  p.stock=newVal;renderProducts();
  try{await api('adjustStock',{id,delta});}
  catch(e){p.stock=Math.max(0,newVal-delta);renderProducts();showToast('Fehler beim Speichern.','error');}
}
function openProductModal(id){
  editingProductId=id||null;
  document.getElementById('modal-product-title').textContent=id?'Produkt bearbeiten':'Produkt hinzufügen';
  document.getElementById('modal-product-sub').textContent='';
  if(id){const p=state.products.find(x=>x.id===id);document.getElementById('input-product-name').value=p.name;document.getElementById('input-product-cat').value=p.cat;document.getElementById('input-product-price').value=p.price;document.getElementById('input-product-cost').value=p.cost||'';document.getElementById('input-product-stock').value=p.stock??0;}
  else{document.getElementById('input-product-name').value='';document.getElementById('input-product-cat').value='snack';document.getElementById('input-product-price').value='';document.getElementById('input-product-cost').value='';document.getElementById('input-product-stock').value='10';}
  document.getElementById('modal-product').classList.remove('hidden');
}
async function saveProduct(){
  const name=document.getElementById('input-product-name').value.trim(),cat=document.getElementById('input-product-cat').value,price=parseFloat(document.getElementById('input-product-price').value),stock=parseInt(document.getElementById('input-product-stock').value),cost=parseFloat(document.getElementById('input-product-cost').value)||0;
  if(!name||isNaN(price)){alert('Bitte alle Felder ausfüllen.');return;}
  showLoading('Wird gespeichert…');
  try{
    const status=editingProductId?((state.products.find(x=>x.id===editingProductId)||{}).status||'ativo'):'ativo';
    const body={id:editingProductId,name,cat,price,stock:isNaN(stock)?10:stock,cost,status};
    const res=await api('saveProduct',body);
    if(editingProductId){const p=state.products.find(x=>x.id===editingProductId);p.name=name;p.cat=cat;p.price=price;p.stock=isNaN(stock)?0:stock;p.cost=cost;}
    else{state.products.push({id:res.id,name,cat,price,stock:isNaN(stock)?10:stock,cost,status:'ativo'});}
    hideLoading();closeModal('modal-product');renderProducts();showToast(editingProductId?'Produkt aktualisiert!':'Produkt hinzugefügt!');
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

let pendingDeactivateId=null;
function openDeactivateModal(id){
  pendingDeactivateId=id;
  const p=state.products.find(x=>x.id===id);
  document.getElementById('modal-deactivate-title').textContent=`${p.name} ersetzen`;
  document.getElementById('input-replace-create').checked=false;
  document.getElementById('replace-new-fields').style.display='none';
  document.getElementById('input-replace-name').value='';
  document.getElementById('input-replace-price').value=p.price;
  document.getElementById('input-replace-cost').value=p.cost||'';
  document.getElementById('input-replace-stock').value='10';
  document.getElementById('modal-deactivate').classList.remove('hidden');
}
function toggleReplaceFields(){
  document.getElementById('replace-new-fields').style.display=document.getElementById('input-replace-create').checked?'block':'none';
}
async function confirmDeactivate(){
  if(!pendingDeactivateId)return;
  showLoading('Wird deaktiviert…');
  try{
    await api('setProductStatus',{id:pendingDeactivateId,status:'inativo'});
    const p=state.products.find(x=>x.id===pendingDeactivateId);
    if(p)p.status='inativo';

    if(document.getElementById('input-replace-create').checked){
      const name=document.getElementById('input-replace-name').value.trim();
      const price=parseFloat(document.getElementById('input-replace-price').value);
      const cost=parseFloat(document.getElementById('input-replace-cost').value)||0;
      const stock=parseInt(document.getElementById('input-replace-stock').value)||0;
      const cat=p?p.cat:'snack';
      if(name&&!isNaN(price)){
        const res=await api('saveProduct',{name,cat,price,stock,cost,status:'ativo'});
        state.products.push({id:res.id,name,cat,price,stock,cost,status:'ativo'});
      }
    }
    hideLoading();closeModal('modal-deactivate');renderProducts();
    showToast('Produkt deaktiviert. Verlauf bleibt erhalten.');
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
  pendingDeactivateId=null;
}
async function reactivateProduct(id){
  showLoading('Wird reaktiviert…');
  try{
    await api('setProductStatus',{id,status:'ativo'});
    const p=state.products.find(x=>x.id===id);
    if(p)p.status='ativo';
    hideLoading();renderProducts();showToast('Produkt reaktiviert!');
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}
async function deleteProduct(id){
  if(!confirm('Dieses Produkt löschen?'))return;
  showLoading('Wird gelöscht…');
  try{await api('deleteProduct',{id});state.products=state.products.filter(p=>p.id!==id);hideLoading();renderProducts();showToast('Produkt gelöscht.');}
  catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}
function openNameModal(){document.getElementById('input-name').value='';document.getElementById('modal-name').classList.remove('hidden');}
async function saveName(){
  const name=document.getElementById('input-name').value.trim();
  if(!name){alert('Bitte einen Namen eingeben.');return;}
  if(state.people.includes(name)){alert('Name bereits vorhanden.');return;}
  state.people.push(name);
  try{await api('savePeople',{people:state.people});}catch(e){state.people.pop();showToast('Fehler: '+e.message,'error');return;}
  closeModal('modal-name');renderProducts();showToast('Person hinzugefügt!');
}
async function deletePerson(name){
  if(!confirm(`${name} entfernen?`))return;
  const prev=[...state.people];
  state.people=state.people.filter(p=>p!==name);
  try{await api('savePeople',{people:state.people});renderProducts();showToast('Person entfernt.');}
  catch(e){state.people=prev;renderProducts();showToast('Fehler: '+e.message,'error');}
}

// ═══════════════════════════════════════════════════════
// SETTINGS
// ═══════════════════════════════════════════════════════
function renderSettings(){
  document.getElementById('pin-current').value='';document.getElementById('pin-new').value='';document.getElementById('pin-confirm').value='';
  document.getElementById('pin-change-msg').textContent='';
  document.getElementById('stock-threshold-input').value=state.config.stock_threshold||DEFAULT_THRESHOLD;
}
async function changePin(){
  const cur=document.getElementById('pin-current').value,np=document.getElementById('pin-new').value,cf=document.getElementById('pin-confirm').value,msg=document.getElementById('pin-change-msg');
  if(cur!==(state.config.pin||'1234')){msg.style.color='var(--red)';msg.textContent='Aktueller PIN ist falsch.';return;}
  if(np.length<1){msg.style.color='var(--red)';msg.textContent='PIN darf nicht leer sein.';return;}
  if(np!==cf){msg.style.color='var(--red)';msg.textContent='PINs stimmen nicht überein.';return;}
  try{await api('saveConfig',{key:'pin',value:np});state.config.pin=np;msg.style.color='var(--green)';msg.textContent='PIN erfolgreich geändert!';showToast('PIN geändert ✓');}
  catch(e){msg.style.color='var(--red)';msg.textContent='Fehler: '+e.message;}
}
async function saveThreshold(){
  const v=parseInt(document.getElementById('stock-threshold-input').value);
  if(isNaN(v)||v<1){alert('Ungültiger Wert.');return;}
  try{await api('saveConfig',{key:'stock_threshold',value:v});state.config.stock_threshold=String(v);showToast(`Warnschwelle: ${v} Stück`);}
  catch(e){showToast('Fehler: '+e.message,'error');}
}

// ═══════════════════════════════════════════════════════
// EINKAUFSLISTE
// ═══════════════════════════════════════════════════════
async function refreshEinkauf(){
  showLoading('Wird aktualisiert…');
  try{
    await loadAll();
    buildEinkaufFromStock();
    renderEinkauf();
    hideLoading();
    showToast('Einkaufsliste aktualisiert!');
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

function buildEinkaufFromStock(){
  const thr=parseInt(state.config.stock_threshold)||3;
  const lowItems=state.products.filter(p=>(p.status||'ativo')!=='inativo'&&(p.stock??99)<=thr);
  // merge with existing einkaufItems: keep reservations
  const existing={};
  einkaufItems.forEach(i=>{existing[i.productId]=i;});
  einkaufItems=lowItems.map(p=>{
    const ex=existing[p.id];
    return{
      productId:p.id, productName:p.name, cat:p.cat,
      stockAtual:p.stock, qtyComprar:ex?ex.qtyComprar:Math.max(1,thr-p.stock+2),
      reservado:ex?ex.reservado:false, reservadoEm:ex?ex.reservadoEm:''
    };
  });
  // keep manually added items not in low stock
  Object.values(existing).forEach(ex=>{
    if(!einkaufItems.find(i=>i.productId===ex.productId)){
      einkaufItems.push(ex);
    }
  });
}

function renderEinkauf(){
  const thr=parseInt(state.config.stock_threshold)||3;
  // also auto-build from current stock
  if(einkaufItems.length===0)buildEinkaufFromStock();
  const el=document.getElementById('einkauf-list');
  if(!el)return;
  if(einkaufItems.length===0){
    el.innerHTML='<div class="einkauf-empty">✅ Kein Nachkaufbedarf. Alle Produkte haben genug Lagerbestand.</div>';
    return;
  }
  el.innerHTML=einkaufItems.map((item,idx)=>{
    const stockClass=item.stockAtual===0?'out':item.stockAtual<=thr?'low':'ok';
    const stockColor=stockClass==='out'?'var(--red)':stockClass==='low'?'var(--orange)':'var(--green)';
    return`<div class="einkauf-card${item.reservado?' reservado':''}" id="ei-${idx}">
      <div class="einkauf-info">
        <div class="einkauf-name">${item.productName}</div>
        <div class="einkauf-sub">${item.cat==='snack'?'🍫 Snack':'🥤 Getränk'} · Lager: <span style="color:${stockColor};font-weight:600;">${item.stockAtual}</span></div>
      </div>
      <div class="einkauf-qty-ctrl">
        <button class="einkauf-qty-btn" data-on-click="einkaufQty(${idx},-1)">−</button>
        <span class="einkauf-qty-val">${item.qtyComprar}</span>
        <button class="einkauf-qty-btn" data-on-click="einkaufQty(${idx},1)">+</button>
      </div>
      <button class="einkauf-res-btn ${item.reservado?'reserved':'unreserved'}" data-on-click="einkaufToggleRes(${idx})">
        ${item.reservado?'✓ Reserviert':'Reservieren'}
      </button>
      <button class="pay-btn" style="white-space:nowrap;" data-on-click="openConfirmPurchaseModal(${idx})">✓ Gekauft</button>
      <button class="einkauf-remove" data-on-click="einkaufRemove(${idx})" title="Entfernen">✕</button>
    </div>`;
  }).join('');
}

function einkaufQty(idx,delta){
  einkaufItems[idx].qtyComprar=Math.max(1,(einkaufItems[idx].qtyComprar||1)+delta);
  renderEinkauf();
}
function einkaufToggleRes(idx){
  einkaufItems[idx].reservado=!einkaufItems[idx].reservado;
  einkaufItems[idx].reservadoEm=einkaufItems[idx].reservado?new Date().toISOString():'';
  renderEinkauf();
}
function einkaufRemove(idx){
  einkaufItems.splice(idx,1);
  renderEinkauf();
}
function addEinkaufManual(){
  if(state.products.length===0){showToast('Produkte laden…','warn');return;}
  const name=prompt('Produktname (oder leer für Auswahl):');
  if(name===null)return;
  const prod=state.products.find(p=>p.name.toLowerCase().includes(name.toLowerCase()))||state.products[0];
  einkaufItems.push({productId:prod.id,productName:name||prod.name,cat:prod.cat,stockAtual:prod.stock,qtyComprar:5,reservado:false,reservadoEm:''});
  renderEinkauf();
}
async function saveEinkaufList(){
  showLoading('Wird gespeichert…');
  try{
    await api('saveEinkauf',{items:einkaufItems});
    hideLoading();
    showToast('Einkaufsliste gespeichert!');
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

let pendingPurchaseIdx=null;
function openConfirmPurchaseModal(idx){
  pendingPurchaseIdx=idx;
  const item=einkaufItems[idx];
  const prod=state.products.find(p=>p.id===item.productId);
  const cost=prod?(parseFloat(prod.cost)||0):0;
  const qty=item.qtyComprar||1;
  const suggested=(cost*qty).toFixed(2);
  document.getElementById('modal-confirm-purchase-title').textContent=`Einkauf bestätigen: ${item.productName}`;
  document.getElementById('modal-confirm-purchase-sub').textContent=`${qty}x à ${cost.toFixed(2)} Fr (Einkaufspreis)`;
  document.getElementById('input-confpur-valor').value=suggested;
  document.getElementById('input-confpur-data').value=new Date().toISOString().split('T')[0];
  document.getElementById('input-confpur-nota').value='';
  document.getElementById('modal-confirm-purchase').classList.remove('hidden');
}

async function saveConfirmPurchase(){
  if(pendingPurchaseIdx===null)return;
  const item=einkaufItems[pendingPurchaseIdx];
  const valor=parseFloat(document.getElementById('input-confpur-valor').value);
  const data=document.getElementById('input-confpur-data').value;
  const nota=document.getElementById('input-confpur-nota').value.trim();
  if(isNaN(valor)||valor<0){alert('Bitte einen gültigen Betrag eingeben.');return;}
  showLoading('Wird bestätigt…');
  try{
    const res=await api('confirmPurchase',{
      productId:item.productId, productName:item.productName,
      qty:item.qtyComprar, valor, data, nota,
      descricao:`${item.productName} (${item.qtyComprar}x)`
    });
    if(res.ok){
      // Atualiza stock local
      const prod=state.products.find(p=>p.id===item.productId);
      if(prod)prod.stock=res.novoStock;
      // Remove da lista local
      einkaufItems.splice(pendingPurchaseIdx,1);
      // Adiciona à lista de compras local (para a Kasse refletir já)
      state.compras.push({id:res.id,descricao:`${item.productName} (${item.qtyComprar}x)`,valor,data,mes:data.slice(0,7),nota,produtoId:item.productId,qty:item.qtyComprar});
      hideLoading();closeModal('modal-confirm-purchase');renderEinkauf();
      showToast(`${item.productName} gekauft, Lager aktualisiert!`);
    }
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
  pendingPurchaseIdx=null;
}

// ═══════════════════════════════════════════════════════
// KASSE
// ═══════════════════════════════════════════════════════
async function renderKasse(){
  const months=getMonths();
  const mSel=document.getElementById('kasse-month-filter');
  const cm=mSel.value||months[0];
  mSel.innerHTML=months.map(m=>`<option value="${m}"${m===cm?' selected':''}>${monthLabel(m)}</option>`).join('');
  document.getElementById('kasse-month-badge').textContent=monthLabel(cm);

  let kd;
  showLoading('Kasse wird geladen…');
  try{ kd=await api('getKasseData',{month:cm}); }
  catch(e){ hideLoading(); showToast('Fehler: '+e.message,'error'); return; }
  hideLoading();

  const totalRecebido=(kd.pagamentosMes||[]).reduce((s,p)=>s+parseFloat(p.valor||0),0);
  const totalGasto=(kd.comprasMes||[]).reduce((s,c)=>s+parseFloat(c.valor||0),0);
  const fundoAcumulado=parseFloat(kd.fundoAcumulado||0);
  const caixaLiquida=fundoAcumulado+totalRecebido-totalGasto;
  const valorStock=parseFloat(kd.valorStock||0);

  const cxClass=caixaLiquida>0?'plus':caixaLiquida<0?'minus':'neutral';
  const cxSign=caixaLiquida>0?'+':'';

  document.getElementById('kasse-result-box').innerHTML=`
    <div class="kasse-result ${cxClass}" style="margin-bottom:10px;">
      <div>
        <div class="kasse-result-label">Kassenstand (Bargeld)</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;">Fonds ${fundoAcumulado.toFixed(2)} + ${totalRecebido.toFixed(2)} erhalten − ${totalGasto.toFixed(2)} ausgegeben</div>
      </div>
      <div class="kasse-result-value ${cxClass}">${cxSign}${caixaLiquida.toFixed(2)} Fr</div>
    </div>
    <div class="kasse-result neutral" style="margin-bottom:20px;">
      <div>
        <div class="kasse-result-label">Lagerwert (Einkaufspreis)</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;">Wert des aktuellen Bestands, noch nicht verkauft</div>
      </div>
      <div class="kasse-result-value neutral">${valorStock.toFixed(2)} Fr</div>
    </div>`;

  document.getElementById('kasse-kpis').innerHTML=`
    <div class="kpi-card"><div class="kpi-label">Einnahmen</div><div class="kpi-value green">${totalRecebido.toFixed(2)} Fr</div><div class="kpi-sub">bezahlte Konsumationen</div></div>
    <div class="kpi-card"><div class="kpi-label">Ausgaben</div><div class="kpi-value red">${totalGasto.toFixed(2)} Fr</div><div class="kpi-sub">Einkäufe Stock</div></div>`;

  document.getElementById('kasse-payments-table').innerHTML=kd.pagamentosMes.length?kd.pagamentosMes.sort((a,b)=>new Date(b.data)-new Date(a.data)).map(p=>{
    const d=new Date(p.data);const dt=`${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}`;
    const methIcon={twint:'📱',bar:'💵',transfer:'🏦',andere:'💳'}[p.metodo]||'💳';
    return`<tr><td class="td-name">${p.pessoa}</td><td class="td-price">${parseFloat(p.valor).toFixed(2)} Fr</td><td class="td-muted">${methIcon} ${p.metodo}</td><td class="td-muted">${dt}</td></tr>`;
  }).join(''):`<tr><td colspan="4"><div class="empty-state"><p>Noch keine Zahlungen diesen Monat.</p></div></td></tr>`;

  document.getElementById('kasse-purchases-table').innerHTML=kd.comprasMes.length?kd.comprasMes.sort((a,b)=>new Date(b.data)-new Date(a.data)).map(c=>{
    const d=new Date(c.data);const dt=`${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}`;
    return`<tr><td class="td-name">${c.descricao}</td><td class="td-price">${parseFloat(c.valor).toFixed(2)} Fr</td><td class="td-muted">${dt}</td></tr>`;
  }).join(''):`<tr><td colspan="3"><div class="empty-state"><p>Noch keine Einkäufe diesen Monat.</p></div></td></tr>`;
}

function openFundoModal(){
  document.getElementById('input-fundo-valor').value='';
  document.getElementById('input-fundo-tipo').value='ajuste';
  document.getElementById('input-fundo-nota').value='';
  document.getElementById('modal-fundo').classList.remove('hidden');
}

async function saveFundo(){
  const valor=parseFloat(document.getElementById('input-fundo-valor').value);
  const tipo=document.getElementById('input-fundo-tipo').value;
  const nota=document.getElementById('input-fundo-nota').value.trim();
  if(isNaN(valor)||valor===0){alert('Bitte einen Betrag ungleich 0 eingeben (negativ für Entnahme).');return;}
  showLoading('Wird gespeichert…');
  try{
    const data=new Date().toISOString().split('T')[0];
    const res=await api('saveCaixaAjuste',{valor,tipo,data,nota});
    if(res.ok){hideLoading();closeModal('modal-fundo');renderKasse();showToast('Kassenfonds aktualisiert!');}
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

function openCompraModal(){
  document.getElementById('input-compra-desc').value='';
  document.getElementById('input-compra-valor').value='';
  document.getElementById('input-compra-data').value=new Date().toISOString().split('T')[0];
  document.getElementById('input-compra-nota').value='';
  document.getElementById('modal-compra').classList.remove('hidden');
}

async function saveCompra(){
  const desc=document.getElementById('input-compra-desc').value.trim();
  const valor=parseFloat(document.getElementById('input-compra-valor').value);
  const data=document.getElementById('input-compra-data').value;
  const nota=document.getElementById('input-compra-nota').value.trim();
  if(!desc||isNaN(valor)||valor<=0){alert('Bitte Beschreibung und Betrag ausfüllen.');return;}
  const mes=data.slice(0,7);
  showLoading('Wird gespeichert…');
  try{
    const res=await api('saveCompra',{descricao:desc,valor,data,mes,nota});
    if(res.ok){
      state.compras.push({id:res.id,descricao:desc,valor,data,mes,nota});
      hideLoading();closeModal('modal-compra');renderKasse();showToast('Einkauf gespeichert!');
    }
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

// ═══════════════════════════════════════════════════════
// ZAHLUNGEN
// ═══════════════════════════════════════════════════════
async function renderZahlungen(){
  const months=getMonths();
  const mSel=document.getElementById('zahl-month-filter');
  const cm=mSel.value||months[0];
  try{ await loadConsumosByMonth(cm); }catch(e){ return; }
  mSel.innerHTML=months.map(m=>`<option value="${m}"${m===cm?' selected':''}>${monthLabel(m)}</option>`).join('');
  document.getElementById('zahl-month-badge').textContent=monthLabel(cm);

  // Calcular o que cada pessoa deve neste mês
  const consumosMes=state.consumos.filter(r=>{
    const d=new Date(r.timestamp),ym=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    return ym===cm&&(r.estado||'activo')==='activo';
  });
  const devidoPorPessoa={};
  consumosMes.forEach(r=>{
    if(!devidoPorPessoa[r.person])devidoPorPessoa[r.person]=0;
    devidoPorPessoa[r.person]+=parseFloat(r.price)||0;
  });

  // Pagamentos já feitos neste mês por pessoa
  const pagMes=state.pagamentos.filter(p=>p.mes===cm);
  const pagoPorPessoa={};
  pagMes.forEach(p=>{
    if(!pagoPorPessoa[p.pessoa])pagoPorPessoa[p.pessoa]=0;
    pagoPorPessoa[p.pessoa]+=parseFloat(p.valor||0);
  });

  // Pessoas com consumo ou pagamento
  const pessoas=new Set([...Object.keys(devidoPorPessoa),...Object.keys(pagoPorPessoa)]);
  let totalDevido=0,totalPago=0;
  const cards=[];

  pessoas.forEach(nome=>{
    const devido=devidoPorPessoa[nome]||0;
    const pago=pagoPorPessoa[nome]||0;
    const saldo=Math.max(0,devido-pago);
    totalDevido+=devido;totalPago+=pago;
    const isPaid=saldo<=0.001;
    const lastPay=pagMes.filter(p=>p.pessoa===nome).sort((a,b)=>new Date(b.data)-new Date(a.data))[0];
    const lastPayStr=lastPay?` · ${new Date(lastPay.data).toLocaleDateString('de-CH')} via ${lastPay.metodo}`:'';
    cards.push(`<div class="payment-card${isPaid?' paid':saldo<devido?' partial':''}">
      <div class="payment-info">
        <div class="payment-name">${nome}</div>
        <div class="payment-detail">Konsumiert: ${devido.toFixed(2)} Fr · Bezahlt: ${pago.toFixed(2)} Fr${lastPayStr}</div>
      </div>
      <div class="payment-amount">
        <div class="payment-due${isPaid?' zero':''}">${isPaid?'✓ Bezahlt':(saldo.toFixed(2)+' Fr')}</div>
        ${!isPaid?`<div class="payment-paid-label">offen</div>`:''}
      </div>
      ${!isPaid?`<button class="pay-btn" data-on-click="openZahlungModal('${nome}','${cm}',${saldo.toFixed(2)})">Als bezahlt markieren</button>`
               :`<button class="pay-btn paid-btn" data-on-click="openZahlungModal('${nome}','${cm}',0)" title="Zahlung entfernen">✓</button>`}
    </div>`);
  });

  const totalAusstehend=Math.max(0,totalDevido-totalPago);
  document.getElementById('zahl-kpi-pending').textContent=totalAusstehend.toFixed(2)+' Fr';
  document.getElementById('zahl-kpi-received').textContent=totalPago.toFixed(2)+' Fr';
  document.getElementById('zahl-kpi-total').textContent=totalDevido.toFixed(2)+' Fr';
  document.getElementById('zahlungen-list').innerHTML=cards.length?cards.join(''):`<div class="empty-state"><div class="es-icon">📭</div><p>Keine Konsumationen diesen Monat.</p></div>`;
}

function openZahlungModal(pessoa,mes,saldo){
  pendingZahlungPerson=pessoa;
  pendingZahlungMonth=mes;
  document.getElementById('modal-zahlung-title').textContent=`Zahlung: ${pessoa}`;
  document.getElementById('modal-zahlung-sub').textContent=`${monthLabel(mes)} · Offen: ${parseFloat(saldo).toFixed(2)} Fr`;
  document.getElementById('input-zahl-valor').value=parseFloat(saldo).toFixed(2);
  document.getElementById('input-zahl-methode').value='twint';
  document.getElementById('input-zahl-nota').value='';
  document.getElementById('modal-zahlung').classList.remove('hidden');
}

async function saveZahlung(){
  const valor=parseFloat(document.getElementById('input-zahl-valor').value);
  const metodo=document.getElementById('input-zahl-methode').value;
  const nota=document.getElementById('input-zahl-nota').value.trim();
  if(isNaN(valor)||valor<=0){alert('Bitte einen gültigen Betrag eingeben.');return;}
  const data=new Date().toISOString().split('T')[0];
  showLoading('Wird gespeichert…');
  try{
    const res=await api('savePagamento',{pessoa:pendingZahlungPerson,mes:pendingZahlungMonth,valor,metodo,data,nota});
    if(res.ok){
      state.pagamentos.push({id:res.id,pessoa:pendingZahlungPerson,mes:pendingZahlungMonth,valor,metodo,data,nota});
      hideLoading();closeModal('modal-zahlung');renderZahlungen();renderKasse();
      showToast(`${pendingZahlungPerson}: ${valor.toFixed(2)} Fr bestätigt ✓`);
    }
  }catch(e){hideLoading();showToast('Fehler: '+e.message,'error');}
}

// ═══════════════════════════════════════════════════════
// MODAL / TOAST
// ═══════════════════════════════════════════════════════
function closeModal(id){document.getElementById(id).classList.add('hidden');}
document.querySelectorAll('.modal-overlay').forEach(o=>o.addEventListener('click',function(e){if(e.target===this)this.classList.add('hidden');}));
function showToast(msg,type){
  const t=document.getElementById('toast');t.textContent=msg;
  t.style.background=type==='error'?'var(--red)':type==='warn'?'var(--orange)':'var(--green)';
  t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3000);
}
