
"use client";

import Image from "next/image";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Gauge,
  Package,
  Radio,
  UserRound
} from "lucide-react";

import type { VanRow } from "@/components/van/VanExperience";
import styles from "@/app/van/van.module.css";

export type VanView = "exterior" | "interior";

export type ExteriorPerspective =
  | "left"
  | "front"
  | "rear"
  | "right"
  | "top"
  | "bottom";

export type VanZone =
  | "driver"
  | "passengers"
  | "operations"
  | "storage"
  | "equipment";

const perspectives: {
  id: ExteriorPerspective;
  label: string;
  image: string;
}[] = [
  {
    id: "left",
    label: "LATERAL ESQUERDA",
    image: "/file_000000007118820e9eb1912e2402efc3.png"
  },
  {
    id: "front",
    label: "FRENTE",
    image: "/van-front.png"
  },
  {
    id: "rear",
    label: "TRASEIRA",
    image: "/van-rear.png"
  },
  {
    id: "right",
    label: "LATERAL DIREITA",
    image: "/van-right.png"
  },
  {
    id: "top",
    label: "VISTA SUPERIOR",
    image: "/van-top.png"
  },
  {
    id: "bottom",
    label: "VISTA INFERIOR",
    image: "/van-bottom.png"
  }
];

const zones: {
  id: VanZone;
  label: string;
  icon: typeof UserRound;
  x: number;
  y: number;
  w: number;
  h: number;
  detail: string;
}[] = [
  {
    id: "driver",
    label: "CABINE DO MOTORISTA",
    icon: UserRound,
    x: 77,
    y: 17,
    w: 21,
    h: 67,
    detail:
      "Cabine e condução. AGI do motorista e defesa final são consultadas no estado compartilhado da van."
  },
  {
    id: "passengers",
    label: "ASSENTOS DOS PASSAGEIROS",
    icon: UserRound,
    x: 5,
    y: 55,
    w: 23,
    h: 30,
    detail:
      "Assentos e ocupação. A capacidade é lida do estado atual; este setor não inicia nem altera viagens."
  },
  {
    id: "passengers",
    label: "ASSENTOS DOS PASSAGEIROS",
    icon: UserRound,
    x: 57,
    y: 57,
    w: 17,
    h: 25,
    detail:
      "Assentos e ocupação. A capacidade é lida do estado atual; este setor não inicia nem altera viagens."
  },
  {
    id: "operations",
    label: "CENTRAL DE OPERAÇÕES",
    icon: Radio,
    x: 37,
    y: 19,
    w: 30,
    h: 34,
    detail:
      "Console, monitores e comunicações da unidade."
  },
  {
    id: "storage",
    label: "ARMÁRIOS E ARMAZENAMENTO",
    icon: Package,
    x: 23,
    y: 18,
    w: 13,
    h: 35,
    detail:
      "Armazenamento principal e compartimentos desbloqueados. Transferências ficam bloqueadas sem validação transacional."
  },
  {
    id: "equipment",
    label: "EQUIPAMENTOS",
    icon: Gauge,
    x: 8,
    y: 20,
    w: 13,
    h: 32,
    detail:
      "Equipamentos operacionais e frigobar. O estoque e as interações são exibidos conforme as permissões do banco."
  },
  {
    id: "equipment",
    label: "EQUIPAMENTOS",
    icon: Gauge,
    x: 38,
    y: 55,
    w: 31,
    h: 20,
    detail:
      "Equipamentos operacionais e frigobar. O estoque e as interações são exibidos conforme as permissões do banco."
  }
];

function normalizeDefect(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
}

function getDrivingInstruction(row: VanRow) {
  const code = normalizeDefect(row.defect_code);
  const name = normalizeDefect(row.defect_name);

  const quantity = Number(row.quantity ?? 1);

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }

  const isSuspension =
    code === "suspensao danificada" ||
    name === "suspensao danificada";

  if (isSuspension) {
    return {
      title: "SUSPENSÃO DANIFICADA",
      description:
        "Ao atravessar terreno difícil, o mestre deve rolar manualmente 2d6 de dano por rodada."
    };
  }

  const isOverheatedEngine =
    code === "motor superaquecido" ||
    name === "motor superaquecido";

  if (isOverheatedEngine) {
    return {
      title: "MOTOR SUPERAQUECIDO",
      description:
        "Quando a Van percorrer pelo menos metade do deslocamento na rodada, o mestre deve rolar manualmente 1d6. Resultado ímpar causa Perda Total."
    };
  }

  return null;
}

