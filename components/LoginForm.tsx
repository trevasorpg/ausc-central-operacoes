
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const STORAGE_EMAIL = "ausc_saved_admin_email";
const STORAGE_ADMIN_PASSWORD = "ausc_saved_admin_password";
const STORAGE_OPERATOR_PASSWORD = "ausc_saved_operator_password";

export function LoginForm() {
  const [mode, setMode] = useState<"operator" | "admin">("operator");

  const [email, setEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [operatorPassword, setOperatorPassword] = useState("");

  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [storageLoaded, setStorageLoaded] = useState(false);

  const router = useRouter();

  // Recupera as credenciais e verifica se já existe uma sessão válida.
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        setEmail(localStorage.getItem(STORAGE_EMAIL) || "");
        setAdminPassword(
          localStorage.getItem(STORAGE_ADMIN_PASSWORD) || ""
        );
        setOperatorPassword(
          localStorage.getItem(STORAGE_OPERATOR_PASSWORD) || ""
        );
      } catch (error) {
        console.error("Erro ao recuperar credenciais:", error);
      }

      if (!supabase) {
        if (!cancelled) setStorageLoaded(true);
        return;
      }

      try {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !sessionData.session) {
          if (!cancelled) setStorageLoaded(true);
          return;
        }

        // Confirma que a sessão ainda é válida.
        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          if (!cancelled) setStorageLoaded(true);
          return;
        }

        // Identifica se a sessão pertence a um administrador ou operador.
        const { data: role, error: roleError } =
          await supabase.rpc("current_user_role");

        if (cancelled) return;

        if (!roleError && role === "admin") {
          router.replace("/admin");
          return;
        }

        if (!roleError && role === "operator") {
          router.replace("/mapa");
          return;
        }

        setStorageLoaded(true);
      } catch (error) {
        console.error("Erro ao verificar sessão:", error);

        if (!cancelled) {
          setStorageLoaded(true);
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();

    setBusy(true);
    setMessage("");

    if (!supabase) {
      setMessage("Configure primeiro as credenciais do Supabase.");
      setBusy(false);
      return;
    }

    try {
      if (mode === "operator") {
        const response = await fetch("/api/operator-login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            password: operatorPassword,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setMessage(result.error || "Falha no acesso.");
          setBusy(false);
          return;
        }

        const { error } = await supabase.auth.setSession(
          result.session
        );

        if (error) {
          setMessage(error.message);
          setBusy(false);
          return;
        }

        localStorage.setItem(
          STORAGE_OPERATOR_PASSWORD,
          operatorPassword
        );

        router.replace("/mapa");
      } else {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email,
            password: adminPassword,
          });

        if (error || !data.user) {
          setMessage(error?.message || "Acesso negado.");
          setBusy(false);
          return;
        }

        const {
          data: role,
          error: roleError,
        } = await supabase.rpc("current_user_role");

        if (roleError || role !== "admin") {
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

        localStorage.setItem(STORAGE_EMAIL, email);
        localStorage.setItem(
          STORAGE_ADMIN_PASSWORD,
          adminPassword
        );

        router.replace("/admin");
      }
    } catch (error) {
      console.error("Erro durante autenticação:", error);

      setMessage(
        "Não foi possível concluir a autenticação. Tente novamente."
      );

      setBusy(false);
    }
  }

  if (!storageLoaded) {
    return (
      <div className="login-card login-form">
        <p>VERIFICANDO AUTENTICAÇÃO...</p>
      </div>
    );
  }

  return (
    <form className="login-card login-form" onSubmit={submit}>
      <div className="login-tabs">
        <button
          type="button"
          className={mode === "operator" ? "chosen" : ""}
          onClick={() => {
            setMode("operator");
            setMessage("");
          }}
        >
          OPERADOR
        </button>

        <button
          type="button"
          className={mode === "admin" ? "chosen" : ""}
          onClick={() => {
            setMode("admin");
            setMessage("");
          }}
        >
          ADMINISTRADOR
        </button>
      </div>

      {mode === "admin" && (
        <label>
          E-MAIL INSTITUCIONAL

          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
      )}

      <label>
        {mode === "operator"
          ? "SENHA DE ACESSO COMPARTILHADA"
          : "SENHA ADMINISTRATIVA"}

        <input
          type="password"
          autoComplete="current-password"
          value={
            mode === "operator"
              ? operatorPassword
              : adminPassword
          }
          onChange={(e) => {
            if (mode === "operator") {
              setOperatorPassword(e.target.value);
            } else {
              setAdminPassword(e.target.value);
            }
          }}
          required
        />
      </label>

      <button
        className="primary-action"
        disabled={busy}
      >
        {busy ? "AUTENTICANDO..." : "AUTENTICAR"}
      </button>

      {message && (
        <p className="login-error" role="alert">
          {message}
        </p>
      )}

      <span>
        AUTHORIZED PERSONNEL ONLY · ACCESS ATTEMPTS MAY BE LOGGED
      </span>
    </form>
  );
}
