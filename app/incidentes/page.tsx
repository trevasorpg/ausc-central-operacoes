export default function IncidentesPage() {
  return <section className="content-page"><div className="eyebrow">INTELLIGENCE DATABASE / CLASSIFIED</div><h1>ARQUIVOS DE INCIDENTES</h1><p className="lead">REGISTROS RESTRITOS — QUATRO DOSSIÊS PREPARADOS PARA RECEBER DOCUMENTAÇÃO OFICIAL.</p>
    <div className="dossier-grid">{["INC-01","INC-02","INC-03","INC-04"].map((code,i)=><article className="dossier" key={code}><div className="dossier-top"><span>CASE FILE / {code}</span><span>TOP SECRET</span></div><div className="dossier-photo">FOTOGRAFIA<br/>NÃO FORNECIDA</div><h2>{code}</h2><p>DOCUMENTAÇÃO PENDENTE DE INSERÇÃO PELO MESTRE.</p><div className="dossier-bottom">STATUS: AGUARDANDO ARQUIVO</div></article>)}</div>
  </section>;
}
