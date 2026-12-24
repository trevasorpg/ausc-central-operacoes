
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
  Wrench
} from "lucide-react";

import type {
  VanData,
  VanRow
} from "@/components/van/VanExperience";

import type {
  VanZone
} from "@/components/van/VanStage";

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
  seatsMax: number | null;
  storageCapacity: number | null;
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
    note: "Solicitações e instalações são exibidas separadamente."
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

  const admin = role === "admin";
  const state = data.van_state[0];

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
            {stateSummary.driverAgi ?? "—"}
          </small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>
            SUCATA
          </span>

          <strong>
            {state?.scrap_count === undefined
              ? "—"
              : readable(state.scrap_count)}

            <small>
              {" "}/{" "}
              {state?.scrap_capacity === undefined
                ? "—"
                : readable(state.scrap_capacity)}
            </small>
          </strong>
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
              section.id === "upgrades"
                ? [
                    ...data.van_upgrade_catalog,
                    ...data.van_upgrades
                  ]
                : section.id === "requests"
                  ? [
                      ...data.van_upgrade_requests,
                      ...data.van_repairs
                    ]
                  : data[section.table];

            const relatedTables: VanTableKey[] =
              section.id === "upgrades"
                ? [
                    "van_upgrade_catalog",
                    "van_upgrades"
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
                  <p className={styles.subheading}>
                    CATÁLOGO · INSTALADAS
                  </p>
                )}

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
