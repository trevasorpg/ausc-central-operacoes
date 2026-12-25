
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Check,
  ChevronDown,
  Fuel,
  Shield,
  Utensils,
  Wrench,
  Send,
  Lock,
  CheckCircle2
} from "lucide-react";

import type {
  VanData,
  VanRow
} from "@/components/van/VanExperience";

import type {
  VanZone
} from "@/components/van/VanStage";

import { supabase } from "@/lib/supabase";
import styles from "@/app/van/van.module.css";

export type VanTableKey =
  | "van_state"
  | "van_defects"
  | "van_upgrade_catalog"
  | "van_upgrades"
  | "van_upgrade_requests"
  | "van_inventory"
  | "van_food"
  | "van_repairs"
  | "van_events";

type StateSummary = {
  hp: number | null;
  hpMax: number | null;
  fuel: number | null;
  fuelMax: number | null;
  defenseBase: number | null;
  driverAgi: number | null;
  defense: number | null;
  rd: number | null;
  scrapCount: number | null;
  scrapCapacity: number | null;
  seatsMax: number | null;
  storageCapacity: number | null;
};

type Upgrade = VanRow & {
  code?: string;
  name?: string;
  cost_scrap?: number;
  description?: string;
  mechanical_effect?: string;
  requirements?: string;
  max_acquisitions?: number;
  counts_toward_limit?: boolean;
  is_preinstalled?: boolean;
};

type InstalledUpgrade = VanRow & {
  upgrade_code?: string;
  quantity?: number;
};

type UpgradeRequest = VanRow & {
  upgrade_code?: string;
  status?: string;
  request_note?: string;
};

const sections: {
  id: string;
  title: string;
  table: VanTableKey;
  icon: typeof Boxes;
  note?: string;
}[] = [
  {
    id: "condition",
    title: "CONDIÇÃO",
    table: "van_state",
    icon: Shield
  },
  {
    id: "fuel",
    title: "COMBUSTÍVEL",
    table: "van_state",
    icon: Fuel,
    note: "A cobrança por viagem não é executada nesta interface."
  },
  {
    id: "defects",
    title: "DEFEITOS",
    table: "van_defects",
    icon: AlertTriangle
  },
  {
    id: "upgrades",
    title: "MELHORIAS",
    table: "van_upgrade_catalog",
    icon: Wrench,
    note: "Solicite melhorias para a Van. A instalação depende de aprovação administrativa."
  },
  {
    id: "inventory",
    title: "INVENTÁRIO",
    table: "van_inventory",
    icon: Boxes,
    note: "Alterações dependem de validação atômica de capacidade e RLS."
  },
  {
    id: "food",
    title: "FRIGOBAR",
    table: "van_food",
    icon: Utensils,
    note: "Consumo e reposição não são enviados sem autorização RLS confirmada."
  },
  {
    id: "repairs",
    title: "REPAROS",
    table: "van_repairs",
    icon: Wrench,
    note: "Execução bloqueada até existir operação transacional confirmada."
  },
  {
    id: "requests",
    title: "SOLICITAÇÕES",
    table: "van_upgrade_requests",
    icon: Check
  },
  {
    id: "events",
    title: "HISTÓRICO",
    table: "van_events",
    icon: Activity
  }
];

function readable(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "SIM" : "NÃO";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "[DADO INDISPONÍVEL]";
    }
  }

  return String(value);
}

function rowLabel(row: VanRow, index: number): string {
  const preferred = [
    "defect_name",
    "item_name",
    "name",
    "title",
    "event_type",
    "id"
  ];

  for (const key of preferred) {
    if (
      row[key] !== null &&
      row[key] !== undefined &&
      row[key] !== ""
    ) {
      return String(row[key]);
    }
  }

  return `REGISTRO ${String(index + 1).padStart(2, "0")}`;
}

