
"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Map,
  FolderLock,
  RadioTower,
  Shield,
  Wifi,
  LogOut
} from "lucide-react";
import { supabase } from "@/lib/supabase";

const links = [
  { href: "/mapa", label: "Mapa operacional", icon: Map },
  { href: "/incidentes", label: "Arquivos de incidentes", icon: FolderLock },
  { href: "/teatros", label: "Monitoramento de teatros", icon: RadioTower }
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!supabase) return;

    const client = supabase;

    client.auth.getSession().then(({ data }) => {
      setIsAuthenticated(!!data.session);
    });

    const {
      data: { subscription }
    } = client.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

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
    router.replace("/login");
    router.refresh();
    setLoggingOut(false);
  }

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

        <Link href="/login" className="nav-link admin-link">
          <Shield size={16} />
          Acesso administrativo
        </Link>

        {isAuthenticated && (
          <button
            type="button"
            className="nav-link"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <LogOut size={16} />
            {loggingOut ? "SAINDO..." : "ENCERRAR SESSÃO"}
          </button>
        )}
      </nav>

      <main>{children}</main>

      <footer className="footer">
        AUSC INTERNAL NETWORK <span>·</span> CLASSIFIED INFORMATION <span>·</span> UNAUTHORIZED ACCESS IS PROHIBITED
      </footer>
    </div>
  );
}
