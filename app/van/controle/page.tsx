
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const TABLES = [
  { id: "van_state", name: "CONDIÇÃO" },
  { id: "van_defects", name: "DEFEITOS" },
  { id: "van_upgrade_catalog", name: "CATÁLOGO DE MELHORIAS" },
  { id: "van_upgrades", name: "MELHORIAS INSTALADAS" },
  { id: "van_upgrade_requests", name: "SOLICITAÇÕES" },
  { id: "van_inventory", name: "INVENTÁRIO" },
  { id: "van_food", name: "FRIGOBAR" },
  { id: "van_repairs", name: "REPAROS" },
  { id: "van_events", name: "HISTÓRICO" }
] as const;

type TableId = (typeof TABLES)[number]["id"];
type Row = Record<string, unknown>;
type SupabaseClient = NonNullable<typeof supabase>;

const EMPTY_RECORDS: Record<TableId, Row[]> = {
  van_state: [],
  van_defects: [],
  van_upgrade_catalog: [],
  van_upgrades: [],
  van_upgrade_requests: [],
  van_inventory: [],
  van_food: [],
  van_repairs: [],
  van_events: []
};

export default function VanAdminPage() {
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<TableId>("van_state");

  const [records, setRecords] = useState<Record<TableId, Row[]>>(
    EMPTY_RECORDS
  );

  const [errors, setErrors] = useState<
    Partial<Record<TableId, string>>
  >({});

  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      setLoading(false);
      return;
    }

    const db: SupabaseClient = client;

    setLoading(true);
    setNotice("");

    try {
      const results = await Promise.all(
        TABLES.map(({ id }) => db.from(id).select("*"))
      );

      const nextErrors: Partial<Record<TableId, string>> = {};
      const nextRecords = { ...EMPTY_RECORDS };

      TABLES.forEach(({ id }, index) => {
        const result = results[index];

        if (result.error) {
          nextErrors[id] = result.error.message;
        } else {
          nextRecords[id] = (result.data ?? []) as Row[];
        }
      });

      setRecords(nextRecords);
      setErrors(nextErrors);
    } catch (error) {
      console.error("Erro ao consultar dados da Van:", error);

      setNotice(
        error instanceof Error
          ? error.message
          : "ERRO INESPERADO AO CONSULTAR O BANCO."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      setLoading(false);
      return;
    }

    const db: SupabaseClient = client;
    let cancelled = false;

    async function initialize() {
      try {
        const { data: userData, error: userError } =
          await db.auth.getUser();

        if (cancelled) return;

        if (userError || !userData.user) {
          router.replace("/login");
          return;
        }

        const { data: role, error: roleError } =
          await db.rpc("current_user_role");

        if (cancelled) return;

        if (roleError || role !== "admin") {
          router.replace("/van");
          return;
        }

        setReady(true);

        await loadData();
      } catch (error) {
        if (cancelled) return;

        console.error("Erro na validação administrativa:", error);

        setNotice(
          error instanceof Error
            ? error.message
            : "NÃO FOI POSSÍVEL VALIDAR O ACESSO."
        );

        setLoading(false);
      }
    }

    void initialize();

    const {
      data: { subscription }
    } = db.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.replace("/login");
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [router, loadData]);

  function readable(value: unknown): string {
    if (value === null || value === undefined || value === "") {
      return "—";
    }

    if (typeof value === "object") {
      try {
        return JSON.stringify(value);
      } catch {
        return "[DADO NÃO DISPONÍVEL]";
      }
    }

    if (typeof value === "boolean") {
      return value ? "SIM" : "NÃO";
    }

    return String(value);
  }

  if (!ready) {
    return (
      <section className="content-page">
        <div className="eyebrow">
          AUSC // RESTRICTED ACCESS
        </div>

        <h1>CONTROLE ADMINISTRATIVO DA VAN</h1>

        <p className="lead">
          {notice || "VALIDANDO CREDENCIAIS..."}
        </p>
      </section>
    );
  }

  const selectedTable = TABLES.find(
    (table) => table.id === active
  )!;

  return (
    <section className="content-page">
      <div className="eyebrow">
        AUSC // TRANSPORT UNIT // COMMAND
      </div>

      <h1>CONTROLE ADMINISTRATIVO DA VAN</h1>

      <p className="lead">
        GERENCIAMENTO CENTRALIZADO · ACESSO RESTRITO AO MESTRE
      </p>

      <div className="admin-notice">
        ALTERAÇÕES NESTA ÁREA AFETARÃO OS DADOS COMPARTILHADOS DA VAN.
      </div>

      {notice && (
        <div className="admin-notice">
          {notice}
        </div>
      )}

      <button
        className="primary-action"
        onClick={() => router.push("/van")}
        style={{ marginBottom: 24 }}
      >
        VOLTAR À GARAGEM
      </button>

      <div className="admin-grid">
        {TABLES.map((table) => (
          <button
            key={table.id}
            className="admin-card"
            onClick={() => setActive(table.id)}
            style={{
              textAlign: "left",
              cursor: "pointer",
              border:
                active === table.id
                  ? "1px solid #b02c2c"
                  : undefined
            }}
          >
            <h2>{table.name}</h2>

            <strong>{records[table.id].length}</strong>

            <p>REGISTROS CADASTRADOS</p>
          </button>
        ))}
      </div>

      <div style={{ marginTop: 35 }}>
        <div className="eyebrow">
          DATABASE MANAGEMENT
        </div>

        <h2>{selectedTable.name}</h2>

        <button
          className="primary-action"
          onClick={() => void loadData()}
          disabled={loading}
        >
          {loading ? "CONSULTANDO..." : "ATUALIZAR DADOS"}
        </button>

        {errors[active] && (
          <div className="admin-notice">
            FALHA NA LEITURA: {errors[active]}
          </div>
        )}

        {loading ? (
          <p className="lead">
            CONSULTANDO BANCO DE DADOS...
          </p>
        ) : records[active].length === 0 ? (
          <div className="empty-state">
            <p>NENHUM REGISTRO ENCONTRADO.</p>
          </div>
        ) : (
          <div className="admin-grid">
            {records[active].map((record, index) => (
              <article
                className="admin-card"
                key={String(
                  record.id ?? record.code ?? index
                )}
              >
                <div className="eyebrow">
                  REGISTRO {String(index + 1).padStart(2, "0")}
                </div>

                {Object.entries(record).map(([key, value]) => (
                  <div
                    key={key}
                    style={{
                      padding: "8px 0",
                      borderBottom:
                        "1px solid rgba(255,255,255,0.08)"
                    }}
                  >
                    <small style={{ color: "#a99b7b" }}>
                      {key.replaceAll("_", " ").toUpperCase()}
                    </small>

                    <p style={{ overflowWrap: "anywhere" }}>
                      {readable(value)}
                    </p>
                  </div>
                ))}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