function RecordList({ rows }: { rows: VanRow[] }) {
  if (!rows.length) {
    return (
      <p className={styles.emptyData}>
        NENHUM REGISTRO RETORNADO.
      </p>
    );
  }

  return (
    <div className={styles.recordList}>
      {rows.map((row, index) => (
        <details
          className={styles.record}
          key={String(row.id ?? index)}
        >
          <summary>
            {rowLabel(row, index)}
            <ChevronDown size={14} />
          </summary>

          <dl>
            {Object.entries(row).map(([key, value]) => (
              <div key={key}>
                <dt>
                  {key.replaceAll("_", " ").toUpperCase()}
                </dt>

                <dd>{readable(value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}

function UpgradeCatalog({
  catalog,
  installed,
  requests,
  role,
  onNotice,
  onSubmitted
}: {
  catalog: VanRow[];
  installed: VanRow[];
  requests: VanRow[];
  role: string | null;
  onNotice: (message: string) => void;
  onSubmitted: (code: string) => void;
}) {
  const [requestNote, setRequestNote] = useState("");
  const [submitting, setSubmitting] = useState<string | null>(null);

  const admin = role === "admin";
  const operator = role === "operator";

  const catalogItems = catalog as Upgrade[];
  const installedItems = installed as InstalledUpgrade[];
  const requestItems = requests as UpgradeRequest[];

  const installedQuantity = (code: string) => {
    return installedItems
      .filter((item) => item.upgrade_code === code)
      .reduce(
        (total, item) => total + Number(item.quantity ?? 1),
        0
      );
  };

  const acquiredCount = catalogItems.reduce(
    (total, item) => {
      if (!item.counts_toward_limit) return total;

      return total + installedQuantity(String(item.code));
    },
    0
  );

  const pendingFor = (code: string) =>
    requestItems.some(
      (request) =>
        request.upgrade_code === code &&
        request.status === "pending"
    );

  async function requestUpgrade(upgrade: Upgrade) {
    const code = String(upgrade.code ?? "");

    if (!code || !supabase) {
      onNotice("NÃO FOI POSSÍVEL CONECTAR AO SUPABASE.");
      return;
    }

    if (!operator) {
      onNotice("APENAS JOGADORES PODEM ENVIAR SOLICITAÇÕES.");
      return;
    }

    if (upgrade.is_preinstalled) {
      onNotice("ESTA MELHORIA JÁ FAZ PARTE DA VAN.");
      return;
    }

    if (pendingFor(code)) {
      onNotice("JÁ EXISTE UMA SOLICITAÇÃO PENDENTE PARA ESTA MELHORIA.");
      return;
    }

    const acquired = installedQuantity(code);
    const maximum = Number(upgrade.max_acquisitions ?? 1);

    if (acquired >= maximum) {
      onNotice("LIMITE DE AQUISIÇÕES DESTA MELHORIA ATINGIDO.");
      return;
    }

    if (
      upgrade.counts_toward_limit &&
      acquiredCount >= 5
    ) {
      onNotice("A VAN JÁ POSSUI CINCO MELHORIAS ADICIONAIS.");
      return;
    }

    setSubmitting(code);
    onNotice("");

    try {
      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }

      if (!user) {
        throw new Error("SUA SESSÃO NÃO FOI CONFIRMADA.");
      }

      const { error } = await supabase
        .from("van_upgrade_requests")
        .insert({
          upgrade_code: code,
          requested_by: user.id,
          status: "pending",
          request_note: requestNote.trim()
        });

      if (error) {
        throw error;
      }

      onSubmitted(code);
      setRequestNote("");
      onNotice(`SOLICITAÇÃO DE "${upgrade.name}" ENVIADA COM SUCESSO.`);
    } catch (error: unknown) {
      console.error(
        "[AUSC] Erro ao solicitar melhoria:",
        error
      );

      let message = "ERRO DESCONHECIDO.";
      let details = "";
      let codeError = "";

      if (error instanceof Error) {
        message = error.message;
      } else if (
        typeof error === "object" &&
        error !== null
      ) {
        const dbError = error as {
          message?: string;
          details?: string;
          hint?: string;
          code?: string;
        };

        message = dbError.message || message;
        details = dbError.details || "";
        codeError = dbError.code || "";

        if (dbError.hint) {
          details += details
            ? ` | DICA: ${dbError.hint}`
            : `DICA: ${dbError.hint}`;
        }
      }

      const diagnostic = [
        message,
        codeError ? `CÓDIGO: ${codeError}` : "",
        details
      ]
        .filter(Boolean)
        .join(" | ");

      onNotice(
        `FALHA AO SOLICITAR MELHORIA: ${diagnostic}`
      );
    } finally {
      setSubmitting(null);
    }
  }

  const statusLabel = (status: string) => {
    switch (status) {
      case "pending":
        return "AGUARDANDO APROVAÇÃO";
      case "approved":
        return "APROVADA";
      case "rejected":
        return "REJEITADA";
      default:
        return status.toUpperCase();
    }
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          padding: 16,
          border: "1px solid rgba(255,255,255,0.13)",
          background: "rgba(255,255,255,0.025)",
          borderRadius: 8
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap"
          }}
        >
          <div>
            <span className={styles.eyebrow}>
              CAPACIDADE DE MELHORIAS
            </span>

            <strong
              style={{
                display: "block",
                fontSize: 24,
                marginTop: 5
              }}
            >
              {acquiredCount} / 5
            </strong>
          </div>

          <span
            style={{
              fontSize: 11,
              color: "rgba(255,255,255,0.55)"
            }}
          >
            MELHORIAS ADICIONAIS INSTALADAS
          </span>
        </div>

        <div
          style={{
            height: 5,
            background: "rgba(255,255,255,0.09)",
            borderRadius: 5,
            marginTop: 12,
            overflow: "hidden"
          }}
        >
          <div
            style={{
              width: `${Math.min(100, (acquiredCount / 5) * 100)}%`,
              height: "100%",
              background: "#b02c2c",
              transition: "width 0.2s"
            }}
          />
        </div>

        <p
          style={{
            fontSize: 11,
            color: "rgba(255,255,255,0.5)",
            margin: "10px 0 0"
          }}
        >
          Computador, Frigobar e Bancos Reclináveis não ocupam
          espaços do limite.
        </p>
      </div>

      {!admin && (
        <div style={{ display: "grid", gap: 7 }}>
          <label
            htmlFor="upgrade-request-note"
            className={styles.eyebrow}
          >
            OBSERVAÇÃO DA SOLICITAÇÃO · OPCIONAL
          </label>

          <textarea
            id="upgrade-request-note"
            value={requestNote}
            onChange={(event) => setRequestNote(event.target.value)}
            maxLength={500}
            placeholder="Explique por que esta melhoria é necessária..."
            rows={3}
            style={{
              width: "100%",
              resize: "vertical",
              padding: 12,
              color: "inherit",
              background: "rgba(0,0,0,0.25)",
              border: "1px solid rgba(255,255,255,0.16)",
              borderRadius: 6,
              font: "inherit",
              fontSize: 12
            }}
          />
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
          gap: 12
        }}
      >
        {catalogItems.map((upgrade) => {
          const code = String(upgrade.code ?? "");
          const quantity = installedQuantity(code);
          const maximum = Number(upgrade.max_acquisitions ?? 1);
          const preinstalled = Boolean(upgrade.is_preinstalled);
          const pending = pendingFor(code);
          const reachedMaximum = quantity >= maximum;

          const reachedGlobalLimit =
            Boolean(upgrade.counts_toward_limit) &&
            acquiredCount >= 5;

          const unavailable =
            preinstalled ||
            reachedMaximum ||
            reachedGlobalLimit ||
            pending;

          return (
            <article
              key={code}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 11,
                padding: 14,
                minWidth: 0,
                border: "1px solid rgba(255,255,255,0.13)",
                borderTop: preinstalled
                  ? "2px solid #858585"
                  : quantity > 0
                    ? "2px solid #4b9369"
                    : "2px solid rgba(176,44,44,0.65)",
                background: "rgba(255,255,255,0.025)",
                borderRadius: 7
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 8
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: 1.2,
                      color: "rgba(255,255,255,0.45)"
                    }}
                  >
                    {String(upgrade.category ?? "MELHORIA").toUpperCase()}
                  </span>

                  <h3
                    style={{
                      fontSize: 15,
                      margin: "5px 0 0",
                      overflowWrap: "anywhere"
                    }}
                  >
                    {upgrade.name ?? code}
                  </h3>
                </div>

                {preinstalled ? (
                  <Lock size={16} />
                ) : quantity > 0 ? (
                  <CheckCircle2 size={17} color="#65b984" />
                ) : null}
              </div>

              <p
                style={{
                  fontSize: 11,
                  lineHeight: 1.55,
                  color: "rgba(255,255,255,0.65)",
                  margin: 0,
                  whiteSpace: "pre-wrap"
                }}
              >
                {upgrade.description || "Nenhuma descrição cadastrada."}
              </p>

              {upgrade.mechanical_effect && (
                <div
                  style={{
                    padding: 9,
                    background: "rgba(255,255,255,0.035)",
                    borderRadius: 4
                  }}
                >
                  <span
                    style={{
                      fontSize: 9,
                      color: "rgba(255,255,255,0.45)",
                      letterSpacing: 1
                    }}
                  >
                    EFEITO MECÂNICO
                  </span>

                  <p
                    style={{
                      fontSize: 11,
                      lineHeight: 1.5,
                      margin: "5px 0 0",
                      whiteSpace: "pre-wrap"
                    }}
                  >
                    {upgrade.mechanical_effect}
                  </p>
                </div>
              )}

              {upgrade.requirements && (
                <p
                  style={{
                    fontSize: 10,
                    lineHeight: 1.5,
                    color: "#d2ad75",
                    margin: 0
                  }}
                >
                  REQUISITOS: {upgrade.requirements}
                </p>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 10,
                  color: "rgba(255,255,255,0.65)"
                }}
              >
                <span>
                  CUSTO: {Number(upgrade.cost_scrap ?? 0)} SUCATA
                </span>

                <span>
                  {quantity} / {maximum} INSTALADAS
                </span>
              </div>

              {preinstalled && (
                <span
                  style={{
                    fontSize: 10,
                    color: "#aaa"
                  }}
                >
                  <Lock size={11} style={{ verticalAlign: "middle" }} />{" "}
                  PRÉ-INSTALADA DE FÁBRICA
                </span>
              )}

              {!admin && (
                <button
                  type="button"
                  disabled={unavailable || submitting === code}
                  onClick={() => requestUpgrade(upgrade)}
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "10px 8px",
                    border: "1px solid rgba(255,255,255,0.18)",
                    borderRadius: 4,
                    background: unavailable
                      ? "rgba(255,255,255,0.04)"
                      : "#8d2525",
                    color: unavailable
                      ? "rgba(255,255,255,0.4)"
                      : "#fff",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.7,
                    cursor: unavailable ? "not-allowed" : "pointer"
                  }}
                >
                  {submitting === code ? (
                    "ENVIANDO..."
                  ) : preinstalled ? (
                    "PRÉ-INSTALADA"
                  ) : pending ? (
                    "SOLICITAÇÃO PENDENTE"
                  ) : reachedMaximum ? (
                    "LIMITE ATINGIDO"
                  ) : reachedGlobalLimit ? (
                    "LIMITE DA VAN ATINGIDO"
                  ) : (
                    <>
                      <Send size={13} />
                      SOLICITAR MELHORIA
                    </>
                  )}
                </button>
              )}

              {admin && (
                <span
                  style={{
                    fontSize: 10,
                    color: "rgba(255,255,255,0.45)"
                  }}
                >
                  GERENCIAMENTO PELO PAINEL ADMINISTRATIVO
                </span>
              )}
            </article>
          );
        })}
      </div>

      {requestItems.length > 0 && (
        <div style={{ display: "grid", gap: 9 }}>
          <h3
            style={{
              fontSize: 12,
              letterSpacing: 1,
              margin: "8px 0 0"
            }}
          >
            SOLICITAÇÕES RECENTES
          </h3>

          {requestItems.map((request, index) => {
            const upgrade = catalogItems.find(
              (item) => item.code === request.upgrade_code
            );

            const status = String(request.status ?? "unknown");

            return (
              <div
                key={String(request.id ?? index)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: 11,
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 5
                }}
              >
                <div>
                  <strong style={{ fontSize: 11 }}>
                    {upgrade?.name ?? request.upgrade_code}
                  </strong>

                  {request.request_note && (
                    <p
                      style={{
                        fontSize: 10,
                        color: "rgba(255,255,255,0.5)",
                        margin: "4px 0 0"
                      }}
                    >
                      {request.request_note}
                    </p>
                  )}
                </div>

                <span
                  style={{
                    fontSize: 9,
                    textAlign: "right",
                    color:
                      status === "approved"
                        ? "#65b984"
                        : status === "rejected"
                          ? "#d77b7b"
                          : "#d2ad75"
                  }}
                >
                  {statusLabel(status)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function VanControls({
  data,
  errors,
  role,
  loading,
  selectedZone,
  notice,
  setNotice,
  stateSummary
}: {
  data: VanData;
  errors: Partial<Record<VanTableKey, string>>;
  role: string | null;
  loading: boolean;
  selectedZone: VanZone | null;
  notice: string;
  setNotice: (value: string) => void;
  stateSummary: StateSummary;
}) {
  const router = useRouter();

  const [active, setActive] = useState("condition");
  const [submittedCodes, setSubmittedCodes] = useState<string[]>([]);

  const admin = role === "admin";

  const hpLow =
    stateSummary.hp !== null &&
    stateSummary.hpMax !== null &&
    stateSummary.hp <= stateSummary.hpMax / 2;

  const zoneTable: Partial<Record<VanZone, VanTableKey>> = {
    driver: "van_state",
    passengers: "van_state",
    operations: "van_events",
    storage: "van_inventory",
    equipment: "van_food"
  };

  const contextualRows = selectedZone
    ? data[zoneTable[selectedZone] ?? "van_state"]
    : [];

  function openAdminPanel() {
    if (!admin) {
      setNotice("ACESSO RESTRITO AO MESTRE.");
      return;
    }

    router.push("/van/controle");
  }

  return (
    <aside
      className={styles.controls}
      aria-label="Informações e controles da van"
    >
      <div className={styles.metrics}>
        <div className={styles.metricMain}>
          <span className={styles.metricLabel}>
            INTEGRIDADE
          </span>

          <strong
            className={
              hpLow
                ? styles.metricDanger
                : styles.metricValue
            }
          >
            {stateSummary.hp ?? "—"}
            <small>
              {" "} / {stateSummary.hpMax ?? "—"} PV
            </small>
          </strong>

          <div className={styles.meter}>
            <i
              style={{
                width: `${
                  stateSummary.hp !== null &&
                  stateSummary.hpMax
                    ? Math.max(
                        0,
                        Math.min(
                          100,
                          (stateSummary.hp /
                            stateSummary.hpMax) *
                            100
                        )
                      )
                    : 0
                }%`
              }}
            />
          </div>

          {hpLow && (
            <span className={styles.warningText}>
              INTEGRIDADE NA METADE OU ABAIXO
            </span>
          )}
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            COMBUSTÍVEL
          </span>

          <strong>
            {stateSummary.fuel ?? "—"}
            <small>
              d6 / {stateSummary.fuelMax ?? "—"}d6
            </small>
          </strong>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            DEFESA FINAL
          </span>

          <strong>
            {stateSummary.defense ?? "—"}
          </strong>

          <small>
            BASE {stateSummary.defenseBase ?? "—"} + AGI{" "}
            {stateSummary.driverAgi ?? "—"} + MELHORIAS
          </small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            RESISTÊNCIA A DANO
          </span>

          <strong>
            {stateSummary.rd ?? "—"}
          </strong>

          <small>
            RD TOTAL DA VAN
          </small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            SUCATA
          </span>

          <strong>
            {stateSummary.scrapCount ?? "—"}

            <small>
              {" "}/ {stateSummary.scrapCapacity ?? "—"}
            </small>
          </strong>

          <small>
            CAPACIDADE TOTAL
          </small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            PASSAGEIROS
          </span>

          <strong>
            {stateSummary.seatsMax ?? "—"}
            <small> ASSENTOS</small>
          </strong>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            ARMAZENAMENTO
          </span>

          <strong>
            {stateSummary.storageCapacity ?? "—"}
            <small> ESPAÇOS</small>
          </strong>
        </div>
      </div>

      <div className={styles.roleLine}>
        <span
          className={
            admin
              ? styles.adminBadge
              : styles.playerBadge
          }
        >
          {admin
            ? "ADMINISTRADOR"
            : role === "operator"
              ? "JOGADOR"
              : "PAPEL NÃO CONFIRMADO"}
        </span>

        <span>DADOS COMPARTILHADOS · SUPABASE</span>
      </div>

      <nav
        className={styles.sectionNav}
        aria-label="Painéis da van"
      >
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={
              active === section.id
                ? styles.sectionActive
                : styles.sectionButton
            }
            onClick={() => setActive(section.id)}
          >
            <section.icon size={14} />
            <span>{section.title}</span>
          </button>
        ))}
      </nav>

      <div className={styles.detailArea}>
        {selectedZone && (
          <div className={styles.contextHeader}>
            <span>SETOR INTERNO</span>

            <strong>
              {selectedZone.toUpperCase()}
            </strong>

            <p>
              Dados relacionados ao setor são apresentados
              sem alterar o estado compartilhado.
            </p>

            <RecordList rows={contextualRows} />
          </div>
        )}

        {sections
          .filter((section) => section.id === active)
          .map((section) => {
            const Icon = section.icon;

            const tableRows =
              section.id === "requests"
                ? [
                    ...data.van_upgrade_requests,
                    ...data.van_repairs
                  ]
                : data[section.table];

            const relatedTables: VanTableKey[] =
              section.id === "upgrades"
                ? [
                    "van_upgrade_catalog",
                    "van_upgrades",
                    "van_upgrade_requests"
                  ]
                : section.id === "requests"
                  ? [
                      "van_upgrade_requests",
                      "van_repairs"
                    ]
                  : [section.table];

            const failedTables = relatedTables.filter(
              (table) => errors[table]
            );

            const hasAdminAction = [
              "upgrades",
              "repairs",
              "food",
              "inventory",
              "condition"
            ].includes(section.id);

            return (
              <section
                key={section.id}
                className={styles.detailSection}
              >
                <div className={styles.detailHeading}>
                  <Icon size={16} />

                  <div>
                    <span className={styles.eyebrow}>
                      REGISTRO COMPARTILHADO
                    </span>

                    <h2>{section.title}</h2>
                  </div>
                </div>

                {section.id === "upgrades" && (
                  <>
                    {failedTables.length > 0 &&
                      failedTables.map((table) => (
                        <div
                          className={styles.dataError}
                          key={table}
                        >
                          <AlertTriangle size={16} />

                          <div>
                            <strong>
                              {table.toUpperCase()} — LEITURA
                              BLOQUEADA OU INDISPONÍVEL
                            </strong>

                            <p>{errors[table]}</p>
                          </div>
                        </div>
                      ))}

                    {loading ? (
                      <p className={styles.emptyData}>
                        CONSULTANDO SUPABASE…
                      </p>
                    ) : failedTables.length > 0 ? (
                      <p className={styles.emptyData}>
                        NÃO FOI POSSÍVEL CARREGAR O CATÁLOGO COMPLETO.
                      </p>
                    ) : (
                      <UpgradeCatalog
                        catalog={data.van_upgrade_catalog}
                        installed={data.van_upgrades}
                        requests={[
                          ...data.van_upgrade_requests,
                          ...submittedCodes.map((code) => ({
                            upgrade_code: code,
                            status: "pending"
                          }))
                        ]}
                        role={role}
                        onNotice={setNotice}
                        onSubmitted={(code) => {
                          setSubmittedCodes((previous) =>
                            previous.includes(code)
                              ? previous
                              : [...previous, code]
                          );
                        }}
                      />
                    )}
                  </>
                )}

                {section.id !== "upgrades" && (
                  <>
                    {section.id === "requests" && (
                      <p className={styles.subheading}>
                        MELHORIAS · REPAROS
                      </p>
                    )}

                    {failedTables.length > 0 &&
                      failedTables.map((table) => (
                        <div
                          className={styles.dataError}
                          key={table}
                        >
                          <AlertTriangle size={16} />

                          <div>
                            <strong>
                              {table.toUpperCase()} — LEITURA
                              BLOQUEADA OU INDISPONÍVEL
                            </strong>

                            <p>{errors[table]}</p>
                          </div>
                        </div>
                      ))}

                    {loading ? (
                      <p className={styles.emptyData}>
                        CONSULTANDO SUPABASE…
                      </p>
                    ) : (
                      <RecordList rows={tableRows} />
                    )}

                    {section.note && (
                      <p className={styles.policyNote}>
                        {section.note}
                      </p>
                    )}
                  </>
                )}

                {hasAdminAction && (
                  <div className={styles.blockedActions}>
                    {admin ? (
                      <button
                        type="button"
                        onClick={openAdminPanel}
                        title="Abrir controle administrativo da Van"
                      >
                        CONTROLE ADMINISTRATIVO
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="Acesso restrito ao administrador."
                      >
                        SOLICITAR / GERENCIAR
                      </button>
                    )}

                    <span>
                      {admin
                        ? "ACESSO AO PAINEL ADMINISTRATIVO"
                        : "LEITURA DISPONÍVEL · GRAVAÇÃO BLOQUEADA PELA INTEGRAÇÃO"}
                    </span>
                  </div>
                )}
              </section>
            );
          })}

        {notice && (
          <div
            className={styles.inlineNotice}
            role="status"
          >
            {notice}
          </div>
        )}
      </div>
    </aside>
  );
}
