"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Map,
  FolderLock,
  RadioTower,
  Truck,
  Shield,
  Wifi,
  LogOut,
  Volume2,
  VolumeX,
  AlertTriangle
} from "lucide-react";
import { supabase } from "@/lib/supabase";

const links = [
  { href: "/mapa", label: "Mapa operacional", icon: Map },
  { href: "/incidentes", label: "Arquivos de incidentes", icon: FolderLock },
  { href: "/teatros", label: "Monitoramento de teatros", icon: RadioTower },
  { href: "/van", label: "Área da Van", icon: Truck }
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Nomes dos estabelecimentos com alarmes ativos.
  const [activeAlarmNames, setActiveAlarmNames] = useState<string[]>([]);

  const audioContextRef = useRef<AudioContext | null>(null);

  const hasActiveAlarm = activeAlarmNames.length > 0;

  // Verifica a sessão e identifica a função do usuário.
  useEffect(() => {
    if (!supabase) {
      setAuthChecked(true);
      return;
    }

    const client = supabase;
    let cancelled = false;

    async function updateAuthentication(session: any) {
      if (!session) {
        setIsAuthenticated(false);
        setUserRole(null);
        setAuthChecked(true);
        return;
      }

      setIsAuthenticated(true);

      try {
        const { data: role, error } = await client.rpc(
          "current_user_role"
        );

        if (cancelled) return;

        if (error) {
          console.error("Erro ao identificar função do usuário:", error);
          setUserRole(null);
        } else {
          setUserRole(role);
        }
      } catch (error) {
        console.error("Erro ao verificar função:", error);

        if (!cancelled) {
          setUserRole(null);
        }
      }

      if (!cancelled) {
        setAuthChecked(true);
      }
    }

    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Erro ao verificar sessão:", error);
      }

      if (!cancelled) {
        updateAuthentication(data.session);
      }
    });

    const {
      data: { subscription }
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setIsAuthenticated(false);
        setUserRole(null);
        setAuthChecked(true);
        setActiveAlarmNames([]);
        return;
      }

      setIsAuthenticated(true);

      Promise.resolve().then(() => {
        if (!cancelled) {
          updateAuthentication(session);
        }
      });
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  // Impede o acesso às páginas internas sem autenticação.
  useEffect(() => {
    if (!authChecked) return;

    if (!isAuthenticated && path !== "/login") {
      router.replace("/login");
    }
  }, [authChecked, isAuthenticated, path, router]);

  // Consulta os alarmes ativos e acompanha alterações em tempo real.
  useEffect(() => {
    if (!supabase || !isAuthenticated) {
      setActiveAlarmNames([]);
      return;
    }

    const client = supabase;
    let cancelled = false;

    async function refreshAlarms() {
      const { data, error } = await client
        .from("theatre_attacks")
        .select("id, theatres!inner(name, watch_status)")
        .eq("status", "active")
        .eq("alarm_active", true)
        .eq("theatres.watch_status", "installed");

      if (error) {
        console.error("Erro ao consultar alarmes ativos:", error);
        return;
      }

      if (cancelled) return;

      const names = new Set<string>();

      (data || []).forEach((attack: any) => {
        const relation = attack.theatres;

        // Trata tanto o retorno como objeto quanto como array.
        const theatre = Array.isArray(relation)
          ? relation[0]
          : relation;

        if (theatre?.name) {
          names.add(theatre.name);
        }
      });

      setActiveAlarmNames(Array.from(names));
    }

    refreshAlarms();

    const channel = client
      .channel("ausc-global-theatre-alarms")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "theatre_attacks"
        },
        () => {
          refreshAlarms();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "theatres"
        },
        () => {
          refreshAlarms();
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      client.removeChannel(channel);
    };
  }, [isAuthenticated]);

  // Cria e mantém a sirene enquanto existir um alarme ativo.
  useEffect(() => {
    const context = audioContextRef.current;

    if (!context || !hasActiveAlarm || !soundEnabled) {
      return;
    }

    const oscillator = context.createOscillator();
    const modulation = context.createOscillator();
    const modulationGain = context.createGain();
    const volume = context.createGain();

    oscillator.type = "sawtooth";
    oscillator.frequency.value = 650;

    modulation.type = "sine";
    modulation.frequency.value = 0.8;

    modulationGain.gain.value = 250;
    volume.gain.value = 0.08;

    modulation.connect(modulationGain);
    modulationGain.connect(oscillator.frequency);

    oscillator.connect(volume);
    volume.connect(context.destination);

    oscillator.start();
    modulation.start();

    return () => {
      try {
        oscillator.stop();
        modulation.stop();
        oscillator.disconnect();
        modulation.disconnect();
        modulationGain.disconnect();
        volume.disconnect();
      } catch {
        // Os osciladores podem já ter sido encerrados.
      }
    };
  }, [hasActiveAlarm, soundEnabled]);

  // Encerra o áudio ao desmontar o sistema.
  useEffect(() => {
    return () => {
      audioContextRef.current?.close();
      audioContextRef.current = null;
    };
  }, []);

  async function handleToggleSound() {
    if (soundEnabled) {
      setSoundEnabled(false);
      return;
    }

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }

      await audioContextRef.current.resume();

      setSoundEnabled(true);
    } catch (error) {
      console.error("Erro ao ativar áudio:", error);
      alert("Não foi possível ativar o áudio neste navegador.");
    }
  }

  async function handleLogout() {
    if (!supabase || loggingOut) return;

    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Erro ao encerrar sessão:", error);
      setLoggingOut(false);
      alert("Não foi possível encerrar a sessão. Tente novamente.");
      return;
    }

    setIsAuthenticated(false);
    setUserRole(null);
    setSoundEnabled(false);
    setActiveAlarmNames([]);

    router.replace("/login");
    router.refresh();

    setLoggingOut(false);
  }

  const showNavigation = isAuthenticated && path !== "/login";
  const isAdmin = userRole === "admin";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="logo-frame">
            <Image
              src="/ausc-logo.png"
              alt="Símbolo AUSC"
              width={52}
              height={50}
              priority
            />
          </div>

          <div>
            <div className="brand-title">
              AMERICAN UNIT OF SUPERNATURAL CONTAINMENT
            </div>

            <div className="brand-sub">
              CENTRAL DE OPERAÇÕES <span>·</span> TOP SECRET // RESTRICTED ACCESS
            </div>
          </div>
        </div>

        <div className="top-status">
          <span className="status-dot" />
          SISTEMA OPERACIONAL
          <span className="divider-v" />
          <Wifi size={14} />
          CANAL SEGURO
        </div>
      </header>

      {showNavigation && (
        <nav className="nav">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={
                path.startsWith(href)
                  ? "nav-link active"
                  : "nav-link"
              }
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}

          {isAdmin && (
            <Link
              href="/admin"
              className={
                path.startsWith("/admin")
                  ? "nav-link admin-link active"
                  : "nav-link admin-link"
              }
            >
              <Shield size={16} />
              PAINEL ADMINISTRATIVO
            </Link>
          )}

          <button
            type="button"
            className="nav-link"
            onClick={handleToggleSound}
            aria-pressed={soundEnabled}
            style={{
              color: soundEnabled ? "#69d69a" : "#e8bd62",
              cursor: "pointer"
            }}
          >
            {soundEnabled ? (
              <Volume2 size={16} />
            ) : (
              <VolumeX size={16} />
            )}

            {soundEnabled
              ? "SOM ATIVADO"
              : "ATIVAR SOM DE EMERGÊNCIA"}
          </button>

          <button
            type="button"
            className="nav-link"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <LogOut size={16} />
            {loggingOut ? "SAINDO..." : "ENCERRAR SESSÃO"}
          </button>
        </nav>
      )}

      {showNavigation && hasActiveAlarm && (
        <div
          role="alert"
          style={{
            background: "#6e1717",
            color: "#ffffff",
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            flexWrap: "wrap",
            fontWeight: 700,
            letterSpacing: "1px",
            textAlign: "center",
            borderBottom: "2px solid #ff4545"
          }}
        >
          <AlertTriangle size={20} />

          <span>
            ALERTA DE EMERGÊNCIA — ATAQUE EM:{" "}
            {activeAlarmNames.join(" · ")}
          </span>

          {!soundEnabled && (
            <span>— ATIVE O SOM PARA OUVIR A SIRENE</span>
          )}
        </div>
      )}

      <main>{children}</main>

      <footer className="footer">
        AUSC INTERNAL NETWORK <span>·</span> CLASSIFIED INFORMATION <span>·</span> UNAUTHORIZED ACCESS IS PROHIBITED
      </footer>
    </div>
  );
}
