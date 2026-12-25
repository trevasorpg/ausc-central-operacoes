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

type DefectDefinition = {
  code: string;
  name: string;
  max: number;
  description: string;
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

const PERMANENT_UPGRADES = [
  "computer",
  "minibar",
  "reclining_seats"
];

const DEFECTS: DefectDefinition[] = [
  {
    code: "perda_total",
    name: "Perda Total",
    max: 1,
    description:
      "A Van fica completamente inoperante. Não pode realizar viagens. Exige um interlúdio longo para reparo especial, com custo-base de 15 sucatas. Na oficina da AUSC, o custo em sucatas é dispensado, mas o interlúdio continua obrigatório. Não existe teste para religar a Van."
  },
  {
    code: "freio_defeituoso",
    name: "Freio Defeituoso",
    max: 1,
    description:
      "Ao frear, o mestre pode exigir Pilotagem DT 20. Em caso de falha, o veículo percorre metade do deslocamento adicional antes de parar. Efeito informativo: o aplicativo não aplica penalidades automaticamente."
  },
  {
    code: "pneu_furado",
    name: "Pneu Furado",
    max: 4,
    description:
      "Cada pneu furado representa -1d20 em Pilotagem e -3m de deslocamento. Limite físico: quatro pneus. Efeito informativo: o aplicativo não altera testes ou deslocamento automaticamente."
  },
  {
    code: "suspensao_danificada",
    name: "Suspensão Danificada",
    max: 1,
    description:
      "Ao atravessar terreno difícil, o mestre pode aplicar 2d6 de dano por rodada. O mestre realiza a rolagem manualmente. O aplicativo não rola esse dano."
  },
  {
    code: "motor_superaquecido",
    name: "Motor Superaquecido",
    max: 1,
    description:
      "Quando percorrer pelo menos metade do deslocamento na rodada, o mestre deve rolar 1d6. Se o resultado for ímpar, o defeito deve ser substituído por Perda Total. O aplicativo não realiza essa rolagem."
  },
  {
    code: "tanque_furado",
    name: "Tanque Furado",
    max: 3,
    description:
      "Cada ocorrência faz um dado de combustível ser considerado resultado 1 automático em cada rolagem de consumo. Limite: três ocorrências. A quarta ocorrência provoca a explosão completa da Van. O mestre realiza manualmente todas as rolagens de dano da explosão."
  },
  {
    code: "portas_danificadas",
    name: "Portas Danificadas",
    max: 3,
    description:
      "Em manobras evasivas, o mestre pode exigir Reflexos DT 20. Em caso de falha, o personagem cai para fora, sofre 2d6 de dano e fica caído. Limite físico: três portas. Efeito informativo."
  },
  {
    code: "farois_quebrados",
    name: "Faróis Quebrados",
    max: 1,
    description:
      "Dirigir no escuro equivale a dirigir cego. Efeito informativo: o aplicativo não aplica penalidades automaticamente."
  }
];

function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function VanAdminPage() {
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [reviewingRequest, setReviewingRequest] = useState<string | null>(null);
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
  const isDestroyed = stateRecord?.destroyed === true;

  const activeDefectCount = records.van_defects.filter(
    (record) => numberValue(record.quantity) > 0
  ).length;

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

    if (isDestroyed) {
      setNotice(
        "A VAN ESTÁ DESTRUÍDA. INTRODUZA UMA NOVA VAN ANTES DE ALTERAR SUA CONDIÇÃO."
      );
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

      if (error) throw error;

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

  // ADICIONA OU REMOVE MANUALMENTE UMA OCORRÊNCIA DE DEFEITO.
  async function changeDefect(
    defect: DefectDefinition,
    action: "add" | "remove"
  ) {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      return;
    }

    if (isDestroyed) {
      setNotice(
        "A VAN ESTÁ DESTRUÍDA. INTRODUZA UMA NOVA VAN ANTES DE ALTERAR OS DEFEITOS."
      );
      return;
    }

    if (saving) return;

    const db: SupabaseClient = client;

    setSaving(true);
    setNotice("");

    try {
      const { data: userData, error: userError } =
        await db.auth.getUser();

      if (userError) throw userError;

      const actorId = userData.user?.id ?? null;

      const { data: existing, error: selectError } = await db
        .from("van_defects")
        .select("*")
        .eq("defect_code", defect.code)
        .maybeSingle();

      if (selectError) throw selectError;

      const currentQuantity = existing
        ? Math.max(0, numberValue(existing.quantity))
        : 0;

      let newQuantity = currentQuantity;

      if (action === "add") {
        if (currentQuantity >= defect.max) {
          setNotice(
            `${defect.name.toUpperCase()}: LIMITE MÁXIMO DE ${defect.max} OCORRÊNCIA(S) ATINGIDO.`
          );
          return;
        }

        newQuantity = currentQuantity + 1;

        if (existing) {
          const { error: updateError } = await db
            .from("van_defects")
            .update({
              quantity: newQuantity,
              updated_at: new Date().toISOString(),
              updated_by: actorId
            })
            .eq("id", existing.id);

          if (updateError) throw updateError;
        } else {
          const { error: insertError } = await db
            .from("van_defects")
            .insert({
              defect_code: defect.code,
              defect_name: defect.name,
              quantity: newQuantity,
              max_quantity: defect.max,
              description: defect.description,
              updated_by: actorId
            });

          if (insertError) throw insertError;
        }
      } else {
        if (!existing || currentQuantity <= 0) {
          setNotice(
            `${defect.name.toUpperCase()}: NÃO EXISTE NENHUMA OCORRÊNCIA PARA REMOVER.`
          );
          return;
        }

        newQuantity = currentQuantity - 1;

        if (newQuantity === 0) {
          const { error: deleteError } = await db
            .from("van_defects")
            .delete()
            .eq("id", existing.id);

          if (deleteError) throw deleteError;
        } else {
          const { error: updateError } = await db
            .from("van_defects")
            .update({
              quantity: newQuantity,
              updated_at: new Date().toISOString(),
              updated_by: actorId
            })
            .eq("id", existing.id);

          if (updateError) throw updateError;
        }
      }

      const actionName =
        action === "add" ? "ADICIONADO" : "REMOVIDO";

      const description =
        newQuantity === 0
          ? `${defect.name.toUpperCase()} REMOVIDO COMPLETAMENTE DO REGISTRO MANUAL.`
          : `${actionName}: ${defect.name.toUpperCase()} (${newQuantity}/${defect.max}).`;

      const { error: historyError } = await db
        .from("van_events")
        .insert({
          event_type:
            action === "add"
              ? "admin_defect_added"
              : "admin_defect_removed",
          description: `ALTERAÇÃO MANUAL DE DEFEITO: ${description}`,
          event_data: {
            manual_change: true,
            action,
            defect_code: defect.code,
            defect_name: defect.name,
            quantity_before: currentQuantity,
            quantity_after: newQuantity,
            maximum: defect.max
          },
          actor_id: actorId
        });

      await loadData();

      setNotice(
        historyError
          ? `${description} AVISO: NÃO FOI POSSÍVEL REGISTRAR NO HISTÓRICO.`
          : description
      );
    } catch (error) {
      console.error("Erro ao alterar defeito manualmente:", error);

      setNotice(
        error instanceof Error
          ? `FALHA AO ALTERAR DEFEITO: ${error.message}`
          : "NÃO FOI POSSÍVEL ALTERAR O DEFEITO."
      );
    } finally {
      setSaving(false);
    }
  }

  // PROCESSAMENTO DO DANO E DA ROLAGEM DE DANO MASSIVO.
  async function applyDamage() {
    const client = supabase;

    if (!client || !stateRecord) {
      setNotice("NÃO FOI POSSÍVEL ACESSAR A VAN.");
      return;
    }

    if (isDestroyed) {
      setNotice("A VAN JÁ FOI DESTRUÍDA.");
      return;
    }

    const damage = Math.floor(numberValue(damageAmount));

    if (damage <= 0) {
      setNotice("INFORME UMA QUANTIDADE DE DANO MAIOR QUE ZERO.");
      return;
    }

    const db: SupabaseClient = client;

    const currentHp = numberValue(form.hp_current);
    const hpMax = Math.max(0, numberValue(form.hp_max));
    const rd = Math.max(0, numberValue(form.rd));

    const effectiveDamage = Math.max(0, damage - rd);
    const newHp = Math.max(0, currentHp - effectiveDamage);

    const massiveDamage =
      hpMax > 0 && effectiveDamage >= hpMax / 2;

    const roll = massiveDamage
      ? Math.floor(Math.random() * 8) + 1
      : null;

    const selectedDefect =
      roll !== null ? DEFECTS[roll - 1] : null;

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await db.auth.getUser();
      const actorId = userData.user?.id ?? null;

      let explosion = false;
      let defectMessage = "";

      if (selectedDefect) {
        const { data: existing, error: selectError } = await db
          .from("van_defects")
          .select("*")
          .eq("defect_code", selectedDefect.code)
          .maybeSingle();

        if (selectError) throw selectError;

        const currentQuantity = existing
          ? numberValue(existing.quantity, 0)
          : 0;

        // O quarto tanque furado provoca a explosão.
        if (
          selectedDefect.code === "tanque_furado" &&
          currentQuantity >= 3
        ) {
          explosion = true;
          defectMessage =
            "QUARTA OCORRÊNCIA DE TANQUE FURADO: EXPLOSÃO COMPLETA DA VAN.";
        } else if (!existing) {
          const { error: insertError } = await db
            .from("van_defects")
            .insert({
              defect_code: selectedDefect.code,
              defect_name: selectedDefect.name,
              quantity: 1,
              max_quantity: selectedDefect.max,
              description: selectedDefect.description,
              updated_by: actorId
            });

          if (insertError) throw insertError;

          defectMessage = `DEFEITO APLICADO: ${selectedDefect.name}.`;
        } else if (selectedDefect.code === "tanque_furado") {
          const newQuantity = Math.min(
            selectedDefect.max,
            currentQuantity + 1
          );

          const { error: updateError } = await db
            .from("van_defects")
            .update({
              quantity: newQuantity,
              updated_at: new Date().toISOString(),
              updated_by: actorId
            })
            .eq("id", existing.id);

          if (updateError) throw updateError;

          defectMessage =
            `TANQUE FURADO: ${newQuantity}/3 OCORRÊNCIAS.`;
        } else if (
          currentQuantity < selectedDefect.max &&
          selectedDefect.max > 1
        ) {
          const newQuantity = currentQuantity + 1;

          const { error: updateError } = await db
            .from("van_defects")
            .update({
              quantity: newQuantity,
              updated_at: new Date().toISOString(),
              updated_by: actorId
            })
            .eq("id", existing.id);

          if (updateError) throw updateError;

          defectMessage =
            `${selectedDefect.name}: ${newQuantity}/${selectedDefect.max}.`;
        } else {
          defectMessage =
            `${selectedDefect.name}: O DEFEITO JÁ EXISTE OU ATINGIU SEU LIMITE. NENHUM NOVO REGISTRO FOI CRIADO.`;
        }
      }

      // A explosão destrói a Van e limpa os bens transportados.
      if (explosion) {
        const { error: inventoryError } = await db
          .from("van_inventory")
          .delete()
          .gte("spaces", 0);

        if (inventoryError) throw inventoryError;

        const { error: foodError } = await db
          .from("van_food")
          .update({
            nutritive: 0,
            energetic: 0,
            quick_meal: 0,
            water: 0,
            updated_at: new Date().toISOString(),
            updated_by: actorId
          })
          .gte("id", 0);

        if (foodError) throw foodError;

        const { error: upgradesError } = await db
          .from("van_upgrades")
          .delete()
          .not(
            "upgrade_code",
            "in",
            `(${PERMANENT_UPGRADES.join(",")})`
          );

        if (upgradesError) throw upgradesError;
      }

      // Atualiza os PV e o estado de destruição.
      const { error: stateError } = await db
        .from("van_state")
        .update({
          hp_current: explosion ? 0 : newHp,
          destroyed: explosion,
          updated_at: new Date().toISOString(),
          updated_by: actorId
        })
        .eq("id", stateRecord.id);

      if (stateError) throw stateError;

      const eventDescription = [
        `DANO RECEBIDO: ${damage}`,
        `RD: ${rd}`,
        `DANO EFETIVO: ${effectiveDamage}`,
        `PV ANTERIORES: ${currentHp}`,
        `PV RESTANTES: ${explosion ? 0 : newHp}`,
        massiveDamage
          ? `DANO MASSIVO: SIM | ROLAGEM 1d8: ${roll} | ${selectedDefect?.name}`
          : "DANO MASSIVO: NÃO",
        defectMessage,
        explosion
          ? "A VAN FOI DESTRUÍDA. ITENS, ESTOQUE DO FRIGOBAR E MELHORIAS NÃO PERMANENTES FORAM PERDIDOS. AS TRÊS MELHORIAS FIXAS FORAM PRESERVADAS."
          : ""
      ]
        .filter(Boolean)
        .join(" | ");

      const { error: historyError } = await db
        .from("van_events")
        .insert({
          event_type: explosion
            ? "van_destroyed"
            : massiveDamage
              ? "massive_damage"
              : "van_damage",
          description: eventDescription,
          event_data: {
            damage,
            rd,
            effective_damage: effectiveDamage,
            hp_before: currentHp,
            hp_after: explosion ? 0 : newHp,
            massive_damage: massiveDamage,
            d8_roll: roll,
            defect_code: selectedDefect?.code ?? null,
            defect_name: selectedDefect?.name ?? null,
            explosion,
            destroyed: explosion
          },
          actor_id: actorId
        });

      await loadData();

      if (explosion) {
        setNotice(
          "A VAN EXPLODIU COMPLETAMENTE. TODOS OS ITENS E ESTOQUES FORAM PERDIDOS. AS MELHORIAS FIXAS FORAM PRESERVADAS. O MESTRE DEVE REALIZAR MANUALMENTE AS ROLAGENS DE DANO DA EXPLOSÃO: 20d6 PARA OCUPANTES E 6d6 PARA ALVOS A ALCANCE CURTO, COM REFLEXOS DT 20 PARA METADE."
        );
      } else {
        setNotice(
          `${eventDescription}${
            historyError
              ? " | AVISO: NÃO FOI POSSÍVEL REGISTRAR NO HISTÓRICO."
              : ""
          }`
        );
      }

      setDamageAmount("0");
    } catch (error) {
      console.error("Erro ao aplicar dano à Van:", error);

      setNotice(
        error instanceof Error
          ? `FALHA AO APLICAR DANO: ${error.message}`
          : "FALHA AO PROCESSAR O DANO."
      );
    } finally {
      setSaving(false);
    }
  }

  // INTRODUZ UMA NOVA VAN APÓS A DESTRUIÇÃO.
  async function replaceDestroyedVan() {
    const client = supabase;

    if (!client || !isDestroyed) {
      setNotice("NÃO EXISTE UMA VAN DESTRUÍDA PARA SUBSTITUIR.");
      return;
    }

    const confirmed = window.confirm(
      "INTRODUZIR UMA NOVA VAN? OS DADOS DA VAN DESTRUÍDA NÃO SERÃO RECUPERADOS. SOMENTE COMPUTADOR, FRIGOBAR E BANCOS RECLINÁVEIS SERÃO PRESERVADOS."
    );

    if (!confirmed) return;

    setReplacing(true);
    setNotice("");

    try {
      const { data, error } = await client.rpc(
        "admin_replace_destroyed_van"
      );

      if (error) throw error;

      await loadData();

      setNotice(
        data?.message ?? "NOVA VAN INTRODUZIDA COM SUCESSO."
      );
    } catch (error) {
      console.error("Erro ao substituir Van:", error);

      const errorData = error as {
        message?: unknown;
        details?: unknown;
        hint?: unknown;
        code?: unknown;
      };

      const errorMessage =
        typeof errorData?.message === "string"
          ? errorData.message
          : "ERRO DESCONHECIDO";

      const errorDetails =
        typeof errorData?.details === "string"
          ? ` | DETALHES: ${errorData.details}`
          : "";

      const errorHint =
        typeof errorData?.hint === "string"
          ? ` | ORIENTAÇÃO: ${errorData.hint}`
          : "";

      const errorCode =
        typeof errorData?.code === "string"
          ? ` | CÓDIGO: ${errorData.code}`
          : "";

      setNotice(
        `FALHA AO INTRODUZIR NOVA VAN: ${errorMessage}${errorDetails}${errorHint}${errorCode}`
      );
    } finally {
      setReplacing(false);
    }
  }

  // ANALISA UMA SOLICITAÇÃO DE MELHORIA.
  async function reviewUpgradeRequest(
    requestId: string,
    action: "approve" | "reject"
  ) {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      return;
    }

    if (reviewingRequest || saving) return;

    const actionLabel =
      action === "approve"
        ? "APROVAR E INSTALAR"
        : "REJEITAR";

    const confirmed = window.confirm(
      `DESEJA ${actionLabel} ESTA SOLICITAÇÃO?`
    );

    if (!confirmed) return;

    const reviewNote =
      window.prompt(
        "OBSERVAÇÃO ADMINISTRATIVA (OPCIONAL):",
        ""
      ) ?? "";

    setReviewingRequest(requestId);
    setNotice("");

    try {
      const functionName =
        action === "approve"
          ? "admin_approve_van_upgrade_request"
          : "admin_reject_van_upgrade_request";

      const { data, error } = await client.rpc(functionName, {
        p_request_id: requestId,
        p_review_note: reviewNote.trim()
      });

      if (error) throw error;

      await loadData();

      const result = data as { message?: string } | null;

      setNotice(
        result?.message ??
          (action === "approve"
            ? "MELHORIA APROVADA E INSTALADA."
            : "SOLICITAÇÃO REJEITADA.")
      );
    } catch (error) {
      console.error("Erro ao analisar solicitação:", error);

      const errorData = error as {
        message?: string;
        details?: string;
        hint?: string;
        code?: string;
      };

      setNotice(
        [
          "FALHA AO ANALISAR SOLICITAÇÃO:",
          errorData.message ?? "ERRO DESCONHECIDO",
          errorData.details,
          errorData.hint,
          errorData.code ? `CÓDIGO: ${errorData.code}` : ""
        ]
          .filter(Boolean)
          .join(" | ")
      );
    } finally {
      setReviewingRequest(null);
    }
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

            <strong>
              {table.id === "van_defects"
                ? `${activeDefectCount}/8`
                : records[table.id].length}
            </strong>

            <p>
              {table.id === "van_defects"
                ? "DEFEITOS ATIVOS"
                : "REGISTROS CADASTRADOS"}
            </p>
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
              {isDestroyed && (
                <div
                  className="admin-notice"
                  style={{
                    border: "1px solid #b02c2c",
                    marginBottom: 24
                  }}
                >
                  <h2>VAN DESTRUÍDA</h2>

                  <p>
                    ESTA UNIDADE FOI COMPLETAMENTE DESTRUÍDA.
                    NÃO PODE REALIZAR VIAGENS NEM SER REPARADA.
                  </p>

                  <p>
                    INVENTÁRIO, ESTOQUE DO FRIGOBAR E MELHORIAS
                    NÃO PERMANENTES FORAM PERDIDOS.
                  </p>

                  <p>
                    COMPUTADOR, FRIGOBAR E BANCOS RECLINÁVEIS
                    FORAM PRESERVADOS.
                  </p>

                  <button
                    className="primary-action"
                    disabled={replacing}
                    onClick={() => void replaceDestroyedVan()}
                    style={{ marginTop: 15 }}
                  >
                    {replacing
                      ? "INTRODUZINDO NOVA VAN..."
                      : "INTRODUZIR NOVA VAN"}
                  </button>
                </div>
              )}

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

              {!isDestroyed && (
                <>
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
                      A RD será descontada automaticamente antes de
                      reduzir a vida. Se o dano efetivo atingir pelo
                      menos metade dos PV máximos atuais, o sistema
                      identificará dano massivo e rolará 1d8.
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
            </>
          )}
        </div>
      )}

      {active === "van_defects" && (
        <div style={{ marginTop: 35 }}>
          <div className="eyebrow">
            VEHICLE DAMAGE // DEFECT MONITORING
          </div>

          <h2>CONTROLE DE DEFEITOS</h2>

          <p className="lead">
            GERENCIAMENTO MANUAL E AUTOMÁTICO DOS OITO DEFEITOS
            POSSÍVEIS DA UNIDADE.
          </p>

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">DEFEITOS POSSÍVEIS</div>
              <strong>08</strong>
              <p>TIPOS DE DEFEITO</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">DEFEITOS ATIVOS</div>
              <strong>{activeDefectCount}</strong>
              <p>REGISTROS COM OCORRÊNCIAS</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">DEFEITOS NÃO OCORRIDOS</div>
              <strong>{8 - activeDefectCount}</strong>
              <p>AINDA NÃO REGISTRADOS</p>
            </article>
          </div>

          {isDestroyed && (
            <div
              className="admin-notice"
              style={{
                border: "1px solid #b02c2c",
                marginBottom: 20
              }}
            >
              ESTA VAN FOI DESTRUÍDA. A LISTA ABAIXO REPRESENTA
              OS DEFEITOS REGISTRADOS NA UNIDADE DESTRUÍDA.
              NÃO É POSSÍVEL ALTERAR SEUS DEFEITOS.
            </div>
          )}

          {errors.van_defects && (
            <div className="admin-notice">
              FALHA NA LEITURA DOS DEFEITOS: {errors.van_defects}
            </div>
          )}

          <button
            className="primary-action"
            onClick={() => void loadData()}
            disabled={loading || saving}
            style={{ marginBottom: 20 }}
          >
            {loading ? "CONSULTANDO..." : "ATUALIZAR DEFEITOS"}
          </button>

          {loading ? (
            <p className="lead">CONSULTANDO DEFEITOS...</p>
          ) : (
            <div className="admin-grid">
              {DEFECTS.map((defect, index) => {
                const record = records.van_defects.find(
                  (item) => item.defect_code === defect.code
                );

                const quantity = record
                  ? Math.max(0, numberValue(record.quantity))
                  : 0;

                const isActive = quantity > 0;
                const maximum = defect.max;
                const reachedLimit = quantity >= maximum;

                return (
                  <article
                    className="admin-card"
                    key={defect.code}
                    style={{
                      border: isActive
                        ? "1px solid rgba(176,44,44,0.8)"
                        : "1px solid rgba(255,255,255,0.10)",
                      opacity: isActive ? 1 : 0.78
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                        marginBottom: 14
                      }}
                    >
                      <div className="eyebrow">
                        DEFEITO {String(index + 1).padStart(2, "0")}
                      </div>

                      <span
                        style={{
                          display: "inline-block",
                          padding: "5px 9px",
                          borderRadius: 3,
                          border: isActive
                            ? "1px solid #b02c2c"
                            : "1px solid rgba(255,255,255,0.22)",
                          color: isActive ? "#ff7777" : "#aaa",
                          fontSize: 11,
                          fontWeight: 700,
                          letterSpacing: 1
                        }}
                      >
                        {isActive ? "ATIVO" : "NÃO OCORRIDO"}
                      </span>
                    </div>

                    <h2 style={{ marginBottom: 12 }}>
                      {defect.name}
                    </h2>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "12px 0",
                        borderTop: "1px solid rgba(255,255,255,0.08)",
                        borderBottom: "1px solid rgba(255,255,255,0.08)"
                      }}
                    >
                      <div>
                        <small style={{ color: "#a99b7b" }}>
                          OCORRÊNCIAS
                        </small>

                        <p style={{ marginTop: 5, fontWeight: 700 }}>
                          {quantity} / {maximum}
                        </p>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <small style={{ color: "#a99b7b" }}>
                          SITUAÇÃO
                        </small>

                        <p
                          style={{
                            marginTop: 5,
                            fontWeight: 700,
                            color: !isActive
                              ? "#aaa"
                              : reachedLimit
                                ? "#ff7777"
                                : "#e5c77b"
                          }}
                        >
                          {!isActive
                            ? "INEXISTENTE"
                            : reachedLimit
                              ? "LIMITE ATINGIDO"
                              : "EM ANDAMENTO"}
                        </p>
                      </div>
                    </div>

                    <div style={{ marginTop: 14 }}>
                      <small style={{ color: "#a99b7b" }}>
                        DESCRIÇÃO E EFEITOS
                      </small>

                      <p
                        style={{
                          marginTop: 8,
                          lineHeight: 1.6,
                          overflowWrap: "anywhere"
                        }}
                      >
                        {defect.description}
                      </p>
                    </div>

                    {defect.code === "tanque_furado" && (
                      <div
                        style={{
                          marginTop: 14,
                          padding: 10,
                          borderLeft: "3px solid #b02c2c",
                          background: "rgba(176,44,44,0.08)"
                        }}
                      >
                        <small>
                          ATENÇÃO: A QUARTA OCORRÊNCIA PROVOCA A
                          EXPLOSÃO COMPLETA DA VAN. O CONTROLE MANUAL
                          PERMITE REGISTRAR ATÉ TRÊS OCORRÊNCIAS.
                        </small>
                      </div>
                    )}

                    {defect.code === "perda_total" && isActive && (
                      <div
                        style={{
                          marginTop: 14,
                          padding: 10,
                          borderLeft: "3px solid #b02c2c",
                          background: "rgba(176,44,44,0.08)"
                        }}
                      >
                        <small>
                          A VAN FICA INOPERANTE ATÉ O REPARO
                          ESPECIAL.
                        </small>
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                        marginTop: 18,
                        paddingTop: 14,
                        borderTop: "1px solid rgba(255,255,255,0.08)"
                      }}
                    >
                      <button
                        className="primary-action"
                        disabled={
                          saving ||
                          isDestroyed ||
                          reachedLimit
                        }
                        onClick={() =>
                          void changeDefect(defect, "add")
                        }
                        style={{
                          flex: "1 1 120px",
                          opacity:
                            saving || isDestroyed || reachedLimit
                              ? 0.5
                              : 1
                        }}
                      >
                        {saving ? "AGUARDE..." : "+ ADICIONAR"}
                      </button>

                      <button
                        className="primary-action"
                        disabled={
                          saving ||
                          isDestroyed ||
                          !isActive
                        }
                        onClick={() =>
                          void changeDefect(defect, "remove")
                        }
                        style={{
                          flex: "1 1 120px",
                          border: "1px solid rgba(255,255,255,0.25)",
                          background: "rgba(255,255,255,0.05)",
                          opacity:
                            saving || isDestroyed || !isActive
                              ? 0.5
                              : 1
                        }}
                      >
                        − REMOVER 1
                      </button>
                    </div>

                    {reachedLimit && (
                      <small
                        style={{
                          display: "block",
                          marginTop: 10,
                          color: "#ff7777"
                        }}
                      >
                        LIMITE MÁXIMO DE OCORRÊNCIAS ATINGIDO.
                      </small>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="admin-notice" style={{ marginTop: 24 }}>
            OS DEFEITOS PODEM SER REGISTRADOS AUTOMATICAMENTE
            PELA MECÂNICA DE DANO MASSIVO OU MANUALMENTE PELO
            ADMINISTRADOR. TODA ALTERAÇÃO MANUAL É REGISTRADA
            NO HISTÓRICO. EFEITOS QUE DEPENDEM DE TESTES OU
            DECISÕES DO MESTRE NÃO SÃO EXECUTADOS AUTOMATICAMENTE
            PELO APLICATIVO.
          </div>
        </div>
      )}

      {active === "van_upgrade_requests" && (
        <div style={{ marginTop: 35 }}>
          <div className="eyebrow">
            UPGRADE MANAGEMENT // ADMIN REVIEW
          </div>

          <h2>SOLICITAÇÕES DE MELHORIAS</h2>

          <p className="lead">
            ANALISE, APROVE OU REJEITE AS MELHORIAS SOLICITADAS
            PELOS OPERADORES.
          </p>

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">TOTAL DE SOLICITAÇÕES</div>
              <strong>{records.van_upgrade_requests.length}</strong>
              <p>REGISTROS</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">PENDENTES</div>
              <strong>
                {
                  records.van_upgrade_requests.filter(
                    (request) => request.status === "pending"
                  ).length
                }
              </strong>
              <p>AGUARDANDO ANÁLISE</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">APROVADAS</div>
              <strong>
                {
                  records.van_upgrade_requests.filter(
                    (request) => request.status === "approved"
                  ).length
                }
              </strong>
              <p>MELHORIAS APROVADAS</p>
            </article>
          </div>

          <button
            className="primary-action"
            onClick={() => void loadData()}
            disabled={loading || !!reviewingRequest}
            style={{ marginBottom: 20 }}
          >
            {loading ? "CONSULTANDO..." : "ATUALIZAR SOLICITAÇÕES"}
          </button>

          {errors.van_upgrade_requests && (
            <div className="admin-notice">
              FALHA NA LEITURA: {errors.van_upgrade_requests}
            </div>
          )}

          {loading ? (
            <p className="lead">CONSULTANDO SOLICITAÇÕES...</p>
          ) : records.van_upgrade_requests.length === 0 ? (
            <div className="empty-state">
              <p>NENHUMA SOLICITAÇÃO ENCONTRADA.</p>
            </div>
          ) : (
            <div className="admin-grid">
              {records.van_upgrade_requests.map((request, index) => {
                const catalogEntry = records.van_upgrade_catalog.find(
                  (item) => item.code === request.upgrade_code
                );

                const status = String(request.status ?? "pending");

                const statusLabel =
                  status === "pending"
                    ? "AGUARDANDO ANÁLISE"
                    : status === "approved"
                      ? "APROVADA"
                      : status === "rejected"
                        ? "REJEITADA"
                        : status.toUpperCase();

                const isPending = status === "pending";
                const isProcessing =
                  reviewingRequest === String(request.id);

                const createdAt = request.created_at
                  ? new Date(
                      String(request.created_at)
                    ).toLocaleString("pt-BR")
                  : "DATA NÃO DISPONÍVEL";

                const upgradeName =
                  catalogEntry?.name ?? "MELHORIA NÃO IDENTIFICADA";

                const costLabel = catalogEntry
                  ? `${readable(catalogEntry.cost_scrap)} SUCATAS`
                  : "CUSTO NÃO DISPONÍVEL";

                const requestNote =
                  typeof request.request_note === "string"
                    ? request.request_note.trim()
                    : "";

                return (
                  <article
                    className="admin-card"
                    key={String(request.id)}
                    style={{
                      border: isPending
                        ? "1px solid rgba(229,199,123,0.65)"
                        : "1px solid rgba(255,255,255,0.10)",
                      padding: 22
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        flexWrap: "wrap"
                      }}
                    >
                      <div className="eyebrow">
                        SOLICITAÇÃO {String(index + 1).padStart(2, "0")}
                      </div>

                      <span
                        style={{
                          padding: "6px 10px",
                          border: isPending
                            ? "1px solid #e5c77b"
                            : status === "approved"
                              ? "1px solid #70b98b"
                              : "1px solid #b02c2c",
                          color: isPending
                            ? "#e5c77b"
                            : status === "approved"
                              ? "#70b98b"
                              : "#ff7777",
                          fontSize: 11,
                          fontWeight: 700,
                          letterSpacing: 0.8
                        }}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <h2
                      style={{
                        margin: "18px 0",
                        fontSize: 23,
                        lineHeight: 1.25
                      }}
                    >
                      {String(upgradeName)}
                    </h2>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(130px, 1fr))",
                        gap: 12,
                        marginTop: 18,
                        padding: "16px 0",
                        borderTop: "1px solid rgba(255,255,255,0.10)",
                        borderBottom: "1px solid rgba(255,255,255,0.10)"
                      }}
                    >
                      <div>
                        <small
                          style={{
                            color: "#a99b7b",
                            letterSpacing: 0.8
                          }}
                        >
                          CUSTO
                        </small>

                        <p
                          style={{
                            marginTop: 7,
                            fontWeight: 700,
                            fontSize: 16
                          }}
                        >
                          {costLabel}
                        </p>
                      </div>

                      <div>
                        <small
                          style={{
                            color: "#a99b7b",
                            letterSpacing: 0.8
                          }}
                        >
                          SOLICITADA EM
                        </small>

                        <p
                          style={{
                            marginTop: 7,
                            fontWeight: 700,
                            fontSize: 14,
                            lineHeight: 1.5
                          }}
                        >
                          {createdAt}
                        </p>
                      </div>
                    </div>

                    {requestNote && (
                      <div
                        style={{
                          marginTop: 16,
                          padding: 14,
                          borderLeft: "3px solid #a99b7b",
                          background: "rgba(255,255,255,0.035)"
                        }}
                      >
                        <small
                          style={{
                            color: "#a99b7b",
                            letterSpacing: 0.8
                          }}
                        >
                          OBSERVAÇÃO DO OPERADOR
                        </small>

                        <p
                          style={{
                            marginTop: 8,
                            lineHeight: 1.6,
                            overflowWrap: "anywhere"
                          }}
                        >
                          {requestNote}
                        </p>
                      </div>
                    )}

                    {isPending && (
                      <div
                        style={{
                          display: "flex",
                          gap: 10,
                          flexWrap: "wrap",
                          marginTop: 20,
                          paddingTop: 16,
                          borderTop: "1px solid rgba(255,255,255,0.08)"
                        }}
                      >
                        <button
                          className="primary-action"
                          disabled={
                            !!reviewingRequest ||
                            saving ||
                            !catalogEntry
                          }
                          onClick={() =>
                            void reviewUpgradeRequest(
                              String(request.id),
                              "approve"
                            )
                          }
                          style={{
                            flex: "1 1 170px",
                            opacity:
                              reviewingRequest || saving || !catalogEntry
                                ? 0.5
                                : 1
                          }}
                        >
                          {isProcessing
                            ? "PROCESSANDO..."
                            : "APROVAR E INSTALAR"}
                        </button>

                        <button
                          className="primary-action"
                          disabled={!!reviewingRequest || saving}
                          onClick={() =>
                            void reviewUpgradeRequest(
                              String(request.id),
                              "reject"
                            )
                          }
                          style={{
                            flex: "1 1 120px",
                            background: "rgba(176,44,44,0.15)",
                            border: "1px solid #b02c2c",
                            opacity:
                              reviewingRequest || saving ? 0.5 : 1
                          }}
                        >
                          REJEITAR
                        </button>
                      </div>
                    )}

                    {!isPending && (
                      <div
                        style={{
                          marginTop: 18,
                          padding: 12,
                          borderLeft:
                            status === "approved"
                              ? "3px solid #70b98b"
                              : "3px solid #b02c2c",
                          background: "rgba(255,255,255,0.03)"
                        }}
                      >
                        <small>
                          ESTA SOLICITAÇÃO JÁ FOI ANALISADA.
                          NÃO É POSSÍVEL ALTERAR SUA DECISÃO POR ESTA INTERFACE.
                        </small>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {active !== "van_state" &&
        active !== "van_defects" &&
        active !== "van_upgrade_requests" && (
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