export function VanStage({
  view,
  setView,
  defects,
  zone,
  setZone,
  loading
}: {
  view: VanView;
  setView: (view: VanView) => void;
  defects: VanRow[];
  zone: VanZone | null;
  setZone: (zone: VanZone | null) => void;
  loading: boolean;
}) {
  const [perspectiveIndex, setPerspectiveIndex] = useState(0);

  const current = perspectives[perspectiveIndex];

  const selectedZone = zones.find(
    item => item.id === zone
  );

  const activeDrivingInstructions = defects
    .map((row, index) => ({
      ...getDrivingInstruction(row),
      key: `${String(row.defect_code ?? "defect")}-${index}`
    }))
    .filter(
      (
        item
      ): item is {
        title: string;
        description: string;
        key: string;
      } => Boolean(item.title && item.description)
    );

  function movePerspective(direction: -1 | 1) {
    setPerspectiveIndex(index =>
      (index + direction + perspectives.length) %
      perspectives.length
    );
  }

  return (
    <section
      className={styles.stage}
      aria-label="Visualização da van"
    >
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Área da van"
      >
        <button
          role="tab"
          aria-selected={view === "exterior"}
          className={
            view === "exterior"
              ? styles.tabActive
              : styles.tab
          }
          onClick={() => {
            setView("exterior");
            setZone(null);
          }}
        >
          EXTERIOR
        </button>

        <button
          role="tab"
          aria-selected={view === "interior"}
          className={
            view === "interior"
              ? styles.tabActive
              : styles.tab
          }
          onClick={() => setView("interior")}
        >
          INTERIOR
        </button>
      </div>

      {view === "exterior" ? (
        <div className={styles.vehicleStage}>
          <button
            className={`${styles.arrow} ${styles.arrowLeft}`}
            onClick={() => movePerspective(-1)}
            aria-label="Perspectiva anterior"
          >
            <ChevronLeft />
          </button>

          <div
            className={styles.vehicleImageWrap}
            key={current.id}
          >
            <Image
              className={styles.vehicleImage}
              src={current.image}
              alt={`Van AUSC — ${current.label.toLowerCase()}`}
              fill
              priority={perspectiveIndex === 0}
              sizes="(max-width: 800px) 94vw, 65vw"
              unoptimized
            />
          </div>

          <button
            className={`${styles.arrow} ${styles.arrowRight}`}
            onClick={() => movePerspective(1)}
            aria-label="Próxima perspectiva"
          >
            <ChevronRight />
          </button>

          <div className={styles.perspectiveLabel}>
            <span>
              EXTERIOR /{" "}
              {String(perspectiveIndex + 1).padStart(2, "0")}
            </span>

            <strong>{current.label}</strong>
          </div>

          <div
            className={styles.perspectiveDots}
            aria-label="Selecione uma perspectiva"
          >
            {perspectives.map((item, index) => (
              <button
                key={item.id}
                aria-label={item.label}
                aria-current={
                  index === perspectiveIndex
                    ? "true"
                    : undefined
                }
                className={
                  index === perspectiveIndex
                    ? styles.dotActive
                    : styles.dot
                }
                onClick={() => setPerspectiveIndex(index)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className={styles.interiorStage}>
          <div className={styles.interiorImageWrap}>
            <Image
              className={styles.interiorImage}
              src="/file_00000000e338820eb7c1df2eba06a994.png"
              alt="Panorama interno da van AUSC"
              fill
              sizes="(max-width: 800px) 96vw, 70vw"
              unoptimized
            />

            {zones.map((item, index) => {
              const Icon = item.icon;

              return (
                <button
                  key={`${item.id}-${index}`}
                  className={
                    zone === item.id
                      ? styles.hotspotActive
                      : styles.hotspot
                  }
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.w}%`,
                    height: `${item.h}%`
                  }}
                  onClick={() =>
                    setZone(
                      zone === item.id
                        ? null
                        : item.id
                    )
                  }
                  aria-label={item.label}
                  aria-pressed={zone === item.id}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className={styles.zoneContext}
            aria-live="polite"
          >
            {selectedZone ? (
              <>
                <span className={styles.eyebrow}>
                  SETOR SELECIONADO
                </span>

                <strong>{selectedZone.label}</strong>

                <p>{selectedZone.detail}</p>

                <button
                  className={styles.textButton}
                  onClick={() => setZone(null)}
                >
                  VOLTAR À VISÃO GERAL
                </button>
              </>
            ) : (
              <>
                <DoorOpen size={17} />

                <span>
                  Selecione um setor para consultar sua função.
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {activeDrivingInstructions.length > 0 && (
        <div
          style={{
            display: "grid",
            gap: "10px",
            marginTop: "14px",
            padding: "16px",
            border: "1px solid rgba(220, 160, 70, 0.4)",
            borderRadius: "8px",
            background: "rgba(120, 75, 20, 0.12)"
          }}
        >
          <span className={styles.eyebrow}>
            INSTRUÇÕES OPERACIONAIS // DEFEITOS ATIVOS
          </span>

          {activeDrivingInstructions.map(item => (
            <div
              key={item.key}
              style={{
                padding: "12px",
                borderRadius: "6px",
                background: "rgba(0, 0, 0, 0.25)"
              }}
            >
              <strong style={{ color: "#e7b66c" }}>
                {item.title}
              </strong>

              <p
                style={{
                  margin: "8px 0 0",
                  lineHeight: 1.6
                }}
              >
                {item.description}
              </p>

              <span
                style={{
                  display: "block",
                  marginTop: "8px",
                  fontSize: "11px",
                  color: "#c49b64"
                }}
              >
                ROLAGEM MANUAL DO MESTRE — NÃO AUTOMATIZADA
              </span>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className={styles.loadingOverlay}>
          CARREGANDO DADOS DA UNIDADE…
        </div>
      )}
    </section>
  );
}
