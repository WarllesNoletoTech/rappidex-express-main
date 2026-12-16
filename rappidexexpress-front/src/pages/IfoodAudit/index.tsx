import { useContext, useEffect, useState } from 'react';
import { DeliveryContext } from '../../context/DeliveryContext';
import api from '../../services/api';
import './styles.css';
import { formatIfoodHistoryDateTime } from '../../shared/utils/ifoodHistory';
type Company={id:string;name:string;released:number;used:number;available:number;consistent:boolean;active:boolean;enabled:boolean};
type Row={id:string;orderId:string;displayId:string;status:string;externalStatus:string;action:string;issues:string[];charge:number|null;payout:number|null;consumed:boolean;refunded:boolean;localConfirmation?:boolean;manualFinished:boolean};
type Audit={company:Company;rows:Row[];markerIssues:{orderId:string;issues:string[]}[];totals:{completed:number;charge:number;payout:number;excluded:number};incomplete:boolean;hasMore:boolean;generatedAt:string};
type Ledger={id:string;orderId?:string;operation:string;amount:number;released:number;used:number;available:number;createdAt:string};
type Pending={eventId:string;orderId:string;merchantId:string;code:string;processedAt:string;pending:boolean;acknowledged:boolean;importUnresolved:boolean};
const brl=(v:number|null)=>v===null?'Pendente':v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=(v:string)=>new Date(v).toLocaleString('pt-BR');
const ledgerDate=(v:string)=>{const t=formatIfoodHistoryDateTime(v);return `${t.date} ${t.time}`;};
export function IfoodAudit(){
  const {token,permission}=useContext(DeliveryContext);
  const [companies,setCompanies]=useState<Company[]>([]),[companyPage,setCompanyPage]=useState(1),[moreCompanies,setMoreCompanies]=useState(false);
  const [selected,setSelected]=useState(''),[tab,setTab]=useState<'orders'|'credits'|'events'>('orders'),[mode,setMode]=useState('all'),[page,setPage]=useState(1),[refresh,setRefresh]=useState(0);
  const [audit,setAudit]=useState<Audit|null>(null),[ledger,setLedger]=useState<Ledger[]>([]),[events,setEvents]=useState<Pending[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[companyError,setCompanyError]=useState('');
  useEffect(()=>{
    if(permission!=='superadmin'||!token)return;
    let active=true;setCompanyError('');
    api.get('/ifood/audit/companies',{params:{page:companyPage},headers:{Authorization:`Bearer ${token}`}}).then(({data})=>{
      if(!active)return;setCompanies(data.companies);setMoreCompanies(data.hasMore);
      setSelected(old=>data.companies.some((c:Company)=>c.id===old)?old:(data.companies[0]?.id||''));
    }).catch(()=>{if(active){setCompanies([]);setSelected('');setMoreCompanies(false);setCompanyError('Não foi possível carregar as empresas.');}});
    return()=>{active=false;};
  },[token,permission,companyPage,refresh]);
  useEffect(()=>{
    setAudit(null);setLedger([]);setEvents([]);setMore(false);setError('');
    if(permission!=='superadmin'||!token||(tab!=='events'&&!selected)){setBusy(false);return;}
    let active=true;setBusy(true);
    const url=tab==='events'?'/ifood/audit/pending-events':`/ifood/audit/company/${encodeURIComponent(selected)}${tab==='credits'?'/credits':''}`;
    api.get(url,{params:{page,...(tab==='orders'?{mode}:{})},headers:{Authorization:`Bearer ${token}`}}).then(({data})=>{
      if(!active)return;setMore(data.hasMore);
      if(tab==='orders')setAudit(data);else if(tab==='credits')setLedger(data.rows);else setEvents(data.events);
    }).catch(()=>{if(active)setError('Falha na consulta. Nenhum resultado foi confirmado.');}).finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[token,permission,selected,tab,mode,page,refresh]);
  if(permission!=='superadmin')return null;
  const selectedCompany=companies.find(c=>c.id===selected);
  const balance=audit?.company||selectedCompany;
  return <main className="ifood-audit">
    <header><div><h1>Conciliação iFood</h1><p>Auditoria de entregas, eventos e créditos. Somente leitura.</p></div><button onClick={()=>setRefresh(v=>v+1)} disabled={busy}>Atualizar</button></header>
    <div className="audit-tabs">{(['orders','credits','events'] as const).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setPage(1);}}>{t==='orders'?'Entregas':t==='credits'?'Créditos':'Eventos pendentes (global)'}</button>)}</div>
    {tab!=='events'&&<><div className="audit-controls"><label>Empresa<select value={selected} onChange={e=>{setSelected(e.target.value);setPage(1);}}><option value="">Selecione</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}{!c.active?' (inativa)':''}</option>)}</select></label><button disabled={companyPage===1} onClick={()=>{setCompanyPage(p=>p-1);setPage(1);}}>Empresas anteriores</button><button disabled={!moreCompanies} onClick={()=>{setCompanyPage(p=>p+1);setPage(1);}}>Mais empresas</button>{tab==='orders'&&<label>Filtro<select value={mode} onChange={e=>{setMode(e.target.value);setPage(1);}}><option value="all">Todas as entregas iFood</option><option value="pending">Pendências e divergências de status</option></select></label>}</div>
    {companyError&&<p role="alert">{companyError}</p>}
    {balance&&<><section className="audit-metrics"><article>Créditos liberados<strong>{balance.released}</strong></article><article>Consumidos (líquidos)<strong>{balance.used}</strong></article><article>Disponíveis<strong>{balance.available}</strong></article><article>Saldo contábil<strong className={balance.consistent?'audit-ok':'audit-warning'}>{balance.consistent?'Consistente':'Conferir'}</strong></article></section><p className="audit-note">Consistência do saldo verifica liberados = usados + disponíveis; não comprova toda a escrituração histórica.</p></> }</>}
    {busy&&<p role="status">Consultando registros...</p>}{error&&<p role="alert">{error}</p>}
    {audit&&!busy&&<><p className="audit-note">Posição consultada: {date(audit.generatedAt)}. Divergências são alertas para conferência, não autorizações de ajuste.</p>{audit.incomplete?<p role="alert">Limite de registros relacionados excedido. Auditoria desta página incompleta; nenhum total é conclusivo.</p>:<>
    <section className="audit-metrics"><article>Concluídas com tarifa válida (página)<strong>{audit.totals.completed}</strong></article><article>Taxa integral (página)<strong>{brl(audit.totals.charge)}</strong></article><article>Repasse (página)<strong>{brl(audit.totals.payout)}</strong></article><article>Concluídas excluídas por tarifa<strong>{audit.totals.excluded}</strong></article></section>
    <div className="audit-scroll"><table><thead><tr><th>Pedido</th><th>Status Rappidex / iFood</th><th>Crédito</th><th>Taxa / repasse</th><th>Conferência</th></tr></thead><tbody>{audit.rows.map(r=><tr key={r.id}><td>{r.displayId}<small>{r.orderId}</small></td><td>{r.status}<small>{r.externalStatus||'Sem status externo'} {r.action}</small></td><td>{r.consumed?'Consumido':'Não localizado'}{r.refunded?' / Estornado':''}</td><td>{brl(r.charge)}<small>{brl(r.payout)}</small></td><td>{r.issues.length?<ul>{r.issues.map(i=><li key={i}>{i}</li>)}</ul>:<span className="audit-ok">Sem alerta nesta análise</span>}{r.localConfirmation&&<small>Entrega confirmada pelo motoboy após conclusão no iFood, sem validação de código.</small>}{r.manualFinished&&<small>Finalização manual</small>}</td></tr>)}</tbody></table>{!audit.rows.length&&<p>Nenhuma entrega nesta página.</p>}</div>
    <h2>Marcadores de crédito — página {page}</h2><p className="audit-note">A paginação dos marcadores é independente das entregas. Estornos sem entrega podem ser legítimos; registros são apenas sinais de conferência.</p>{audit.markerIssues.map(m=><article className="audit-issue" key={m.orderId}><strong>{m.orderId}</strong><ul>{m.issues.map(i=><li key={i}>{i}</li>)}</ul></article>)}{!audit.markerIssues.length&&<p>Nenhum alerta nos marcadores desta página.</p>}</>}</>}
    {tab==='credits'&&!busy&&!error&&<div className="audit-scroll"><table><thead><tr><th>Data registrada</th><th>Operação</th><th>Pedido</th><th>Quantidade</th><th>Saldo após (lib./us./disp.)</th></tr></thead><tbody>{ledger.map(r=><tr key={r.id}><td>{ledgerDate(r.createdAt)}</td><td>{({ADD:'Adição',REMOVE:'Remoção',CONSUME:'Consumo',REFUND:'Estorno'} as Record<string,string>)[r.operation]||r.operation}</td><td>{r.orderId||'—'}</td><td>{r.amount}</td><td>{r.released} / {r.used} / {r.available}</td></tr>)}</tbody></table>{!ledger.length&&<p>Nenhum lançamento nesta página.</p>}</div>}
    {tab==='events'&&!busy&&!error&&<div className="audit-scroll"><table><thead><tr><th>Recebido em</th><th>Pedido / merchant</th><th>Evento</th><th>Processamento</th></tr></thead><tbody>{events.map(e=><tr key={e.eventId}><td>{date(e.processedAt)}</td><td>{e.orderId}<small>{e.merchantId}</small></td><td>{e.code}<small>{e.eventId}</small></td><td>{e.pending?'Pendente':'Processado'} / {e.acknowledged?'ACK':'Sem ACK'}{e.importUnresolved&&<small>Importação não resolvida</small>}</td></tr>)}</tbody></table>{!events.length&&<p>Nenhum evento pendente nesta página.</p>}</div>}
    <footer><button disabled={busy||page===1} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page}</span><button disabled={busy||!more} onClick={()=>setPage(p=>p+1)}>Próxima</button></footer>
  </main>;
}
