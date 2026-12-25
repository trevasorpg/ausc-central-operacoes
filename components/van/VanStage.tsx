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
  UserRound,
  Dices,
  Shield,
  Heart,
  AlertTriangle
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

export type SuspensionRollResult = {
  rolls: number[];
  raw_damage: number;
  rd: number;
  effective_damage: number;
  hp_before: number;
  hp_lost: number;
  hp_after: number;
};

export type OverheatedEngineRollResult = {
  roll: number;
  outcome: "stable" | "total_loss";
  total_loss_created: boolean;
  message: string;
};

type DrivingInstruction = {
  title: string;
  description: string;
  action: "suspension" | "overheated_engine";
};

type ActiveDrivingInstruction = DrivingInstruction & {
  key: string;
};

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

function getDrivingInstruction(
  row: VanRow
): DrivingInstruction | null {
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
        "Ao atravessar terreno difícil, o mestre deve rolar 2d6 de dano por rodada.",
      action: "suspension"
    };
  }

  const isOverheatedEngine =
    code === "motor superaquecido" ||
    name === "motor superaquecido";

  if (isOverheatedEngine) {
    return {
      title: "MOTOR SUPERAQUECIDO",
      description:
        "Quando a Van percorrer pelo menos metade do deslocamento na rodada, o mestre deve rolar 1d6. Resultado ímpar causa Perda Total; resultado par não causa consequência adicional.",
      action: "overheated_engine"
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
  loading,
  canRollSuspension,
  suspensionRolling,
  suspensionResult,
  onSuspensionRoll,
  canRollOverheatedEngine,
  overheatedEngineRolling,
  overheatedEngineResult,
  onOverheatedEngineRoll
}: {
  view: VanView;
  setView: (view: VanView) => void;
  defects: VanRow[];
  zone: VanZone | null;
  setZone: (zone: VanZone | null) => void;
  loading: boolean;
  canRollSuspension: boolean;
  suspensionRolling: boolean;
  suspensionResult: SuspensionRollResult | null;
  onSuspensionRoll: () => Promise<void>;
  canRollOverheatedEngine: boolean;
  overheatedEngineRolling: boolean;
  overheatedEngineResult: OverheatedEngineRollResult | null;
  onOverheatedEngineRoll: () => Promise<void>;
}) {
  const [perspectiveIndex, setPerspectiveIndex] = useState(0);

  const current = perspectives[perspectiveIndex];

  const selectedZone = zones.find(
    item => item.id === zone
  );

  const activeDrivingInstructions: ActiveDrivingInstruction[] =
    defects.flatMap((row, index) => {
      const instruction = getDrivingInstruction(row);

      if (!instruction) {
        return [];
      }

      return [
        {
          ...instruction,
          key: `${String(row.defect_code ?? "defect")}-${index}`
        }
      ];
    });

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

              {item.action === "suspension" && (
                <div
                  style={{
                    display: "grid",
                    gap: "10px",
                    marginTop: "12px"
                  }}
                >
                  <button
                    type="button"
                    onClick={onSuspensionRoll}
                    disabled={
                      suspensionRolling ||
                      loading ||
                      !canRollSuspension
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "12px",
                      border: "1px solid rgba(231, 182, 108, 0.65)",
                      borderRadius: "5px",
                      background:
                        suspensionRolling || !canRollSuspension
                          ? "rgba(100, 100, 100, 0.15)"
                          : "rgba(160, 100, 30, 0.25)",
                      color: "#f0c987",
                      fontWeight: 800,
                      letterSpacing: "1px",
                      cursor:
                        suspensionRolling || loading || !canRollSuspension
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        suspensionRolling || loading || !canRollSuspension
                          ? 0.6
                          : 1
                    }}
                  >
                    <Dices size={17} />

                    {suspensionRolling
                      ? "ROLANDO 2d6..."
                      : !canRollSuspension
                        ? "ROLAGEM RESTRITA AO MESTRE"
                        : "ROLAR 2d6"}
                  </button>

                  {suspensionResult && (
                    <div
                      aria-live="polite"
                      style={{
                        display: "grid",
                        gap: "10px",
                        padding: "13px",
                        border: "1px solid rgba(220, 160, 70, 0.3)",
                        borderRadius: "5px",
                        background: "rgba(0, 0, 0, 0.3)"
                      }}
                    >
                      <strong
                        style={{
                          color: "#e7b66c",
                          letterSpacing: "1px"
                        }}
                      >
                        RESULTADO DA ROLAGEM
                      </strong>

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          gap: "12px"
                        }}
                      >
                        {suspensionResult.rolls.map((roll, index) => (
                          <div
                            key={index}
                            style={{
                              display: "grid",
                              placeItems: "center",
                              width: "52px",
                              height: "52px",
                              border: "1px solid rgba(231, 182, 108, 0.55)",
                              borderRadius: "7px",
                              background: "rgba(160, 100, 30, 0.2)"
                            }}
                          >
                            <span
                              style={{
                                fontSize: "10px",
                                color: "#c49b64"
                              }}
                            >
                              DADO {index + 1}
                            </span>

                            <strong style={{ fontSize: "23px" }}>
                              {roll}
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "8px"
                        }}
                      >
                        <div>
                          <span style={{ fontSize: "11px", color: "#aaa" }}>
                            DANO BRUTO
                          </span>
                          <strong style={{ display: "block", fontSize: "19px" }}>
                            {suspensionResult.raw_damage}
                          </strong>
                        </div>

                        <div>
                          <span style={{ fontSize: "11px", color: "#aaa" }}>
                            RD APLICADA
                          </span>
                          <strong style={{ display: "block", fontSize: "19px" }}>
                            {suspensionResult.rd}
                          </strong>
                        </div>

                        <div>
                          <span style={{ fontSize: "11px", color: "#aaa" }}>
                            DANO EFETIVO
                          </span>
                          <strong style={{ display: "block", fontSize: "19px" }}>
                            {suspensionResult.effective_damage}
                          </strong>
                        </div>

                        <div>
                          <span style={{ fontSize: "11px", color: "#aaa" }}>
                            PV PERDIDOS
                          </span>
                          <strong
                            style={{
                              display: "block",
                              fontSize: "19px",
                              color:
                                suspensionResult.hp_lost > 0
                                  ? "#e58b75"
                                  : "#9fc89f"
                            }}
                          >
                            {suspensionResult.hp_lost}
                          </strong>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          paddingTop: "9px",
                          borderTop: "1px solid rgba(255,255,255,0.1)"
                        }}
                      >
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            fontSize: "12px",
                            color: "#aaa"
                          }}
                        >
                          <Heart size={14} />
                          INTEGRIDADE DA VAN
                        </span>

                        <strong>
                          {suspensionResult.hp_before}
                          {" → "}
                          <span style={{ color: "#e7b66c" }}>
                            {suspensionResult.hp_after} PV
                          </span>
                        </strong>
                      </div>

                      <span
                        style={{
                          fontSize: "10px",
                          color: "#91bd91",
                          textAlign: "center"
                        }}
                      >
                        <Shield
                          size={11}
                          style={{
                            display: "inline",
                            verticalAlign: "middle",
                            marginRight: "4px"
                          }}
                        />
                        ROLAGEM APLICADA E REGISTRADA NO HISTÓRICO
                      </span>
                    </div>
                  )}
                </div>
              )}

              {item.action === "overheated_engine" && (
                <div
                  style={{
                    display: "grid",
                    gap: "10px",
                    marginTop: "12px"
                  }}
                >
                  <button
                    type="button"
                    onClick={onOverheatedEngineRoll}
                    disabled={
                      overheatedEngineRolling ||
                      loading ||
                      !canRollOverheatedEngine
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "12px",
                      border: "1px solid rgba(231, 182, 108, 0.65)",
                      borderRadius: "5px",
                      background:
                        overheatedEngineRolling ||
                        !canRollOverheatedEngine
                          ? "rgba(100, 100, 100, 0.15)"
                          : "rgba(160, 100, 30, 0.25)",
                      color: "#f0c987",
                      fontWeight: 800,
                      letterSpacing: "1px",
                      cursor:
                        overheatedEngineRolling ||
                        loading ||
                        !canRollOverheatedEngine
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        overheatedEngineRolling ||
                        loading ||
                        !canRollOverheatedEngine
                          ? 0.6
                          : 1
                    }}
                  >
                    <Dices size={17} />

                    {overheatedEngineRolling
                      ? "ROLANDO 1d6..."
                      : !canRollOverheatedEngine
                        ? "ROLAGEM RESTRITA AO MESTRE"
                        : "ROLAR 1d6"}
                  </button>

                  {overheatedEngineResult && (
                    <div
                      aria-live="polite"
                      style={{
                        display: "grid",
                        gap: "12px",
                        padding: "14px",
                        border: overheatedEngineResult.outcome === "total_loss"
                          ? "1px solid rgba(210, 75, 65, 0.65)"
                          : "1px solid rgba(120, 180, 120, 0.4)",
                        borderRadius: "5px",
                        background: overheatedEngineResult.outcome === "total_loss"
                          ? "rgba(130, 35, 30, 0.18)"
                          : "rgba(40, 100, 50, 0.12)"
                      }}
                    >
                      <strong
                        style={{
                          color: overheatedEngineResult.outcome === "total_loss"
                            ? "#e58b75"
                            : "#9fc89f",
                          letterSpacing: "1px",
                          textAlign: "center"
                        }}
                      >
                        RESULTADO DA ROLAGEM
                      </strong>

                      <div
                        style={{
                          display: "grid",
                          placeItems: "center",
                          gap: "5px"
                        }}
                      >
                        <span
                          style={{
                            fontSize: "11px",
                            color: "#aaa"
                          }}
                        >
                          DADO D6
                        </span>

                        <div
                          style={{
                            display: "grid",
                            placeItems: "center",
                            width: "66px",
                            height: "66px",
                            border: "1px solid rgba(231, 182, 108, 0.55)",
                            borderRadius: "8px",
                            background: "rgba(160, 100, 30, 0.2)"
                          }}
                        >
                          <strong style={{ fontSize: "32px" }}>
                            {overheatedEngineResult.roll}
                          </strong>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "8px",
                          textAlign: "center"
                        }}
                      >
                        {overheatedEngineResult.outcome === "total_loss" ? (
                          <>
                            <AlertTriangle
                              size={19}
                              color="#e58b75"
                            />
                            <strong
                              style={{
                                color: "#e58b75",
                                letterSpacing: "1px"
                              }}
                            >
                              PERDA TOTAL
                            </strong>
                          </>
                        ) : (
                          <>
                            <Shield
                              size={19}
                              color="#9fc89f"
                            />
                            <strong
                              style={{
                                color: "#9fc89f",
                                letterSpacing: "1px"
                              }}
                            >
                              MOTOR ESTÁVEL
                            </strong>
                          </>
                        )}
                      </div>

                      <p
                        style={{
                          margin: 0,
                          lineHeight: 1.5,
                          textAlign: "center",
                          fontSize: "13px"
                        }}
                      >
                        {overheatedEngineResult.message}
                      </p>

                      {overheatedEngineResult.outcome === "total_loss" && (
                        <div
                          style={{
                            padding: "10px",
                            borderRadius: "5px",
                            background: "rgba(130, 35, 30, 0.2)",
                            color: "#e9a49a",
                            fontSize: "12px",
                            lineHeight: 1.5,
                            textAlign: "center"
                          }}
                        >
                          A Van está inoperante. Novas viagens ficam
                          bloqueadas até a realização do reparo especial.
                        </div>
                      )}

                      <span
                        style={{
                          fontSize: "10px",
                          color: "#91bd91",
                          textAlign: "center"
                        }}
                      >
                        <Shield
                          size={11}
                          style={{
                            display: "inline",
                            verticalAlign: "middle",
                            marginRight: "4px"
                          }}
                        />
                        ROLAGEM REGISTRADA NO HISTÓRICO
                      </span>
                    </div>
                  )}
                </div>
              )}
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
