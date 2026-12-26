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
type Row = Record<string, any>;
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
  fuel_dice: string;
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
  scrap_capacity: "",
  fuel_dice: ""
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

const WEAPON_CODES = [
  "weapon_metralhadora",
  "weapon_m134",
  "weapon_missile_launcher",
  "weapon_spiked_armor",
  "weapon_flamethrower",
  "weapon_snowplow"
] as const;

const MAIN_WEAPON_CODES = [
  "weapon_metralhadora",
  "weapon_m134",
  "weapon_missile_launcher",
  "weapon_flamethrower",
  "weapon_snowplow"
] as const;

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
      "Ao frear, o mestre pode exigir Pilotagem DT 20. Em caso de falha, o veículo percorre metade do deslocamento adicional antes de parar."
  },
  {
    code: "pneu_furado",
    name: "Pneu Furado",
    max: 4,
    description:
      "Cada pneu furado representa -1d20 em Pilotagem e -3m de deslocamento. Limite físico: quatro pneus."
  },
  {
    code: "suspensao_danificada",
    name: "Suspensão Danificada",
    max: 1,
    description:
      "Ao atravessar terreno difícil, o mestre pode aplicar 2d6 de dano por rodada."
  },
  {
    code: "motor_superaquecido",
    name: "Motor Superaquecido",
    max: 1,
    description:
      "Quando percorrer pelo menos metade do deslocamento na rodada, o mestre deve rolar 1d6. Se o resultado for ímpar, o defeito deve ser substituído por Perda Total."
  },
  {
    code: "tanque_furado",
    name: "Tanque Furado",
    max: 3,
    description:
      "Cada ocorrência faz um dado de combustível ser considerado resultado 1 automático em cada rolagem de consumo. A quarta ocorrência provoca a explosão completa da Van."
  },
  {
    code: "portas_danificadas",
    name: "Portas Danificadas",
    max: 3,
    description:
      "Em manobras evasivas, o mestre pode exigir Reflexos DT 20. Em caso de falha, o personagem cai para fora, sofre 2d6 de dano e fica caído."
  },
  {
    code: "farois_quebrados",
    name: "Faróis Quebrados",
    max: 1,
    description:
      "Dirigir no escuro equivale a dirigir cego."
  }
];

function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dateLabel(value: unknown): string {
  if (!value) return "DATA NÃO DISPONÍVEL";

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return "DATA NÃO DISPONÍVEL";
  }

  return date.toLocaleString("pt-BR");
}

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

