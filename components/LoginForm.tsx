
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const STORAGE_EMAIL = "ausc_saved_admin_email";
const STORAGE_OPERATOR_PASSWORD = "ausc_saved_operator_password";

export function LoginForm() {
  const [mode, setMode] = useState<"operator" | "admin">("operator");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [storageLoaded, setStorageLoaded] = useState(false);

  const router = useRouter();

  // Recupera os dados salvos neste dispositivo.
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(STORAGE_EMAIL);
      const savedOperatorPassword = localStorage.getItem(
        STORAGE_OPERATOR_PASSWORD
      );

      if (savedEmail) {
        setEmail(savedEmail);
      }

      if (savedOperatorPassword) {
        setPassword(savedOperatorPassword);
      }
    } catch (error) {
      console.error("Não foi possível recuperar os dados salvos:", error);
    }

    setStorageLoaded(true);
  }, []);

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
          body: JSON.stringify({ password }),
        });

        const result = await response.json();

        if (!response.ok) {
          setMessage(result.error || "Falha no acesso.");
          setBusy(false);
          return;
        }

        const { error } = await supabase.auth.setSession(result.session);

        if (error) {
          setMessage(error.message);
          setBusy(false);
          return;
        }

        // Salva a senha compartilhada após autenticação bem-sucedida.
        try {
          localStorage.setItem(STORAGE_OPERATOR_PASSWORD, password);
        } catch (storageError) {
          console.error("Não foi possível salvar a senha:", storageError);
        }

        router.push("/mapa");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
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

        // Salva somente o e-mail administrativo.
        try {
          localStorage.setItem(STORAGE_EMAIL, email);
        } catch (storageError) {
          console.error("Não foi possível salvar o e-mail:", storageError);
        }

        router.push("/admin");
      }
    } catch (error) {
      console.error("Erro durante a autenticação:", error);
      setMessage("Não foi possível concluir a autenticação. Tente novamente.");
    }

    setBusy(false);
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>

      <button className="primary-action" disabled={busy || !storageLoaded}>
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
