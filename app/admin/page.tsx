"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminPage() {
  const router=useRouter();
  const [ready,setReady]=useState(false);
  const [deaths,setDeaths]=useState("0");
  const [notice,setNotice]=useState("");
  const [incidents,setIncidents]=useState<any[]>([]);
  const [selected,setSelected]=useState("");
  const [lat,setLat]=useState("");
  const [lon,setLon]=useState("");

  useEffect(()=>{
    if(!supabase) { setNotice("Supabase ainda não configurado."); return; }
    const client = supabase!;
    client.auth.getUser().then(async ({data})=>{
      if(!data.user){router.replace("/login");return;}
      const {data:profile}=await client.from("profiles").select("role").eq("id",data.user.id).single();
      if(profile?.role!=="admin"){router.replace("/mapa");return;}
      setReady(true);
      const {data:op}=await client.from("operation_state").select("current_deaths").eq("id",1).single();
      if(op)setDeaths(String(op.current_deaths));
      const {data:rows}=await client.from("incidents").select("id,code,name,latitude,longitude").order("code");
      setIncidents(rows||[]);
    });
  },[router]);

  async function saveDeaths(){
    if(!supabase)return;
    const n=Number(deaths);
    if(!Number.isInteger(n)||n<0||n>100){setNotice("Informe um número inteiro entre 0 e 100.");return;}
    const {data:userData}=await supabase!.auth.getUser();
    const {error}=await supabase!.from("operation_state").update({current_deaths:n,updated_at:new Date().toISOString(),updated_by:userData.user?.id}).eq("id",1);
    setNotice(error?"Falha ao salvar: "+error.message:"Contador atualizado para todos os operadores.");
    if(!error) await supabase!.from("admin_audit_log").insert({actor_id:userData.user?.id,action:"UPDATE_DEATH_COUNTER",entity_type:"operation_state",entity_id:"1",after_data:{current_deaths:n}});
  }
  async function savePosition(){
    if(!supabase||!selected)return;
    const latitude=Number(lat),longitude=Number(lon);
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < 24||latitude>50||longitude < -125||longitude>-66){setNotice("Coordenadas fora da área continental dos EUA.");return;}
    const row=incidents.find(i=>i.id===selected);
    const {data:userData}=await supabase!.auth.getUser();
    const {error}=await supabase!.from("incidents").update({latitude,longitude,updated_at:new Date().toISOString()}).eq("id",selected);
    if(!error) {
      await supabase!.from("incident_movements").insert({incident_id:selected,latitude,longitude,recorded_by:userData.user?.id,note:"Movimentação administrativa"});
      await supabase!.from("admin_audit_log").insert({actor_id:userData.user?.id,action:"MOVE_INCIDENT",entity_type:"incident",entity_id:selected,before_data:{latitude:row?.latitude,longitude:row?.longitude},after_data:{latitude,longitude}});
      setIncidents(old=>old.map(i=>i.id===selected?{...i,latitude,longitude}:i));
      setNotice("Posição salva e histórico registrado.");
    } else setNotice("Falha ao salvar: "+error.message);
  }
  if(!ready)return <section className="content-page"><div className="eyebrow">ADMINISTRATIVE CONSOLE</div><h1>PAINEL ADMINISTRATIVO</h1><p className="lead">{notice||"VERIFICANDO CREDENCIAIS..."}</p></section>;
  return <section className="content-page"><div className="eyebrow">COMMAND & CONTROL / ADMIN ONLY</div><h1>PAINEL ADMINISTRATIVO</h1><p className="lead">ALTERAÇÕES REGISTRADAS · PERMISSÃO DE MESTRE</p>
    <div className="admin-grid">
      <article className="admin-card"><h2>CONTADOR GLOBAL DE MORTES</h2><p>Valor compartilhado entre todos os operadores. Limite: 100.</p><input type="number" min="0" max="100" value={deaths} onChange={e=>setDeaths(e.target.value)}/><button className="primary-action" onClick={saveDeaths}>SALVAR CONTADOR</button></article>
      <article className="admin-card"><h2>MOVIMENTAÇÃO DE INCIDENTES</h2><p>Atualize a posição por coordenadas geográficas. A movimentação será sincronizada e registrada.</p><select value={selected} onChange={e=>{setSelected(e.target.value);const i=incidents.find(x=>x.id===e.target.value);if(i){setLat(String(i.latitude));setLon(String(i.longitude));}}}><option value="">Selecione um incidente</option>{incidents.map(i=><option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}</select><div className="coordinate-row"><label>LATITUDE<input value={lat} onChange={e=>setLat(e.target.value)} placeholder="39.5"/></label><label>LONGITUDE<input value={lon} onChange={e=>setLon(e.target.value)} placeholder="-98.35"/></label></div><button className="primary-action" onClick={savePosition} disabled={!selected}>SALVAR POSIÇÃO</button></article>
    </div>{notice&&<p className="admin-notice">{notice}</p>}
  </section>;
}
