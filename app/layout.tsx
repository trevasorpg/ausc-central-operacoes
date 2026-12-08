import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "AUSC | Central de Operações",
  description: "American Unit of Supernatural Containment — acesso restrito."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body><Shell>{children}</Shell></body></html>;
}