function Field({
  label,
  value,
  onChange,
  type = "text",
  min,
  max,
  placeholder
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  min?: number;
  max?: number;
  placeholder?: string;
}) {
  return (
    <div style={{ margin: "12px 0" }}>
      <label>{label}</label>
      <input
        type={type}
        min={min}
        max={max}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div style={{ margin: "12px 0" }}>
      <label>{label}</label>
      <textarea
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        style={{
          width: "100%",
          resize: "vertical",
          padding: 12,
          marginTop: 8,
          color: "inherit",
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.15)",
          borderRadius: 3
        }}
      />
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  description
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <>
      <div className="eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
      {description && <p className="lead">{description}</p>}
    </>
  );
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

  const [catalogForm, setCatalogForm] = useState({
    code: "",
    name: "",
    cost_scrap: "0",
    description: "",
    mechanical_effect: "",
    requirements: "",
    max_acquisitions: "1",
    counts_toward_limit: true,
    is_preinstalled: false,
    category: "geral"
  });

  const [editingCatalogCode, setEditingCatalogCode] = useState<string | null>(
    null
  );

  const [inventoryForm, setInventoryForm] = useState({
    name: "",
    item_type: "",
    storage_area: "main",
    spaces: "1",
    category: "",
    description: "",
    quantity: "1"
  });

  const [editingInventoryId, setEditingInventoryId] = useState<string | null>(
    null
  );

  const [foodForm, setFoodForm] = useState({
    nutritive: "2",
    energetic: "2",
    quick_meal: "1",
    water: "5",
    food_capacity: "6",
    water_capacity: "6"
  });

  const [repairNotes, setRepairNotes] = useState<Record<string, string>>({});

  const stateRecord = records.van_state[0];
  const isDestroyed = stateRecord?.destroyed === true;

  const activeDefectCount = records.van_defects.filter(
    (record) => numberValue(record.quantity) > 0
  ).length;

  const installedUpgradeCount = records.van_upgrades.reduce(
    (total, installed) => {
      const catalog = records.van_upgrade_catalog.find(
        (item) => item.code === installed.upgrade_code
      );

      if (
        catalog?.counts_toward_limit === false ||
        catalog?.is_preinstalled === true
      ) {
        return total;
      }

      return total + Math.max(0, numberValue(installed.quantity, 1));
    },
    0
  );

  const storageUsed = records.van_inventory.reduce(
    (total, item) =>
      total +
      Math.max(0, numberValue(item.spaces, 1)) *
        Math.max(0, numberValue(item.quantity, 1)),
    0
  );

  const loadData = useCallback(async () => {
    const client = supabase;

    if (!client) {
      setNotice("CLIENTE SUPABASE INDISPONÍVEL.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotice("");

    try {
      const results = await Promise.all(
        TABLES.map(({ id }) => client.from(id).select("*"))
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

      const food = nextRecords.van_food[0];

      if (food) {
        setFoodForm({
          nutritive: String(food.nutritive ?? 0),
          energetic: String(food.energetic ?? 0),
          quick_meal: String(food.quick_meal ?? 0),
          water: String(food.water ?? 0),
          food_capacity: String(food.food_capacity ?? 6),
          water_capacity: String(food.water_capacity ?? 6)
        });
      }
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

  // CORREÇÃO DO ERRO DE CLIENT POSSIVELMENTE NULO.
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
      scrap_capacity: String(stateRecord.scrap_capacity ?? 10),
      fuel_dice: String(stateRecord.fuel_dice ?? 0)
    });
  }, [stateRecord]);

  function updateField(field: keyof ConditionForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function logEvent(
    eventType: string,
    description: string,
    eventData: Row = {}
  ) {
    const client = supabase;
    if (!client) return;

    const { data } = await client.auth.getUser();

    return client.from("van_events").insert({
      event_type: eventType,
      description,
      event_data: eventData,
      actor_id: data.user?.id ?? null
    });
  }

  async function persistCondition(
    overrides: Partial<ConditionForm> = {},
    successMessage = "CONDIÇÃO DA VAN ATUALIZADA."
  ) {
    const client = supabase;

    if (!client || !stateRecord) {
      setNotice("NÃO FOI ENCONTRADO O REGISTRO DA VAN.");
      return;
    }

    if (isDestroyed) {
      setNotice("A VAN ESTÁ DESTRUÍDA. INTRODUZA UMA NOVA VAN.");
      return;
    }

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
      storage_capacity: Math.max(0, numberValue(values.storage_capacity)),
      scrap_count: Math.max(0, numberValue(values.scrap_count)),
      scrap_capacity: Math.max(0, numberValue(values.scrap_capacity)),
      fuel_dice: Math.min(
        Math.max(0, numberValue(stateRecord.fuel_dice_max, 10)),
        Math.max(0, Math.floor(numberValue(values.fuel_dice)))
      )
    };

    if (payload.scrap_count > payload.scrap_capacity) {
      setNotice("A QUANTIDADE DE SUCATAS ULTRAPASSA A CAPACIDADE.");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { error } = await client
        .from("van_state")
        .update({
          ...payload,
          updated_at: new Date().toISOString()
        })
        .eq("id", stateRecord.id);

      if (error) throw error;

      const history = await logEvent(
        "admin_condition_update",
        successMessage,
        payload
      );

      setForm({
        hp_current: String(payload.hp_current),
        hp_max: String(payload.hp_max),
        rd: String(payload.rd),
        base_defense: String(payload.base_defense),
        driver_agi: String(payload.driver_agi),
        seats_max: String(payload.seats_max),
        storage_capacity: String(payload.storage_capacity),
        scrap_count: String(payload.scrap_count),
        scrap_capacity: String(payload.scrap_capacity),
        fuel_dice: String(payload.fuel_dice)
      });

      await loadData();

      setNotice(
        history?.error
          ? `${successMessage} AVISO: NÃO FOI POSSÍVEL REGISTRAR NO HISTÓRICO.`
          : successMessage
      );
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO SALVAR: ${error.message}`
          : "FALHA AO SALVAR AS ALTERAÇÕES."
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeDefect(
    defect: DefectDefinition,
    action: "add" | "remove"
  ) {
    const client = supabase;
    if (!client || isDestroyed || saving) return;

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();
      const actorId = userData.user?.id ?? null;

      const { data: existing, error: selectError } = await client
        .from("van_defects")
        .select("*")
        .eq("defect_code", defect.code)
        .maybeSingle();

      if (selectError) throw selectError;

      const current = existing
        ? Math.max(0, numberValue(existing.quantity))
        : 0;

      if (action === "add" && current >= defect.max) {
        setNotice(`${defect.name}: LIMITE MÁXIMO ATINGIDO.`);
        return;
      }

      if (action === "remove" && (!existing || current <= 0)) {
        setNotice(`${defect.name}: NÃO EXISTE OCORRÊNCIA PARA REMOVER.`);
        return;
      }

      const next = action === "add" ? current + 1 : current - 1;

      if (next === 0 && existing) {
        const { error } = await client
          .from("van_defects")
          .delete()
          .eq("id", existing.id);

        if (error) throw error;
      } else if (existing) {
        const { error } = await client
          .from("van_defects")
          .update({
            quantity: next,
            updated_at: new Date().toISOString(),
            updated_by: actorId
          })
          .eq("id", existing.id);

        if (error) throw error;
      } else {
        const { error } = await client.from("van_defects").insert({
          defect_code: defect.code,
          defect_name: defect.name,
          quantity: next,
          max_quantity: defect.max,
          description: defect.description,
          updated_by: actorId
        });

        if (error) throw error;
      }

      const description =
        `${action === "add" ? "ADICIONADO" : "REMOVIDO"}: ${defect.name} (${next}/${defect.max}).`;

      await logEvent(
        action === "add" ? "admin_defect_added" : "admin_defect_removed",
        description,
        {
          manual_change: true,
          action,
          defect_code: defect.code,
          quantity_before: current,
          quantity_after: next,
          maximum: defect.max
        }
      );

      await loadData();
      setNotice(description);
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO ALTERAR DEFEITO: ${error.message}`
          : "NÃO FOI POSSÍVEL ALTERAR O DEFEITO."
      );
    } finally {
      setSaving(false);
    }
  }

  async function applyDamage() {
    const client = supabase;
    if (!client || !stateRecord || isDestroyed) return;

    const damage = Math.floor(numberValue(damageAmount));

    if (damage <= 0) {
      setNotice("INFORME UMA QUANTIDADE DE DANO MAIOR QUE ZERO.");
      return;
    }

    const currentHp = numberValue(form.hp_current);
    const hpMax = Math.max(0, numberValue(form.hp_max));
    const rd = Math.max(0, numberValue(form.rd));

    const effectiveDamage = Math.max(0, damage - rd);
    const newHp = Math.max(0, currentHp - effectiveDamage);
    const massiveDamage = hpMax > 0 && effectiveDamage >= hpMax / 2;

    const roll = massiveDamage
      ? Math.floor(Math.random() * 8) + 1
      : null;

    const selectedDefect = roll !== null ? DEFECTS[roll - 1] : null;

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();
      const actorId = userData.user?.id ?? null;

      let explosion = false;
      let defectMessage = "";

      if (selectedDefect) {
        const { data: existing, error } = await client
          .from("van_defects")
          .select("*")
          .eq("defect_code", selectedDefect.code)
          .maybeSingle();

        if (error) throw error;

        const currentQuantity = existing
          ? numberValue(existing.quantity)
          : 0;

        if (
          selectedDefect.code === "tanque_furado" &&
          currentQuantity >= 3
        ) {
          explosion = true;
          defectMessage =
            "QUARTA OCORRÊNCIA DE TANQUE FURADO: EXPLOSÃO COMPLETA DA VAN.";
        } else if (!existing) {
          const { error: insertError } = await client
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
        } else if (
          selectedDefect.code === "tanque_furado" ||
          (selectedDefect.max > 1 &&
            currentQuantity < selectedDefect.max)
        ) {
          const next = currentQuantity + 1;

          const { error: updateError } = await client
            .from("van_defects")
            .update({
              quantity: next,
              updated_at: new Date().toISOString(),
              updated_by: actorId
            })
            .eq("id", existing.id);

          if (updateError) throw updateError;

          defectMessage =
            `${selectedDefect.name}: ${next}/${selectedDefect.max}.`;
        } else {
          defectMessage =
            `${selectedDefect.name}: O DEFEITO JÁ EXISTE OU ATINGIU SEU LIMITE.`;
        }
      }

      if (explosion) {
        const { error: inventoryError } = await client
          .from("van_inventory")
          .delete()
          .gte("spaces", 0);

        if (inventoryError) throw inventoryError;

        const { error: foodError } = await client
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

        // A proteção do banco exige remover todos os armamentos antes de Armado.
        const { error: weaponsError } = await client
          .from("van_upgrades")
          .delete()
          .in("upgrade_code", [...WEAPON_CODES]);

        if (weaponsError) throw weaponsError;

        const { error: upgradesError } = await client
          .from("van_upgrades")
          .delete()
          .not(
            "upgrade_code",
            "in",
            `(${PERMANENT_UPGRADES.join(",")})`
          );

        if (upgradesError) throw upgradesError;
      }

      const { error: stateError } = await client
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
          ? "A VAN FOI DESTRUÍDA. ITENS, FRIGOBAR E MELHORIAS NÃO PERMANENTES FORAM PERDIDOS."
          : ""
      ]
        .filter(Boolean)
        .join(" | ");

      await logEvent(
        explosion
          ? "van_destroyed"
          : massiveDamage
            ? "massive_damage"
            : "van_damage",
        eventDescription,
        {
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
        }
      );

      await loadData();

      setNotice(
        explosion
          ? "A VAN EXPLODIU. O MESTRE DEVE REALIZAR MANUALMENTE AS ROLAGENS: 20d6 PARA OCUPANTES E 6d6 PARA ALVOS A ALCANCE CURTO, COM REFLEXOS DT 20 PARA METADE."
          : eventDescription
      );

      setDamageAmount("0");
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO APLICAR DANO: ${error.message}`
          : "FALHA AO PROCESSAR O DANO."
      );
    } finally {
      setSaving(false);
    }
  }

  async function replaceDestroyedVan() {
    const client = supabase;
    if (!client || !isDestroyed) return;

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

      setNotice(data?.message ?? "NOVA VAN INTRODUZIDA COM SUCESSO.");
    } catch (error) {
      console.error(error);

      setNotice(
        error instanceof Error
          ? `FALHA AO INTRODUZIR NOVA VAN: ${error.message}`
          : "ERRO AO INTRODUZIR NOVA VAN."
      );
    } finally {
      setReplacing(false);
    }
  }

  async function reviewUpgradeRequest(
    requestId: string,
    action: "approve" | "reject"
  ) {
    const client = supabase;
    if (!client || reviewingRequest || saving) return;

    const label = action === "approve" ? "APROVAR E INSTALAR" : "REJEITAR";

    if (!window.confirm(`DESEJA ${label} ESTA SOLICITAÇÃO?`)) return;

    const reviewNote =
      window.prompt("OBSERVAÇÃO ADMINISTRATIVA (OPCIONAL):", "") ?? "";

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

      setNotice(
        data?.message ??
          (action === "approve"
            ? "MELHORIA APROVADA E INSTALADA."
            : "SOLICITAÇÃO REJEITADA.")
      );
    } catch (error) {
      console.error(error);

      setNotice(
        error instanceof Error
          ? `FALHA AO ANALISAR SOLICITAÇÃO: ${error.message}`
          : "FALHA AO ANALISAR SOLICITAÇÃO."
      );
    } finally {
      setReviewingRequest(null);
    }
  }

  function resetCatalogForm() {
    setCatalogForm({
      code: "",
      name: "",
      cost_scrap: "0",
      description: "",
      mechanical_effect: "",
      requirements: "",
      max_acquisitions: "1",
      counts_toward_limit: true,
      is_preinstalled: false,
      category: "geral"
    });

    setEditingCatalogCode(null);
  }

  function editCatalog(item: Row) {
    setCatalogForm({
      code: String(item.code ?? ""),
      name: String(item.name ?? ""),
      cost_scrap: String(item.cost_scrap ?? 0),
      description: String(item.description ?? ""),
      mechanical_effect: String(item.mechanical_effect ?? ""),
      requirements: String(item.requirements ?? ""),
      max_acquisitions: String(item.max_acquisitions ?? 1),
      counts_toward_limit: item.counts_toward_limit !== false,
      is_preinstalled: item.is_preinstalled === true,
      category: String(item.category ?? "geral")
    });

    setEditingCatalogCode(String(item.code));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveCatalogItem() {
    const client = supabase;
    if (!client) return;

    const code = catalogForm.code.trim();
    const name = catalogForm.name.trim();

    if (!code || !name) {
      setNotice("INFORME O CÓDIGO E O NOME DA MELHORIA.");
      return;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(code)) {
      setNotice(
        "O CÓDIGO DEVE CONTER APENAS LETRAS, NÚMEROS, HÍFENS OU UNDERLINES."
      );
      return;
    }

    const payload = {
      code,
      name,
      cost_scrap: Math.max(0, numberValue(catalogForm.cost_scrap)),
      description: catalogForm.description.trim(),
      mechanical_effect: catalogForm.mechanical_effect.trim(),
      requirements: catalogForm.requirements.trim(),
      max_acquisitions: Math.max(
        1,
        Math.floor(numberValue(catalogForm.max_acquisitions, 1))
      ),
      counts_toward_limit: catalogForm.counts_toward_limit,
      is_preinstalled: catalogForm.is_preinstalled,
      category: catalogForm.category.trim() || "geral"
    };

    setSaving(true);
    setNotice("");

    try {
      if (editingCatalogCode) {
        const { error } = await client
          .from("van_upgrade_catalog")
          .update(payload)
          .eq("code", editingCatalogCode);

        if (error) throw error;

        await logEvent(
          "admin_upgrade_catalog_updated",
          `MELHORIA EDITADA NO CATÁLOGO: ${name}.`,
          payload
        );

        setNotice("MELHORIA ATUALIZADA NO CATÁLOGO.");
      } else {
        const { error } = await client
          .from("van_upgrade_catalog")
          .insert(payload);

        if (error) throw error;

        await logEvent(
          "admin_upgrade_catalog_created",
          `NOVA MELHORIA CADASTRADA: ${name}.`,
          payload
        );

        setNotice("MELHORIA CADASTRADA NO CATÁLOGO.");
      }

      resetCatalogForm();
      await loadData();
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO SALVAR MELHORIA: ${error.message}`
          : "FALHA AO SALVAR MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteCatalogItem(item: Row) {
    const client = supabase;
    if (!client) return;

    const code = String(item.code);

    const installed = records.van_upgrades.some(
      (upgrade) => upgrade.upgrade_code === code
    );

    const pending = records.van_upgrade_requests.some(
      (request) =>
        request.upgrade_code === code && request.status === "pending"
    );

    if (installed || pending) {
      setNotice(
        "NÃO É POSSÍVEL EXCLUIR UMA MELHORIA QUE POSSUI INSTALAÇÕES OU SOLICITAÇÕES PENDENTES."
      );
      return;
    }

    if (
      !window.confirm(
        `EXCLUIR A MELHORIA "${String(item.name)}" DO CATÁLOGO?`
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const { error } = await client
        .from("van_upgrade_catalog")
        .delete()
        .eq("code", code);

      if (error) throw error;

      await logEvent(
        "admin_upgrade_catalog_deleted",
        `MELHORIA EXCLUÍDA DO CATÁLOGO: ${String(item.name)}.`,
        { code }
      );

      await loadData();
      setNotice("MELHORIA EXCLUÍDA DO CATÁLOGO.");
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO EXCLUIR: ${error.message}`
          : "FALHA AO EXCLUIR MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  async function installUpgrade(item: Row) {
    const client = supabase;
    if (!client || isDestroyed || saving) return;

    const code = String(item.code);
    const name = String(item.name ?? code);

    const installed = records.van_upgrades.filter(
      (upgrade) => upgrade.upgrade_code === code
    );

    const currentQuantity = installed.reduce(
      (total, upgrade) => total + numberValue(upgrade.quantity, 1),
      0
    );

    const maximum = Math.max(1, numberValue(item.max_acquisitions, 1));
    const installedCodes = records.van_upgrades
      .filter((upgrade) => numberValue(upgrade.quantity, 1) > 0)
      .map((upgrade) => String(upgrade.upgrade_code));
    const isWeapon = (WEAPON_CODES as readonly string[]).includes(code);
    const isMainWeapon = (MAIN_WEAPON_CODES as readonly string[]).includes(code);

    if (isWeapon && !installedCodes.includes("armed")) {
      setNotice("É NECESSÁRIO INSTALAR ARMADO ANTES DE QUALQUER ARMAMENTO.");
      return;
    }

    if (
      isMainWeapon &&
      installedCodes.some((installedCode) =>
        (MAIN_WEAPON_CODES as readonly string[]).includes(installedCode)
      )
    ) {
      setNotice("A VAN JÁ POSSUI UMA ARMA PRINCIPAL. REMOVA-A ANTES DE INSTALAR OUTRA.");
      return;
    }

    if (currentQuantity >= maximum) {
      setNotice("ESSA MELHORIA JÁ ATINGIU O LIMITE DE AQUISIÇÕES.");
      return;
    }

    const countsTowardLimit =
      item.counts_toward_limit !== false &&
      item.is_preinstalled !== true;

    if (countsTowardLimit && installedUpgradeCount >= 5) {
      setNotice("LIMITE DE CINCO MELHORIAS ADICIONAIS ATINGIDO.");
      return;
    }

    const cost = Math.max(0, numberValue(item.cost_scrap));

    if (
      !item.is_preinstalled &&
      stateRecord &&
      numberValue(stateRecord.scrap_count) < cost
    ) {
      setNotice("SUCATAS INSUFICIENTES PARA INSTALAR ESTA MELHORIA.");
      return;
    }

    if (
      !window.confirm(
        `INSTALAR "${name}"?${item.is_preinstalled ? "" : ` CUSTO: ${cost} SUCATAS.`}`
      )
    ) {
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();

      if (currentQuantity > 0) {
        const existing = installed[0];

        const { error } = await client
          .from("van_upgrades")
          .update({
            quantity: currentQuantity + 1,
            installed_at: new Date().toISOString(),
            installed_by: userData.user?.id ?? null
          })
          .eq("id", existing.id);

        if (error) throw error;
      } else {
        const { error } = await client.from("van_upgrades").insert({
          upgrade_code: code,
          quantity: 1,
          installed_at: new Date().toISOString(),
          installed_by: userData.user?.id ?? null,
          notes: ""
        });

        if (error) throw error;
      }

      if (!item.is_preinstalled && cost > 0 && stateRecord) {
        const { error } = await client
          .from("van_state")
          .update({
            scrap_count: numberValue(stateRecord.scrap_count) - cost,
            updated_at: new Date().toISOString(),
            updated_by: userData.user?.id ?? null
          })
          .eq("id", stateRecord.id);

        if (error) throw error;
      }

      await logEvent(
        "admin_upgrade_installed",
        `MELHORIA INSTALADA: ${name}.`,
        { code, cost, quantity: currentQuantity + 1 }
      );

      await loadData();
      setNotice(`MELHORIA "${name}" INSTALADA.`);
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO INSTALAR MELHORIA: ${error.message}`
          : "FALHA AO INSTALAR MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeInstalledUpgrade(upgrade: Row) {
    const client = supabase;
    if (!client || saving) return;

    const catalog = records.van_upgrade_catalog.find(
      (item) => item.code === upgrade.upgrade_code
    );

    const name = String(catalog?.name ?? upgrade.upgrade_code);

    if (
      upgrade.upgrade_code === "armed" &&
      records.van_upgrades.some(
        (installedItem) =>
          (WEAPON_CODES as readonly string[]).includes(String(installedItem.upgrade_code)) &&
          numberValue(installedItem.quantity, 1) > 0
      )
    ) {
      setNotice("REMOVA PRIMEIRO TODAS AS ARMAS, INCLUSIVE A COURAÇA DE ESPINHOS, PARA REMOVER ARMADO.");
      return;
    }

    if (
      !window.confirm(
        `REMOVER "${name}" DA VAN? ESTA AÇÃO NÃO DEVOLVE SUCATAS.`
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const { error } = await client
        .from("van_upgrades")
        .delete()
        .eq("id", upgrade.id);

      if (error) throw error;

      await logEvent(
        "admin_upgrade_removed",
        `MELHORIA REMOVIDA: ${name}.`,
        { upgrade_code: upgrade.upgrade_code }
      );

      await loadData();
      setNotice(`MELHORIA "${name}" REMOVIDA.`);
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO REMOVER MELHORIA: ${error.message}`
          : "FALHA AO REMOVER MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  function resetInventoryForm() {
    setInventoryForm({
      name: "",
      item_type: "",
      storage_area: "main",
      spaces: "1",
      category: "",
      description: "",
      quantity: "1"
    });

    setEditingInventoryId(null);
  }

  function editInventoryItem(item: Row) {
    setInventoryForm({
      name: String(item.name ?? ""),
      item_type: String(item.item_type ?? ""),
      storage_area: String(item.storage_area ?? "main"),
      spaces: String(item.spaces ?? 1),
      category: String(item.category ?? ""),
      description: String(item.description ?? ""),
      quantity: String(item.quantity ?? 1)
    });

    setEditingInventoryId(String(item.id));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveInventoryItem() {
    const client = supabase;
    if (!client || isDestroyed) return;

    const name = inventoryForm.name.trim();

    if (!name) {
      setNotice("INFORME O NOME DO ITEM.");
      return;
    }

    const payload = {
      name,
      item_type: inventoryForm.item_type.trim(),
      storage_area: inventoryForm.storage_area,
      spaces: Math.max(1, Math.floor(numberValue(inventoryForm.spaces, 1))),
      category: inventoryForm.category.trim(),
      description: inventoryForm.description.trim(),
      quantity: Math.max(1, Math.floor(numberValue(inventoryForm.quantity, 1)))
    };

    const capacity = numberValue(stateRecord?.storage_capacity, 10);

    const currentUsed = records.van_inventory.reduce((total, item) => {
      if (editingInventoryId && item.id === editingInventoryId) {
        return total;
      }

      return (
        total +
        Math.max(1, numberValue(item.spaces, 1)) *
          Math.max(1, numberValue(item.quantity, 1))
      );
    }, 0);

    const newUsed = currentUsed + payload.spaces * payload.quantity;

    if (newUsed > capacity) {
      setNotice(
        `ESPAÇO INSUFICIENTE. USO RESULTANTE: ${newUsed}/${capacity} ESPAÇOS.`
      );
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();

      if (editingInventoryId) {
        const { error } = await client
          .from("van_inventory")
          .update({
            ...payload,
            updated_at: new Date().toISOString(),
            updated_by: userData.user?.id ?? null
          })
          .eq("id", editingInventoryId);

        if (error) throw error;

        await logEvent(
          "admin_inventory_updated",
          `ITEM ATUALIZADO NO INVENTÁRIO: ${name}.`,
          payload
        );

        setNotice("ITEM DO INVENTÁRIO ATUALIZADO.");
      } else {
        const { error } = await client.from("van_inventory").insert({
          ...payload,
          created_by: userData.user?.id ?? null,
          updated_by: userData.user?.id ?? null
        });

        if (error) throw error;

        await logEvent(
          "admin_inventory_added",
          `ITEM ADICIONADO AO INVENTÁRIO: ${name}.`,
          payload
        );

        setNotice("ITEM ADICIONADO AO INVENTÁRIO.");
      }

      resetInventoryForm();
      await loadData();
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO SALVAR ITEM: ${error.message}`
          : "FALHA AO SALVAR ITEM."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteInventoryItem(item: Row) {
    const client = supabase;
    if (!client) return;

    if (
      !window.confirm(
        `REMOVER "${String(item.name)}" DO INVENTÁRIO?`
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const { error } = await client
        .from("van_inventory")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      await logEvent(
        "admin_inventory_removed",
        `ITEM REMOVIDO DO INVENTÁRIO: ${String(item.name)}.`,
        { id: item.id, name: item.name }
      );

      await loadData();
      setNotice("ITEM REMOVIDO DO INVENTÁRIO.");
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO REMOVER ITEM: ${error.message}`
          : "FALHA AO REMOVER ITEM."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveFood() {
    const client = supabase;
    if (!client || isDestroyed) return;

    const payload = {
      nutritive: Math.max(0, Math.floor(numberValue(foodForm.nutritive))),
      energetic: Math.max(0, Math.floor(numberValue(foodForm.energetic))),
      quick_meal: Math.max(0, Math.floor(numberValue(foodForm.quick_meal))),
      water: Math.max(0, Math.floor(numberValue(foodForm.water))),
      food_capacity: Math.max(
        0,
        Math.floor(numberValue(foodForm.food_capacity))
      ),
      water_capacity: Math.max(
        0,
        Math.floor(numberValue(foodForm.water_capacity))
      ),
      updated_at: new Date().toISOString()
    };

    const foodTotal =
      payload.nutritive + payload.energetic + payload.quick_meal;

    if (foodTotal > payload.food_capacity) {
      setNotice("O ESTOQUE DE ALIMENTOS ULTRAPASSA A CAPACIDADE.");
      return;
    }

    if (payload.water > payload.water_capacity) {
      setNotice("O ESTOQUE DE ÁGUA ULTRAPASSA A CAPACIDADE.");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();

      const { error } = await client
        .from("van_food")
        .upsert({
          id: 1,
          ...payload,
          updated_by: userData.user?.id ?? null
        });

      if (error) throw error;

      await logEvent(
        "admin_food_updated",
        "ESTOQUE E CAPACIDADES DO FRIGOBAR ATUALIZADOS.",
        payload
      );

      await loadData();
      setNotice("FRIGOBAR ATUALIZADO COM SUCESSO.");
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO ATUALIZAR FRIGOBAR: ${error.message}`
          : "FALHA AO ATUALIZAR FRIGOBAR."
      );
    } finally {
      setSaving(false);
    }
  }

  async function reviewRepair(repair: Row, action: "approved" | "rejected") {
    const client = supabase;
    if (!client || saving) return;

    const label = action === "approved" ? "APROVAR" : "REJEITAR";

    if (
      !window.confirm(
        `${label} A SOLICITAÇÃO DE REPARO?`
      )
    ) {
      return;
    }

    const note = repairNotes[String(repair.id)] ?? "";

    setSaving(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();

      const { error } = await client
        .from("van_repairs")
        .update({
          status: action,
          reviewed_by: userData.user?.id ?? null,
          reviewed_at: new Date().toISOString(),
          review_note: note.trim()
        })
        .eq("id", repair.id);

      if (error) throw error;

      await logEvent(
        action === "approved"
          ? "admin_repair_approved"
          : "admin_repair_rejected",
        `SOLICITAÇÃO DE REPARO ${action === "approved" ? "APROVADA" : "REJEITADA"}.`,
        {
          repair_id: repair.id,
          repair_type: repair.repair_type,
          scrap_cost: repair.scrap_cost,
          hp_amount: repair.hp_amount,
          review_note: note.trim()
        }
      );

      await loadData();

      setNotice(
        action === "approved"
          ? "SOLICITAÇÃO DE REPARO APROVADA."
          : "SOLICITAÇÃO DE REPARO REJEITADA."
      );
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof Error
          ? `FALHA AO ANALISAR REPARO: ${error.message}`
          : "FALHA AO ANALISAR REPARO."
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedTable = TABLES.find((table) => table.id === active)!;

  const totalDefense =
    numberValue(form.base_defense) + numberValue(form.driver_agi);

  if (!ready) {
    return (
      <section className="content-page">
        <div className="eyebrow">AUSC // RESTRICTED ACCESS</div>
        <h1>CONTROLE ADMINISTRATIVO DA VAN</h1>
        <p className="lead">{notice || "VALIDANDO CREDENCIAIS..."}</p>
      </section>
    );
  }

  return (
    <section className="content-page">
      <div className="eyebrow">AUSC // TRANSPORT UNIT // COMMAND</div>

      <h1>CONTROLE ADMINISTRATIVO DA VAN</h1>

      <p className="lead">
        GERENCIAMENTO CENTRALIZADO · ACESSO RESTRITO AO MESTRE
      </p>

      <div className="admin-notice">
        ALTERAÇÕES NESTA ÁREA AFETARÃO OS DADOS COMPARTILHADOS DA VAN.
      </div>

      {notice && <div className="admin-notice">{notice}</div>}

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
          <SectionTitle
            eyebrow="VEHICLE CONDITION // ADMIN CONTROL"
            title="CONDIÇÃO GERAL DA VAN"
          />

          {loading ? (
            <p className="lead">CONSULTANDO DADOS...</p>
          ) : !stateRecord ? (
            <div className="empty-state">
              <p>NENHUM REGISTRO DE CONDIÇÃO ENCONTRADO.</p>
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
                    A MECÂNICA DE COMBUSTÍVEL NÃO É ALTERADA NESTA TELA.
                  </small>
                </article>
              </div>

              {!isDestroyed && (
                <>
                  <div className="admin-card" style={{ marginTop: 24 }}>
                    <h2>COMBUSTÍVEL</h2>

                    <p>
                      Ajuste manualmente a quantidade atual de dados de
                      combustível. O limite máximo permanece definido no
                      registro da Van.
                    </p>

                    <Field
                      label={`DADOS DE COMBUSTÍVEL (MÁXIMO: ${readable(stateRecord.fuel_dice_max)}d6)`}
                      type="number"
                      min={0}
                      max={numberValue(stateRecord.fuel_dice_max, 10)}
                      value={form.fuel_dice}
                      onChange={(value) => updateField("fuel_dice", value)}
                    />

                    <button
                      className="primary-action"
                      disabled={saving}
                      onClick={() =>
                        void persistCondition(
                          {},
                          "COMBUSTÍVEL DA VAN ATUALIZADO."
                        )
                      }
                    >
                      {saving ? "SALVANDO..." : "SALVAR COMBUSTÍVEL"}
                    </button>
                  </div>

                  <div className="admin-card" style={{ marginTop: 24 }}>
                    <h2>VIDA E INTEGRIDADE</h2>

                    <Field
                      label="VIDA ATUAL"
                      type="number"
                      min={0}
                      max={numberValue(form.hp_max)}
                      value={form.hp_current}
                      onChange={(value) => updateField("hp_current", value)}
                    />

                    <Field
                      label="VIDA MÁXIMA"
                      type="number"
                      min={1}
                      value={form.hp_max}
                      onChange={(value) => updateField("hp_max", value)}
                    />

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
                      A RD será descontada automaticamente. Se o dano
                      efetivo atingir pelo menos metade dos PV máximos,
                      o sistema identificará dano massivo e rolará 1d8.
                    </p>

                    <Field
                      label="QUANTIDADE DE DANO"
                      type="number"
                      min={1}
                      value={damageAmount}
                      onChange={setDamageAmount}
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
                      <Field
                        label="REDUÇÃO DE DANO"
                        type="number"
                        min={0}
                        value={form.rd}
                        onChange={(value) => updateField("rd", value)}
                      />

                      <Field
                        label="DEFESA-BASE"
                        type="number"
                        min={0}
                        value={form.base_defense}
                        onChange={(value) => updateField("base_defense", value)}
                      />

                      <Field
                        label="AGILIDADE DO MOTORISTA"
                        type="number"
                        value={form.driver_agi}
                        onChange={(value) => updateField("driver_agi", value)}
                      />

                      <Field
                        label="DEFESA TOTAL CALCULADA"
                        type="number"
                        value={totalDefense}
                        onChange={() => {}}
                      />

                      <Field
                        label="CAPACIDADE DE OCUPAÇÃO"
                        type="number"
                        min={0}
                        value={form.seats_max}
                        onChange={(value) => updateField("seats_max", value)}
                      />

                      <Field
                        label="ESPAÇOS DO ARMAZÉM PRINCIPAL"
                        type="number"
                        min={0}
                        value={form.storage_capacity}
                        onChange={(value) =>
                          updateField("storage_capacity", value)
                        }
                      />

                      <Field
                        label="SUCATAS DISPONÍVEIS"
                        type="number"
                        min={0}
                        value={form.scrap_count}
                        onChange={(value) => updateField("scrap_count", value)}
                      />

                      <Field
                        label="CAPACIDADE MÁXIMA DE SUCATAS"
                        type="number"
                        min={0}
                        value={form.scrap_capacity}
                        onChange={(value) =>
                          updateField("scrap_capacity", value)
                        }
                      />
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
          <SectionTitle
            eyebrow="VEHICLE DAMAGE // DEFECT MONITORING"
            title="CONTROLE DE DEFEITOS"
            description="GERENCIAMENTO MANUAL E AUTOMÁTICO DOS OITO DEFEITOS POSSÍVEIS DA UNIDADE."
          />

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
            <div className="admin-notice">
              ESTA VAN FOI DESTRUÍDA. NÃO É POSSÍVEL ALTERAR SEUS DEFEITOS.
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
                const reachedLimit = quantity >= defect.max;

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
                    <div className="eyebrow">
                      DEFEITO {String(index + 1).padStart(2, "0")}
                    </div>

                    <h2>{defect.name}</h2>

                    <p>
                      <strong>
                        {quantity} / {defect.max}
                      </strong>
                    </p>

                    <p style={{ lineHeight: 1.6 }}>
                      {defect.description}
                    </p>

                    {defect.code === "tanque_furado" && (
                      <div className="admin-notice">
                        A QUARTA OCORRÊNCIA PROVOCA A EXPLOSÃO COMPLETA DA VAN.
                      </div>
                    )}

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
                        disabled={saving || isDestroyed || reachedLimit}
                        onClick={() => void changeDefect(defect, "add")}
                      >
                        + ADICIONAR
                      </button>

                      <button
                        className="primary-action"
                        disabled={saving || isDestroyed || !isActive}
                        onClick={() => void changeDefect(defect, "remove")}
                        style={{
                          background: "rgba(255,255,255,0.05)",
                          border: "1px solid rgba(255,255,255,0.25)"
                        }}
                      >
                        − REMOVER 1
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="admin-notice" style={{ marginTop: 24 }}>
            EFEITOS QUE DEPENDEM DE TESTES OU DECISÕES DO MESTRE NÃO SÃO
            EXECUTADOS AUTOMATICAMENTE PELO APLICATIVO.
          </div>
        </div>
      )}

      {active === "van_upgrade_catalog" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="UPGRADE DATABASE // ADMIN CONTROL"
            title="CATÁLOGO DE MELHORIAS"
            description="CADASTRE, EDITE E ORGANIZE AS MELHORIAS DISPONÍVEIS PARA A VAN."
          />

          <div className="admin-card" style={{ marginBottom: 24 }}>
            <h2>
              {editingCatalogCode
                ? "EDITAR MELHORIA"
                : "CADASTRAR NOVA MELHORIA"}
            </h2>

            <div className="admin-grid">
              <Field
                label="CÓDIGO ÚNICO"
                value={catalogForm.code}
                onChange={(value) =>
                  setCatalogForm((current) => ({
                    ...current,
                    code: value
                  }))
                }
              />

              <Field
                label="NOME DA MELHORIA"
                value={catalogForm.name}
                onChange={(value) =>
                  setCatalogForm((current) => ({
                    ...current,
                    name: value
                  }))
                }
              />

              <Field
                label="CUSTO EM SUCATAS"
                type="number"
                min={0}
                value={catalogForm.cost_scrap}
                onChange={(value) =>
                  setCatalogForm((current) => ({
                    ...current,
                    cost_scrap: value
                  }))
                }
              />

              <Field
                label="LIMITE DE AQUISIÇÕES"
                type="number"
                min={1}
                value={catalogForm.max_acquisitions}
                onChange={(value) =>
                  setCatalogForm((current) => ({
                    ...current,
                    max_acquisitions: value
                  }))
                }
              />

              <Field
                label="CATEGORIA"
                value={catalogForm.category}
                onChange={(value) =>
                  setCatalogForm((current) => ({
                    ...current,
                    category: value
                  }))
                }
              />
            </div>

            <TextAreaField
              label="DESCRIÇÃO"
              value={catalogForm.description}
              onChange={(value) =>
                setCatalogForm((current) => ({
                  ...current,
                  description: value
                }))
              }
            />

            <TextAreaField
              label="EFEITO MECÂNICO"
              value={catalogForm.mechanical_effect}
              onChange={(value) =>
                setCatalogForm((current) => ({
                  ...current,
                  mechanical_effect: value
                }))
              }
            />

            <TextAreaField
              label="REQUISITOS"
              value={catalogForm.requirements}
              onChange={(value) =>
                setCatalogForm((current) => ({
                  ...current,
                  requirements: value
                }))
              }
            />

            <div style={{ margin: "16px 0" }}>
              <label>
                <input
                  type="checkbox"
                  checked={catalogForm.counts_toward_limit}
                  onChange={(event) =>
                    setCatalogForm((current) => ({
                      ...current,
                      counts_toward_limit: event.target.checked
                    }))
                  }
                  style={{ width: "auto", marginRight: 10 }}
                />
                CONTA PARA O LIMITE DE CINCO MELHORIAS
              </label>
            </div>

            <div style={{ margin: "16px 0" }}>
              <label>
                <input
                  type="checkbox"
                  checked={catalogForm.is_preinstalled}
                  onChange={(event) =>
                    setCatalogForm((current) => ({
                      ...current,
                      is_preinstalled: event.target.checked
                    }))
                  }
                  style={{ width: "auto", marginRight: 10 }}
                />
                MELHORIA PRÉ-INSTALADA
              </label>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                className="primary-action"
                disabled={saving}
                onClick={() => void saveCatalogItem()}
              >
                {saving
                  ? "SALVANDO..."
                  : editingCatalogCode
                    ? "SALVAR ALTERAÇÕES"
                    : "CADASTRAR MELHORIA"}
              </button>

              {editingCatalogCode && (
                <button
                  className="primary-action"
                  onClick={resetCatalogForm}
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.2)"
                  }}
                >
                  CANCELAR EDIÇÃO
                </button>
              )}
            </div>
          </div>

          <div className="admin-grid">
            {records.van_upgrade_catalog.map((item) => {
              const installed = records.van_upgrades.some(
                (upgrade) => upgrade.upgrade_code === item.code
              );

              return (
                <article className="admin-card" key={item.code}>
                  <div className="eyebrow">
                    {String(item.category ?? "GERAL").toUpperCase()}
                  </div>

                  <h2>{String(item.name)}</h2>

                  <p>{String(item.description ?? "SEM DESCRIÇÃO.")}</p>

                  <div style={{ margin: "12px 0" }}>
                    <p>
                      <strong>CÓDIGO:</strong> {String(item.code)}
                    </p>
                    <p>
                      <strong>CUSTO:</strong>{" "}
                      {numberValue(item.cost_scrap)} SUCATAS
                    </p>
                    <p>
                      <strong>LIMITE:</strong>{" "}
                      {numberValue(item.max_acquisitions, 1)}
                    </p>
                    <p>
                      <strong>CONTA NO LIMITE DE CINCO:</strong>{" "}
                      {item.counts_toward_limit === false ? "NÃO" : "SIM"}
                    </p>
                    <p>
                      <strong>PRÉ-INSTALADA:</strong>{" "}
                      {item.is_preinstalled ? "SIM" : "NÃO"}
                    </p>
                  </div>

                  {item.mechanical_effect && (
                    <p>
                      <strong>EFEITO:</strong>{" "}
                      {String(item.mechanical_effect)}
                    </p>
                  )}

                  {item.requirements && (
                    <p>
                      <strong>REQUISITOS:</strong>{" "}
                      {String(item.requirements)}
                    </p>
                  )}

                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                      marginTop: 16
                    }}
                  >
                    <button
                      className="primary-action"
                      disabled={saving}
                      onClick={() => editCatalog(item)}
                    >
                      EDITAR
                    </button>

                    <button
                      className="primary-action"
                      disabled={saving || installed}
                      onClick={() => void deleteCatalogItem(item)}
                      style={{
                        background: "rgba(176,44,44,0.15)",
                        border: "1px solid #b02c2c"
                      }}
                    >
                      EXCLUIR
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {records.van_upgrade_catalog.length === 0 && (
            <div className="empty-state">
              <p>NENHUMA MELHORIA CADASTRADA.</p>
            </div>
          )}
        </div>
      )}

      {active === "van_upgrades" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="INSTALLED EQUIPMENT // VEHICLE CONFIGURATION"
            title="MELHORIAS INSTALADAS"
            description="GERENCIE AS MELHORIAS PRESENTES NA VAN."
          />

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">MELHORIAS INSTALADAS</div>
              <strong>{records.van_upgrades.length}</strong>
              <p>TIPOS DE MELHORIA</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">LIMITE UTILIZADO</div>
              <strong>{installedUpgradeCount}/5</strong>
              <p>MELHORIAS ADICIONAIS</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">SUCATAS DISPONÍVEIS</div>
              <strong>{numberValue(stateRecord?.scrap_count)}</strong>
              <p>RECURSO ATUAL</p>
            </article>
          </div>

          {isDestroyed && (
            <div className="admin-notice">
              A VAN ESTÁ DESTRUÍDA. NÃO É POSSÍVEL INSTALAR MELHORIAS.
            </div>
          )}

          <h2>INSTALAR MELHORIA</h2>

          <div className="admin-grid">
            {records.van_upgrade_catalog.map((item) => {
              const installed = records.van_upgrades.filter(
                (upgrade) => upgrade.upgrade_code === item.code
              );

              const quantity = installed.reduce(
                (total, upgrade) =>
                  total + numberValue(upgrade.quantity, 1),
                0
              );

              const max = Math.max(
                1,
                numberValue(item.max_acquisitions, 1)
              );

              const limitReached = quantity >= max;

              const countsTowardLimit =
                item.counts_toward_limit !== false &&
                item.is_preinstalled !== true;

              const generalLimitReached =
                countsTowardLimit && installedUpgradeCount >= 5;

              const cost = numberValue(item.cost_scrap);
              const isWeapon = (WEAPON_CODES as readonly string[]).includes(String(item.code));
              const isMainWeapon = (MAIN_WEAPON_CODES as readonly string[]).includes(String(item.code));
              const hasArmed = records.van_upgrades.some(
                (entry) => entry.upgrade_code === "armed" && numberValue(entry.quantity, 1) > 0
              );
              const hasMainWeapon = records.van_upgrades.some(
                (entry) =>
                  (MAIN_WEAPON_CODES as readonly string[]).includes(String(entry.upgrade_code)) &&
                  numberValue(entry.quantity, 1) > 0
              );
              const weaponBlocked = isWeapon && !hasArmed;
              const mainWeaponBlocked = isMainWeapon && hasMainWeapon;

              const insufficientScrap =
                !item.is_preinstalled &&
                numberValue(stateRecord?.scrap_count) < cost;

              return (
                <article className="admin-card" key={item.code}>
                  <h2>{String(item.name)}</h2>

                  <p>{String(item.description ?? "")}</p>

                  {item.mechanical_effect && (
                    <p style={{ whiteSpace: "pre-wrap", borderLeft: "2px solid #b02c2c", paddingLeft: 10 }}>
                      <strong>DADOS DE COMBATE / EFEITO:</strong><br />
                      {String(item.mechanical_effect)}
                    </p>
                  )}

                  {item.requirements && (
                    <p><strong>REQUISITOS:</strong> {String(item.requirements)}</p>
                  )}

                  <p>
                    <strong>CUSTO:</strong>{" "}
                    {item.is_preinstalled ? "SEM CUSTO" : `${cost} SUCATAS`}
                  </p>

                  <p>
                    <strong>INSTALADAS:</strong> {quantity}/{max}
                  </p>

                  <button
                    className="primary-action"
                    disabled={
                      saving ||
                      isDestroyed ||
                      limitReached ||
                      generalLimitReached ||
                      insufficientScrap ||
                      weaponBlocked ||
                      mainWeaponBlocked
                    }
                    onClick={() => void installUpgrade(item)}
                    style={{ marginTop: 12 }}
                  >
                    {limitReached
                      ? "LIMITE DA MELHORIA ATINGIDO"
                      : generalLimitReached
                        ? "LIMITE DE CINCO ATINGIDO"
                        : insufficientScrap
                          ? "SUCATAS INSUFICIENTES"
                          : weaponBlocked
                            ? "REQUER ARMADO"
                            : mainWeaponBlocked
                              ? "REMOVA A ARMA PRINCIPAL ATUAL"
                              : "INSTALAR MELHORIA"}
                  </button>
                </article>
              );
            })}
          </div>

          <h2 style={{ marginTop: 35 }}>MELHORIAS PRESENTES NA VAN</h2>

          {records.van_upgrades.length === 0 ? (
            <div className="empty-state">
              <p>NENHUMA MELHORIA INSTALADA.</p>
            </div>
          ) : (
            <div className="admin-grid">
              {records.van_upgrades.map((upgrade) => {
                const catalog = records.van_upgrade_catalog.find(
                  (item) => item.code === upgrade.upgrade_code
                );

                return (
                  <article className="admin-card" key={upgrade.id}>
                    <div className="eyebrow">INSTALADA</div>

                    <h2>
                      {String(catalog?.name ?? upgrade.upgrade_code)}
                    </h2>

                    <p>
                      <strong>QUANTIDADE:</strong>{" "}
                      {numberValue(upgrade.quantity, 1)}
                    </p>

                    <p>
                      <strong>DATA:</strong>{" "}
                      {dateLabel(upgrade.installed_at)}
                    </p>

                    {upgrade.notes && <p>{String(upgrade.notes)}</p>}

                    <button
                      className="primary-action"
                      disabled={saving}
                      onClick={() => void removeInstalledUpgrade(upgrade)}
                      style={{
                        marginTop: 14,
                        background: "rgba(176,44,44,0.15)",
                        border: "1px solid #b02c2c"
                      }}
                    >
                      REMOVER MELHORIA
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {active === "van_upgrade_requests" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="UPGRADE MANAGEMENT // ADMIN REVIEW"
            title="SOLICITAÇÕES DE MELHORIAS"
            description="ANALISE, APROVE OU REJEITE AS MELHORIAS SOLICITADAS PELOS OPERADORES."
          />

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">TOTAL</div>
              <strong>{records.van_upgrade_requests.length}</strong>
              <p>SOLICITAÇÕES</p>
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
            ATUALIZAR SOLICITAÇÕES
          </button>

          {records.van_upgrade_requests.length === 0 ? (
            <div className="empty-state">
              <p>NENHUMA SOLICITAÇÃO ENCONTRADA.</p>
            </div>
          ) : (
            <div className="admin-grid">
              {records.van_upgrade_requests.map((request, index) => {
                const catalog = records.van_upgrade_catalog.find(
                  (item) => item.code === request.upgrade_code
                );

                const status = String(request.status ?? "pending");
                const pending = status === "pending";

                const statusLabel =
                  status === "pending"
                    ? "AGUARDANDO ANÁLISE"
                    : status === "approved"
                      ? "APROVADA"
                      : status === "rejected"
                        ? "REJEITADA"
                        : status.toUpperCase();

                return (
                  <article
                    className="admin-card"
                    key={request.id}
                    style={{
                      border: pending
                        ? "1px solid rgba(229,199,123,0.65)"
                        : undefined
                    }}
                  >
                    <div className="eyebrow">
                      SOLICITAÇÃO {String(index + 1).padStart(2, "0")}
                    </div>

                    <h2>
                      {String(catalog?.name ?? "MELHORIA NÃO IDENTIFICADA")}
                    </h2>

                    <p>
                      <strong>STATUS:</strong> {statusLabel}
                    </p>

                    <p>
                      <strong>CUSTO:</strong>{" "}
                      {catalog
                        ? `${numberValue(catalog.cost_scrap)} SUCATAS`
                        : "NÃO DISPONÍVEL"}
                    </p>

                    <p>
                      <strong>DATA:</strong> {dateLabel(request.created_at)}
                    </p>

                    {request.request_note && (
                      <div className="admin-notice">
                        <strong>OBSERVAÇÃO DO OPERADOR</strong>
                        <p>{String(request.request_note)}</p>
                      </div>
                    )}

                    {pending && (
                      <div
                        style={{
                          display: "flex",
                          gap: 10,
                          flexWrap: "wrap",
                          marginTop: 16
                        }}
                      >
                        <button
                          className="primary-action"
                          disabled={
                            !!reviewingRequest ||
                            saving ||
                            !catalog
                          }
                          onClick={() =>
                            void reviewUpgradeRequest(
                              String(request.id),
                              "approve"
                            )
                          }
                        >
                          {reviewingRequest === String(request.id)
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
                            background: "rgba(176,44,44,0.15)",
                            border: "1px solid #b02c2c"
                          }}
                        >
                          REJEITAR
                        </button>
                      </div>
                    )}

                    {!pending && (
                      <div className="admin-notice">
                        ESTA SOLICITAÇÃO JÁ FOI ANALISADA.
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {active === "van_inventory" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="STORAGE MANAGEMENT // INVENTORY"
            title="INVENTÁRIO DA VAN"
            description="CADASTRE, EDITE E REMOVA ITENS TRANSPORTADOS PELA EQUIPE."
          />

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">ESPAÇO OCUPADO</div>
              <strong>
                {storageUsed}/{numberValue(stateRecord?.storage_capacity, 10)}
              </strong>
              <p>ESPAÇOS UTILIZADOS</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">ITENS CADASTRADOS</div>
              <strong>{records.van_inventory.length}</strong>
              <p>REGISTROS</p>
            </article>
          </div>

          <div className="admin-card" style={{ marginBottom: 24 }}>
            <h2>
              {editingInventoryId ? "EDITAR ITEM" : "ADICIONAR ITEM"}
            </h2>

            <div className="admin-grid">
              <Field
                label="NOME DO ITEM"
                value={inventoryForm.name}
                onChange={(value) =>
                  setInventoryForm((current) => ({
                    ...current,
                    name: value
                  }))
                }
              />

              <Field
                label="TIPO DO ITEM"
                value={inventoryForm.item_type}
                onChange={(value) =>
                  setInventoryForm((current) => ({
                    ...current,
                    item_type: value
                  }))
                }
              />

              <Field
                label="CATEGORIA"
                value={inventoryForm.category}
                onChange={(value) =>
                  setInventoryForm((current) => ({
                    ...current,
                    category: value
                  }))
                }
              />

              <Field
                label="ESPAÇOS OCUPADOS POR UNIDADE"
                type="number"
                min={1}
                value={inventoryForm.spaces}
                onChange={(value) =>
                  setInventoryForm((current) => ({
                    ...current,
                    spaces: value
                  }))
                }
              />

              <Field
                label="QUANTIDADE"
                type="number"
                min={1}
                value={inventoryForm.quantity}
                onChange={(value) =>
                  setInventoryForm((current) => ({
                    ...current,
                    quantity: value
                  }))
                }
              />
            </div>

            <div style={{ margin: "12px 0" }}>
              <label>LOCAL DE ARMAZENAMENTO</label>
              <select
                value={inventoryForm.storage_area}
                onChange={(event) =>
                  setInventoryForm((current) => ({
                    ...current,
                    storage_area: event.target.value
                  }))
                }
              >
                <option value="main">ARMAZÉM PRINCIPAL</option>
                <option value="cabin">CABINE</option>
                <option value="operations">CENTRAL DE OPERAÇÕES</option>
                <option value="equipment">EQUIPAMENTOS</option>
                <option value="other">OUTRO</option>
              </select>
            </div>

            <TextAreaField
              label="DESCRIÇÃO"
              value={inventoryForm.description}
              onChange={(value) =>
                setInventoryForm((current) => ({
                  ...current,
                  description: value
                }))
              }
            />

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                className="primary-action"
                disabled={saving || isDestroyed}
                onClick={() => void saveInventoryItem()}
              >
                {saving
                  ? "SALVANDO..."
                  : editingInventoryId
                    ? "SALVAR ALTERAÇÕES"
                    : "ADICIONAR AO INVENTÁRIO"}
              </button>

              {editingInventoryId && (
                <button
                  className="primary-action"
                  onClick={resetInventoryForm}
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.2)"
                  }}
                >
                  CANCELAR EDIÇÃO
                </button>
              )}
            </div>
          </div>

          {records.van_inventory.length === 0 ? (
            <div className="empty-state">
              <p>NENHUM ITEM NO INVENTÁRIO.</p>
            </div>
          ) : (
            <div className="admin-grid">
              {records.van_inventory.map((item) => (
                <article className="admin-card" key={item.id}>
                  <div className="eyebrow">
                    {String(item.category || "SEM CATEGORIA").toUpperCase()}
                  </div>

                  <h2>{String(item.name)}</h2>

                  <p>
                    <strong>TIPO:</strong> {readable(item.item_type)}
                  </p>

                  <p>
                    <strong>LOCAL:</strong> {readable(item.storage_area)}
                  </p>

                  <p>
                    <strong>QUANTIDADE:</strong>{" "}
                    {numberValue(item.quantity, 1)}
                  </p>

                  <p>
                    <strong>ESPAÇOS POR UNIDADE:</strong>{" "}
                    {numberValue(item.spaces, 1)}
                  </p>

                  <p>
                    <strong>ESPAÇO TOTAL:</strong>{" "}
                    {numberValue(item.spaces, 1) *
                      numberValue(item.quantity, 1)}
                  </p>

                  {item.description && (
                    <p>{String(item.description)}</p>
                  )}

                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                      marginTop: 16
                    }}
                  >
                    <button
                      className="primary-action"
                      disabled={saving}
                      onClick={() => editInventoryItem(item)}
                    >
                      EDITAR
                    </button>

                    <button
                      className="primary-action"
                      disabled={saving}
                      onClick={() => void deleteInventoryItem(item)}
                      style={{
                        background: "rgba(176,44,44,0.15)",
                        border: "1px solid #b02c2c"
                      }}
                    >
                      REMOVER
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {active === "van_food" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="SUPPLY MANAGEMENT // MINIBAR"
            title="CONTROLE DO FRIGOBAR"
            description="GERENCIE OS ESTOQUES E AS CAPACIDADES DE ALIMENTOS E ÁGUA."
          />

          {isDestroyed && (
            <div className="admin-notice">
              A VAN ESTÁ DESTRUÍDA. NÃO É POSSÍVEL ALTERAR O FRIGOBAR.
            </div>
          )}

          <div className="admin-card">
            <h2>ESTOQUE DE ALIMENTOS</h2>

            <div className="admin-grid">
              <Field
                label="ALIMENTOS NUTRITIVOS"
                type="number"
                min={0}
                value={foodForm.nutritive}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    nutritive: value
                  }))
                }
              />

              <Field
                label="ALIMENTOS ENERGÉTICOS"
                type="number"
                min={0}
                value={foodForm.energetic}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    energetic: value
                  }))
                }
              />

              <Field
                label="REFEIÇÕES RÁPIDAS"
                type="number"
                min={0}
                value={foodForm.quick_meal}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    quick_meal: value
                  }))
                }
              />

              <Field
                label="CAPACIDADE DE ALIMENTOS"
                type="number"
                min={0}
                value={foodForm.food_capacity}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    food_capacity: value
                  }))
                }
              />
            </div>

            <div className="admin-notice">
              TOTAL DE ALIMENTOS:{" "}
              {numberValue(foodForm.nutritive) +
                numberValue(foodForm.energetic) +
                numberValue(foodForm.quick_meal)}{" "}
              / {numberValue(foodForm.food_capacity)}
            </div>

            <h2 style={{ marginTop: 28 }}>ESTOQUE DE ÁGUA</h2>

            <div className="admin-grid">
              <Field
                label="ÁGUA DISPONÍVEL"
                type="number"
                min={0}
                value={foodForm.water}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    water: value
                  }))
                }
              />

              <Field
                label="CAPACIDADE DE ÁGUA"
                type="number"
                min={0}
                value={foodForm.water_capacity}
                onChange={(value) =>
                  setFoodForm((current) => ({
                    ...current,
                    water_capacity: value
                  }))
                }
              />
            </div>

            <div className="admin-notice">
              ÁGUA: {numberValue(foodForm.water)} /{" "}
              {numberValue(foodForm.water_capacity)}
            </div>

            <button
              className="primary-action"
              disabled={saving || isDestroyed}
              onClick={() => void saveFood()}
              style={{ marginTop: 20 }}
            >
              {saving ? "SALVANDO..." : "SALVAR ESTOQUE DO FRIGOBAR"}
            </button>
          </div>
        </div>
      )}

      {active === "van_repairs" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="MAINTENANCE // REPAIR REQUESTS"
            title="SOLICITAÇÕES DE REPARO"
            description="CONSULTE E ANALISE AS SOLICITAÇÕES DE MANUTENÇÃO DA VAN."
          />

          <div className="admin-grid" style={{ marginBottom: 24 }}>
            <article className="admin-card">
              <div className="eyebrow">TOTAL</div>
              <strong>{records.van_repairs.length}</strong>
              <p>SOLICITAÇÕES DE REPARO</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">PENDENTES</div>
              <strong>
                {
                  records.van_repairs.filter(
                    (repair) => repair.status === "pending"
                  ).length
                }
              </strong>
              <p>AGUARDANDO ANÁLISE</p>
            </article>

            <article className="admin-card">
              <div className="eyebrow">APROVADAS</div>
              <strong>
                {
                  records.van_repairs.filter(
                    (repair) => repair.status === "approved"
                  ).length
                }
              </strong>
              <p>REPAROS APROVADOS</p>
            </article>
          </div>

          {records.van_repairs.length === 0 ? (
            <div className="empty-state">
              <p>NENHUMA SOLICITAÇÃO DE REPARO ENCONTRADA.</p>
            </div>
          ) : (
            <div className="admin-grid">
              {records.van_repairs.map((repair) => {
                const pending = repair.status === "pending";

                const defect = records.van_defects.find(
                  (item) => item.id === repair.defect_id
                );

                return (
                  <article className="admin-card" key={repair.id}>
                    <div className="eyebrow">SOLICITAÇÃO DE REPARO</div>

                    <h2>
                      {String(repair.repair_type ?? "REPARO NÃO IDENTIFICADO")
                        .replaceAll("_", " ")
                        .toUpperCase()}
                    </h2>

                    <p>
                      <strong>STATUS:</strong>{" "}
                      {String(repair.status ?? "pending").toUpperCase()}
                    </p>

                    <p>
                      <strong>CUSTO EM SUCATAS:</strong>{" "}
                      {numberValue(repair.scrap_cost)}
                    </p>

                    {repair.hp_amount !== null &&
                      repair.hp_amount !== undefined && (
                        <p>
                          <strong>PV A RESTAURAR:</strong>{" "}
                          {numberValue(repair.hp_amount)}
                        </p>
                      )}

                    {repair.defect_id && (
                      <p>
                        <strong>DEFEITO RELACIONADO:</strong>{" "}
                        {String(defect?.defect_name ?? repair.defect_id)}
                      </p>
                    )}

                    <p>
                      <strong>SOLICITADO EM:</strong>{" "}
                      {dateLabel(repair.created_at)}
                    </p>

                    {repair.request_note && (
                      <div className="admin-notice">
                        <strong>OBSERVAÇÃO DA SOLICITAÇÃO</strong>
                        <p>{String(repair.request_note)}</p>
                      </div>
                    )}

                    {pending && (
                      <>
                        <TextAreaField
                          label="OBSERVAÇÃO ADMINISTRATIVA"
                          value={repairNotes[String(repair.id)] ?? ""}
                          onChange={(value) =>
                            setRepairNotes((current) => ({
                              ...current,
                              [String(repair.id)]: value
                            }))
                          }
                          placeholder="Observação opcional sobre a análise..."
                        />

                        <div
                          style={{
                            display: "flex",
                            gap: 10,
                            flexWrap: "wrap"
                          }}
                        >
                          <button
                            className="primary-action"
                            disabled={saving}
                            onClick={() =>
                              void reviewRepair(repair, "approved")
                            }
                          >
                            APROVAR
                          </button>

                          <button
                            className="primary-action"
                            disabled={saving}
                            onClick={() =>
                              void reviewRepair(repair, "rejected")
                            }
                            style={{
                              background: "rgba(176,44,44,0.15)",
                              border: "1px solid #b02c2c"
                            }}
                          >
                            REJEITAR
                          </button>
                        </div>
                      </>
                    )}

                    {!pending && (
                      <div className="admin-notice">
                        <p>
                          <strong>ANALISADO EM:</strong>{" "}
                          {dateLabel(repair.reviewed_at)}
                        </p>

                        {repair.review_note && (
                          <p>
                            <strong>OBSERVAÇÃO:</strong>{" "}
                            {String(repair.review_note)}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="admin-notice" style={{ marginTop: 24 }}>
            A APROVAÇÃO OU REJEIÇÃO ALTERA O STATUS DA SOLICITAÇÃO.
            A EXECUÇÃO MECÂNICA DO REPARO NÃO É AUTOMATIZADA NESTA TELA.
          </div>
        </div>
      )}

      {active === "van_events" && (
        <div style={{ marginTop: 35 }}>
          <SectionTitle
            eyebrow="OPERATIONAL RECORDS // EVENT LOG"
            title="HISTÓRICO DE EVENTOS"
            description="CONSULTE AS ALTERAÇÕES E OS ACONTECIMENTOS REGISTRADOS NA VAN."
          />

          <button
            className="primary-action"
            onClick={() => void loadData()}
            disabled={loading}
            style={{ marginBottom: 20 }}
          >
            {loading ? "CONSULTANDO..." : "ATUALIZAR HISTÓRICO"}
          </button>

          {records.van_events.length === 0 ? (
            <div className="empty-state">
              <p>NENHUM EVENTO REGISTRADO.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              {[...records.van_events]
                .sort(
                  (a, b) =>
                    new Date(String(b.created_at)).getTime() -
                    new Date(String(a.created_at)).getTime()
                )
                .map((event) => (
                  <article className="admin-card" key={event.id}>
                    <div className="eyebrow">
                      {String(event.event_type ?? "EVENTO").toUpperCase()}
                    </div>

                    <h2>{String(event.description ?? "SEM DESCRIÇÃO")}</h2>

                    <p>
                      <strong>DATA:</strong> {dateLabel(event.created_at)}
                    </p>

                    {event.actor_id && (
                      <p>
                        <strong>RESPONSÁVEL:</strong>{" "}
                        {String(event.actor_id)}
                      </p>
                    )}

                    {event.event_data && (
                      <details style={{ marginTop: 12 }}>
                        <summary style={{ cursor: "pointer" }}>
                          VISUALIZAR DADOS DO EVENTO
                        </summary>

                        <pre
                          style={{
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                            padding: 12,
                            marginTop: 10,
                            background: "rgba(0,0,0,0.25)",
                            border: "1px solid rgba(255,255,255,0.1)"
                          }}
                        >
                          {JSON.stringify(event.event_data, null, 2)}
                        </pre>
                      </details>
                    )}
                  </article>
                ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
