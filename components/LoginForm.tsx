
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const STORAGE_EMAIL = "ausc_saved_admin_email";
const STORAGE_ADMIN_PASSWORD = "ausc_saved_admin_password";
const STORAGE_OPERATOR_PASSWORD = "ausc_saved_operator_password";
const STORAGE_AGENT_FIRST_ACCESS = "ausc_agent_first_access_complete";

const loadingSteps = [
  { progress: 11, message: "ESTABELECENDO CONEXÃO SEGURA..." },
  { progress: 25, message: "VALIDANDO CREDENCIAIS DE ACESSO..." },
  { progress: 42, message: "VERIFICANDO AUTORIZAÇÃO INSTITUCIONAL..." },
  { progress: 58, message: "SINCRONIZANDO COM A REDE AUSC..." },
  { progress: 76, message: "VALIDANDO IDENTIDADE DO AGENTE..." },
  { progress: 91, message: "LIBERANDO PROTOCOLOS OPERACIONAIS..." },
  { progress: 100, message: "ACESSO AUTORIZADO." }
];

const loadingDelays = [500, 1800, 3100, 4400, 5700, 7200, 8500];

export function LoginForm() {
  const [mode, setMode] = useState<"operator" | "admin">("operator");

  const [email, setEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [operatorPassword, setOperatorPassword] = useState("");

  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [storageLoaded, setStorageLoaded] = useState(false);

  const [agentLoading, setAgentLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState(
    loadingSteps[0].message
  );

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

        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          if (!cancelled) setStorageLoaded(true);
          return;
        }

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

  // Executa o carregamento rápido em etapas, com saltos de porcentagem.
  useEffect(() => {
    if (!agentLoading) return;

    const timers: ReturnType<typeof setTimeout>[] = [];

    loadingSteps.forEach((step, index) => {
      const timer = setTimeout(() => {
        setProgress(step.progress);
        setLoadingMessage(step.message);

        if (index === loadingSteps.length - 1) {
          try {
            localStorage.setItem(
              STORAGE_AGENT_FIRST_ACCESS,
              "true"
            );
          } catch (error) {
            console.error(
              "Não foi possível salvar a confirmação do agente:",
              error
            );
          }

          setTimeout(() => {
            setAgentLoading(false);
            router.replace("/mapa");
            router.refresh();
          }, 350);
        }
      }, loadingDelays[index]);

      timers.push(timer);
    });

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [agentLoading, router]);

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
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            password: operatorPassword
          })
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

        const firstAccessCompleted =
          localStorage.getItem(STORAGE_AGENT_FIRST_ACCESS) === "true";

        if (!firstAccessCompleted) {
          setProgress(0);
          setLoadingMessage(loadingSteps[0].message);
          setAgentLoading(true);
          setBusy(false);
          return;
        }

        router.replace("/mapa");
        router.refresh();
      } else {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email,
            password: adminPassword
          });

        if (error || !data.user) {
          setMessage(error?.message || "Acesso negado.");
          setBusy(false);
          return;
        }

        const {
          data: role,
          error: roleError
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
        router.refresh();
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

  // Tela de confirmação do primeiro acesso do Agente.
  if (agentLoading) {
    return (
      <div className="agent-loading-screen">
        <div className="agent-loading-content">
          <div className="agent-loading-header">
            <span className="agent-loading-indicator" />
            AUSC // SECURE ACCESS PROTOCOL
          </div>

          <div className="agent-loading-classification">
            CLASSIFIED SYSTEM — LEVEL 04
          </div>

          <div className="agent-loading-circle">
            <div className="agent-loading-segments">
              {Array.from({ length: 48 }, (_, index) => {
                const activeSegments = Math.ceil(
                  (progress / 100) * 48
                );

                return (
                  <span
                    key={index}
                    className={
                      index < activeSegments
                        ? "agent-segment active"
                        : "agent-segment"
                    }
                    style={{
                      transform: `rotate(${index * 7.5}deg) translateY(-76px)`
                    }}
                  />
                );
              })}
            </div>

            <div className="agent-loading-center">
              <strong>{progress}%</strong>
              <span>VERIFICAÇÃO</span>
            </div>
          </div>

          <h2>VALIDANDO IDENTIDADE</h2>

          <p className="agent-loading-message">
            {loadingMessage}
          </p>

          <div className="agent-progress-container">
            <div className="agent-progress-track">
              <div
                className="agent-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="agent-progress-labels">
              <span>PROTOCOLO DE AUTENTICAÇÃO</span>
              <span>{progress}%</span>
            </div>
          </div>

          <div className="agent-loading-terminal">
            <p>
              <span>[OK]</span> CONEXÃO COM SERVIDOR AUSC ESTABELECIDA
            </p>
            <p>
              <span>[OK]</span> CREDENCIAIS RECEBIDAS
            </p>
            <p>
              <span>[{progress >= 42 ? "OK" : "..."}]</span>{" "}
              AUTORIZAÇÃO INSTITUCIONAL
            </p>
            <p>
              <span>[{progress >= 76 ? "OK" : "..."}]</span>{" "}
              LIBERAÇÃO DE ACESSO OPERACIONAL
            </p>
          </div>

          <div className="agent-loading-footer">
            NÃO INTERROMPA O PROCESSO DE AUTENTICAÇÃO
          </div>
        </div>

        <style jsx>{`
          .agent-loading-screen {
            min-height: 620px;
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 35px 18px;
            background:
              radial-gradient(
                ellipse at center,
                rgba(38, 48, 43, 0.35),
                transparent 65%
              ),
              #0b0e0d;
            color: #deded5;
            font-family: monospace;
            box-sizing: border-box;
          }

          .agent-loading-content {
            width: 100%;
            max-width: 540px;
            text-align: center;
          }

          .agent-loading-header {
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 10px;
            color: #b8b9a8;
            font-size: 12px;
            letter-spacing: 2px;
            margin-bottom: 18px;
          }

          .agent-loading-indicator {
            width: 8px;
            height: 8px;
            background: #c8a45e;
            border-radius: 50%;
            box-shadow: 0 0 10px #c8a45e;
            animation: blink 1.2s infinite;
          }

          .agent-loading-classification {
            color: #8e7650;
            font-size: 10px;
            letter-spacing: 3px;
            margin-bottom: 42px;
          }

          .agent-loading-circle {
            width: 190px;
            height: 190px;
            position: relative;
            margin: 0 auto 38px;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .agent-loading-segments {
            position: absolute;
            width: 190px;
            height: 190px;
            animation: rotate 12s linear infinite;
          }

          .agent-segment {
            position: absolute;
            width: 4px;
            height: 13px;
            top: 50%;
            left: 50%;
            margin-left: -2px;
            margin-top: -6px;
            border-radius: 2px;
            background: #333a35;
            opacity: 0.55;
            transition:
              background 0.25s ease,
              opacity 0.25s ease,
              box-shadow 0.25s ease;
          }

          .agent-segment.active {
            background: #c8a45e;
            opacity: 1;
            box-shadow: 0 0 8px rgba(200, 164, 94, 0.65);
          }

          .agent-loading-center {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 7px;
          }

          .agent-loading-center strong {
            font-size: 35px;
            font-weight: 400;
            color: #e2c58c;
          }

          .agent-loading-center span {
            font-size: 9px;
            letter-spacing: 2px;
            color: #92978d;
          }

          .agent-loading-content h2 {
            color: #e1d9c8;
            font-size: 18px;
            letter-spacing: 3px;
            margin: 0 0 12px;
          }

          .agent-loading-message {
            min-height: 18px;
            font-size: 11px;
            letter-spacing: 1.2px;
            color: #b5a27d;
          }

          .agent-progress-container {
            margin-top: 28px;
            text-align: left;
          }

          .agent-progress-track {
            width: 100%;
            height: 5px;
            background: #292e2b;
            overflow: hidden;
          }

          .agent-progress-fill {
            height: 100%;
            background: #c8a45e;
            box-shadow: 0 0 12px rgba(200, 164, 94, 0.6);
            transition: width 0.25s ease;
          }

          .agent-progress-labels {
            display: flex;
            justify-content: space-between;
            margin-top: 9px;
            color: #777e75;
            font-size: 9px;
            letter-spacing: 1px;
          }

          .agent-loading-terminal {
            margin-top: 32px;
            padding: 15px;
            background: rgba(255, 255, 255, 0.025);
            border: 1px solid #292e2b;
            text-align: left;
          }

          .agent-loading-terminal p {
            color: #858d83;
            font-size: 10px;
            letter-spacing: 0.5px;
            margin: 7px 0;
          }

          .agent-loading-terminal span {
            color: #c8a45e;
            margin-right: 8px;
          }

          .agent-loading-footer {
            margin-top: 30px;
            color: #665e4c;
            font-size: 9px;
            letter-spacing: 2px;
          }

          @keyframes rotate {
            to {
              transform: rotate(360deg);
            }
          }

          @keyframes blink {
            50% {
              opacity: 0.25;
            }
          }

          @media (max-width: 480px) {
            .agent-loading-screen {
              min-height: 560px;
            }

            .agent-loading-classification {
              margin-bottom: 30px;
            }

            .agent-loading-content h2 {
              font-size: 15px;
            }
          }
        `}</style>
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
          AGENTE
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
          ? "SENHA DE ACESSO DO AGENTE"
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

        {mode === "operator" && (
          <small className="agent-password-status">
            ● AGUARDANDO SENHA
          </small>
        )}
      </label>

      <button className="primary-action" disabled={busy}>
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

      <style jsx>{`
        .agent-password-status {
          display: block;
          margin-top: 9px;
          color: #b69a67;
          font-family: monospace;
          font-size: 10px;
          letter-spacing: 1.5px;
        }
      `}</style>
    </form>
  );
}
