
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

type ConditionForm = {
  hp_current: string;
  hp_max: string;
  rd: string;
  base_defense: string;
  driver_agi: string;
  seats_max: string;
  storage_capacity: string;
  scrap_count: string;
  scrap_capacity: string;
};

const EMPTY_FORM: ConditionForm = {
  hp_current: "",
  hp_max: "",
  rd: "",
  base_defense: "",
  driver_agi: "",
  seats_max: "",
  storage_capacity: "",
  scrap_count: "",
  scrap_capacity: ""
};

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

function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function VanAdminPage() {
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState<TableId>("van_state");

  const [records, setRecords] = useState<Record<TableId, Row[]>>(
    EMPTY_RECORDS
  );

  const [errors, setErrors] = useState<
    Partial<Record<TableId, string>>
  >({});

  const [notice, setNotice] = useState("");
  const [damageAmount, setDamageAmount] = useState("0");
  const [form, setForm] = useState<ConditionForm>(EMPTY_FORM);

  const stateRecord = records.van_state[0];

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

  useEffect(() => {
    if (!stateRecord) return;

    setForm({
      hp_current: String(stateRecord.hp_current ?? 0),
      hp_max: String(stateRecord.hp_max ?? 150),
      rd: String(stateRecord.rd ?? 0),
      base_defense: String(stateRecord.base_defense ?? 0),
      driver_agi: String(stateRecord.driver_agi ?? 0),
      seats_max: String(stateRecord.seats_max ?? 8),
      storage_capacity: String(stateRecord.storage_capacity ?? 10),
      scrap_count: String(stateRecord.scrap_count ?? 0),
      scrap_capacity: String(stateRecord.scrap_capacity ?? 10)
    });
  }, [stateRecord]);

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

  function updateField(
    field: keyof ConditionForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function persistCondition(
    overrides: Partial<ConditionForm> = {},
    successMessage = "CONDIÇÃO DA VAN ATUALIZADA."
  ) {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      return;
    }

    if (!stateRecord) {
      setNotice("NÃO FOI ENCONTRADO O REGISTRO DA VAN.");
      return;
    }

    const db: SupabaseClient = client;

    const values = { ...form, ...overrides };

    const hpMax = Math.max(0, numberValue(values.hp_max));
    const hpCurrent = Math.min(
      hpMax,
      Math.max(0, numberValue(values.hp_current))
    );

    const payload = {
      hp_current: hpCurrent,
      hp_max: hpMax,
      rd: Math.max(0, numberValue(values.rd)),
      base_defense: Math.max(0, numberValue(values.base_defense)),
      driver_agi: numberValue(values.driver_agi),
      seats_max: Math.max(0, numberValue(values.seats_max)),
      storage_capacity: Math.max(
        0,
        numberValue(values.storage_capacity)
      ),
      scrap_count: Math.max(0, numberValue(values.scrap_count)),
      scrap_capacity: Math.max(
        0,
        numberValue(values.scrap_capacity)
      )
    };

    if (payload.scrap_count > payload.scrap_capacity) {
      setNotice(
        "A QUANTIDADE DE SUCATAS NÃO PODE ULTRAPASSAR A CAPACIDADE."
      );
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { error } = await db
        .from("van_state")
        .update({
          ...payload,
          updated_at: new Date().toISOString()
        })
        .eq("id", stateRecord.id);

      if (error) {
        throw error;
      }

      const { data: userData } = await db.auth.getUser();

      const { error: historyError } = await db
        .from("van_events")
        .insert({
          event_type: "admin_condition_update",
          description: successMessage,
          event_data: payload,
          actor_id: userData.user?.id ?? null
        });

      setForm({
        hp_current: String(payload.hp_current),
        hp_max: String(payload.hp_max),
        rd: String(payload.rd),
        base_defense: String(payload.base_defense),
        driver_agi: String(payload.driver_agi),
        seats_max: String(payload.seats_max),
        storage_capacity: String(payload.storage_capacity),
        scrap_count: String(payload.scrap_count),
        scrap_capacity: String(payload.scrap_capacity)
      });

      await loadData();

      setNotice(
        historyError
          ? `${successMessage} AVISO: NÃO FOI POSSÍVEL REGISTRAR NO HISTÓRICO.`
          : successMessage
      );
    } catch (error) {
      console.error("Erro ao atualizar condição da Van:", error);

      setNotice(
        error instanceof Error
          ? `FALHA AO SALVAR: ${error.message}`
          : "FALHA AO SALVAR AS ALTERAÇÕES."
      );
    } finally {
      setSaving(false);
    }
  }

  // DANO RECEBIDO - RD = DANO EFETIVO
  async function applyDamage() {
    const damage = Math.floor(numberValue(damageAmount));

    if (damage <= 0) {
      setNotice("INFORME UMA QUANTIDADE DE DANO MAIOR QUE ZERO.");
      return;
    }

    const currentHp = numberValue(form.hp_current);
    const rd = Math.max(0, numberValue(form.rd));

    const effectiveDamage = Math.max(0, damage - rd);
    const newHp = Math.max(0, currentHp - effectiveDamage);

    await persistCondition(
      { hp_current: String(newHp) },
      `DANO RECEBIDO: ${damage} | RD: ${rd} | DANO EFETIVO: ${effectiveDamage} | VIDA RESTANTE: ${newHp} PV.`
    );

    setDamageAmount("0");
  }

  const selectedTable = TABLES.find(
    (table) => table.id === active
  )!;

  const totalDefense =
    numberValue(form.base_defense) +
    numberValue(form.driver_agi);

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

      {active === "van_state" && (
        <div style={{ marginTop: 35 }}>
          <div className="eyebrow">
            VEHICLE CONDITION // ADMIN CONTROL
          </div>

          <h2>CONDIÇÃO GERAL DA VAN</h2>

          {loading ? (
            <p className="lead">CONSULTANDO DADOS...</p>
          ) : !stateRecord ? (
            <div className="empty-state">
              <p>NENHUM REGISTRO DE CONDIÇÃO ENCONTRADO.</p>
              <p>
                É necessário existir um registro na tabela van_state
                para utilizar este painel.
              </p>
            </div>
          ) : (
            <>
              <div className="admin-grid">
                <article className="admin-card">
                  <div className="eyebrow">INTEGRIDADE ATUAL</div>
                  <strong>
                    {form.hp_current || "0"} / {form.hp_max || "0"}
                  </strong>
                  <p>PONTOS DE VIDA</p>
                </article>

                <article className="admin-card">
                  <div className="eyebrow">DEFESA TOTAL</div>
                  <strong>{totalDefense}</strong>
                  <p>
                    BASE {form.base_defense || "0"} + AGI{" "}
                    {form.driver_agi || "0"}
                  </p>
                </article>

                <article className="admin-card">
                  <div className="eyebrow">REDUÇÃO DE DANO</div>
                  <strong>{form.rd || "0"}</strong>
                  <p>RD ATUAL</p>
                </article>

                <article className="admin-card">
                  <div className="eyebrow">COMBUSTÍVEL</div>
                  <strong>{readable(stateRecord.fuel_dice)}d6</strong>
                  <p>
                    LIMITE: {readable(stateRecord.fuel_dice_max)}d6
                  </p>
                  <small>
                    CONSULTA APENAS. A MECÂNICA DE COMBUSTÍVEL
                    NÃO É ALTERADA NESTA ETAPA.
                  </small>
                </article>
              </div>

              <div className="admin-card" style={{ marginTop: 24 }}>
                <h2>VIDA E INTEGRIDADE</h2>

                <div style={{ margin: "18px 0" }}>
                  <label>VIDA ATUAL</label>
                  <input
                    type="number"
                    min="0"
                    max={form.hp_max}
                    value={form.hp_current}
                    onChange={(event) =>
                      updateField("hp_current", event.target.value)
                    }
                  />
                </div>

                <div style={{ margin: "18px 0" }}>
                  <label>VIDA MÁXIMA</label>
                  <input
                    type="number"
                    min="1"
                    value={form.hp_max}
                    onChange={(event) =>
                      updateField("hp_max", event.target.value)
                    }
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap",
                    marginTop: 18
                  }}
                >
                  <button
                    className="primary-action"
                    disabled={saving}
                    onClick={() =>
                      void persistCondition(
                        { hp_current: form.hp_max },
                        "VIDA DA VAN RESTAURADA AO MÁXIMO."
                      )
                    }
                  >
                    RESTAURAR VIDA AO MÁXIMO
                  </button>

                  <button
                    className="primary-action"
                    disabled={saving}
                    onClick={() =>
                      void persistCondition(
                        { hp_current: "0" },
                        "VIDA DA VAN ZERADA."
                      )
                    }
                  >
                    ZERAR VIDA DA VAN
                  </button>
                </div>
              </div>

              <div className="admin-card" style={{ marginTop: 20 }}>
                <h2>APLICAR DANO</h2>

                <p>
                  Informe quanto dano a Van recebeu. A RD será
                  descontada automaticamente antes de reduzir a vida.
                </p>

                <label>QUANTIDADE DE DANO</label>
                <input
                  type="number"
                  min="1"
                  value={damageAmount}
                  onChange={(event) =>
                    setDamageAmount(event.target.value)
                  }
                />

                <button
                  className="primary-action"
                  disabled={saving}
                  onClick={() => void applyDamage()}
                  style={{ marginTop: 15 }}
                >
                  {saving ? "APLICANDO..." : "APLICAR DANO"}
                </button>
              </div>

              <div className="admin-card" style={{ marginTop: 20 }}>
                <h2>ATRIBUTOS DO VEÍCULO</h2>

                <div className="admin-grid">
                  <div>
                    <label>REDUÇÃO DE DANO</label>
                    <input
                      type="number"
                      min="0"
                      value={form.rd}
                      onChange={(event) =>
                        updateField("rd", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>DEFESA-BASE</label>
                    <input
                      type="number"
                      min="0"
                      value={form.base_defense}
                      onChange={(event) =>
                        updateField("base_defense", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>AGILIDADE DO MOTORISTA</label>
                    <input
                      type="number"
                      value={form.driver_agi}
                      onChange={(event) =>
                        updateField("driver_agi", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>DEFESA TOTAL CALCULADA</label>
                    <input
                      type="number"
                      value={totalDefense}
                      readOnly
                    />
                  </div>

                  <div>
                    <label>CAPACIDADE DE OCUPAÇÃO</label>
                    <input
                      type="number"
                      min="0"
                      value={form.seats_max}
                      onChange={(event) =>
                        updateField("seats_max", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>ESPAÇOS DO ARMAZÉM PRINCIPAL</label>
                    <input
                      type="number"
                      min="0"
                      value={form.storage_capacity}
                      onChange={(event) =>
                        updateField("storage_capacity", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>SUCATAS DISPONÍVEIS</label>
                    <input
                      type="number"
                      min="0"
                      value={form.scrap_count}
                      onChange={(event) =>
                        updateField("scrap_count", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>CAPACIDADE MÁXIMA DE SUCATAS</label>
                    <input
                      type="number"
                      min="0"
                      value={form.scrap_capacity}
                      onChange={(event) =>
                        updateField("scrap_capacity", event.target.value)
                      }
                    />
                  </div>
                </div>
              </div>

              <button
                className="primary-action"
                disabled={saving}
                onClick={() => void persistCondition()}
                style={{ marginTop: 24 }}
              >
                {saving ? "SALVANDO..." : "SALVAR TODAS AS ALTERAÇÕES"}
              </button>
            </>
          )}
        </div>
      )}

      {active !== "van_state" && (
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
      )}
    </section>
  );
}
