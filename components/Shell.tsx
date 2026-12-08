"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Map, FolderLock, RadioTower, Shield, Wifi } from "lucide-react";

const links = [
  { href: "/mapa", label: "Mapa operacional", icon: Map },
  { href: "/incidentes", label: "Arquivos de incidentes", icon: FolderLock },
  { href: "/teatros", label: "Monitoramento de teatros", icon: RadioTower }
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand">
        <div className="logo-frame"><Image src="/ausc-logo.png" alt="Símbolo AUSC" width={52} height={50} priority /></div>
        <div><div className="brand-title">AMERICAN UNIT OF SUPERNATURAL CONTAINMENT</div><div className="brand-sub">CENTRAL DE OPERAÇÕES <span>·</span> TOP SECRET // RESTRICTED ACCESS</div></div>
      </div>
      <div className="top-status"><span className="status-dot" /> SISTEMA OPERACIONAL <span className="divider-v" /> <Wifi size={14}/> CANAL SEGURO</div>
    </header>
    <nav className="nav">{links.map(({href,label,icon:Icon}) =>
      <Link key={href} href={href} className={path.startsWith(href) ? "nav-link active" : "nav-link"}><Icon size={16}/>{label}</Link>
    )}<Link href="/login" className="nav-link admin-link"><Shield size={16}/> Acesso administrativo</Link></nav>
    <main>{children}</main>
    <footer className="footer">AUSC INTERNAL NETWORK <span>·</span> CLASSIFIED INFORMATION <span>·</span> UNAUTHORIZED ACCESS IS PROHIBITED</footer>
  </div>;
}
