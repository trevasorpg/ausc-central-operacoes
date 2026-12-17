"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export function LoginForm() {
  const [mode,setMode] = useState<"operator"|"admin">("operator");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const router = useRouter();

  async function submit(e:FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    if(!supabase) { setMessage("Configure primeiro as credenciais do Supabase."); setBusy(false); return; }
    if(mode === "operator") {
      const response = await fetch("/api/operator-login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
      const result = await response.json();
      if(!response.ok) { setMessage(result.error || "Falha no acesso."); setBusy(false); return; }
      const {error} = await supabase.auth.setSession(result.session);
      if(error) { setMessage(error.message); setBusy(false); return; }
      router.push("/mapa");
    } else {
      const {data,error} = await supabase.auth.signInWithPassword({email,password});
      if(error || !data.user) { setMessage(error?.message || "Acesso negado."); setBusy(false); return; }
      const { data: role, error: roleError } = await supabase.rpc("current_user_role");

if(roleError || role !== "admin") {
  console.error("Erro na autorização:", roleError);
  console.error("Função retornou:", role);

  await supabase.auth.signOut();
  setMessage(
    roleError
      ? "Erro ao verificar autorização: " + roleError.message
      : "Acesso negado. Função detectada: " + String(role)
  );

  setBusy(false);
  return;
}
      router.push("/admin");
    }
    setBusy(false);
  }

  return <form className="login-card login-form" onSubmit={submit}>
    <div className="login-tabs">
      <button type="button" className={mode==="operator"?"chosen":""} onClick={()=>{setMode("operator");setMessage("");}}>OPERADOR</button>
      <button type="button" className={mode==="admin"?"chosen":""} onClick={()=>{setMode("admin");setMessage("");}}>ADMINISTRADOR</button>
    </div>
    {mode==="admin" && <label>E-MAIL INSTITUCIONAL<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label>}
    <label>{mode==="operator"?"SENHA DE ACESSO COMPARTILHADA":"SENHA ADMINISTRATIVA"}<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
    <button className="primary-action" disabled={busy}>{busy?"AUTENTICANDO...":"AUTENTICAR"}</button>
    {message && <p className="login-error" role="alert">{message}</p>}
    <span>AUTHORIZED PERSONNEL ONLY · ACCESS ATTEMPTS MAY BE LOGGED</span>
  </form>;
}
