
"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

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

type VanRow = Record<string, unknown>;
type VanData = Record<VanTableKey, VanRow[]>;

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

type Props = {
  data: VanData;
  errors: Partial<Record<VanTableKey, string>>;
  role: string | null;
  loading: boolean;
  selectedZone: string | null;
  notice: string;
  setNotice: (message: string) => void;
  stateSummary: StateSummary;
};

const MAIN_WEAPONS = [
  "weapon_metralhadora",
  "weapon_m134",
  "weapon_missile_launcher",
  "weapon_flamethrower",
  "weapon_snowplow"
];

const SPIKED_ARMOR = "weapon_spiked_armor";
const ARMED_CODE = "armed";

const WEAPON_DETAILS: Record<string, {
  damage: string;
  critical: string;
  range: string;
  damageType: string;
  ammunition: string;
  description: string;
}> = {
  weapon_metralhadora: {
    damage: "2d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "Balas longas",
    description:
      "Uma arma de fogo pesada e ultrajante é alvejado por uma dessas enquanto faz uma curva aberta. Ela ignora 20 de redução de dano balístico do alvo alvejado."
  },
  weapon_m134: {
    damage: "3d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "Balas longas",
    description:
      "Uma super metralhadora de alta qualidade e extremamente forte para obliterar simples veículos. Podendo ser colocada em todos os lados sem problemas do veículo, porém, por causa de seu grande peso e cadência de ataque o piloto sofre -1d em AGI todas as vezes que desferir um ataque enquanto estiver pilotando, menos para veículos enormes e colossais. Sempre que um resultado de 12 aparecer em um dado de dano ao utilizar a M134 Minigun, adicione +1d adicional de dano."
  },
  weapon_missile_launcher: {
    damage: "6d8",
    critical: "20/x5",
    range: "Longa",
    damageType: "Fogo/Impacto",
    ammunition: "Mísseis",
    description:
      "Mísseis totalmente teleguiados, eles são colocados com muito cuidado dentro da lataria do veículo, e quando é acionado é recarregado com cuidado durante uma rodada, e será preciso mais outra rodada para analisar e localizar o alvo, sendo assim, na terceira rodada o ataque teleguiado, sendo quase impossível de ser esquivado, apenas motoristas que estão além das capacidades humanas podem. É preciso cinco rodadas para poder escapar do míssil, precisando tirar 18, 19 ou 20 em Pilotagem nessas cinco rodadas consecutivamente para cada rodada."
  },
  weapon_spiked_armor: {
    damage: "3d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "—",
    description:
      "A lataria do carro fica com espinhos (não tão grandes) que o protegem de possíveis impactos vindos ao veículo, podendo causar um pouco de dano de volta. Só pode ser usado quando o veículo for médio para cima, ganhando +1d quanto maior o veículo for (Grande +1, Enorme +2 e Colossal +3)."
  },
  weapon_flamethrower: {
    damage: "1d8",
    critical: "20/x3",
    range: "Corpo-a-corpo",
    damageType: "Fogo",
    ammunition: "Combustível",
    description:
      "Lança-Chamas especializados para serem utilizados para derreter a lataria e causar desfoque no alvo. O alvo precisa fazer um teste de Fortitude (sua DT é = 10 + Nível de NEX + AGI) para não ficar 'Ofuscado' e precisa fazer um teste igualmente de Pilotagem logo após isso para não sair da pista ou acabar causando problemas. Veículos que tem partes abertas causam danos no motorista igualmente (motos, conversíveis etc)."
  },
  weapon_snowplow: {
    damage: "1d12",
    critical: "20/x2",
    range: "Corpo-a-corpo",
    damageType: "Impacto",
    ammunition: "—",
    description:
      "Usada principalmente para limpar neve em tempos desse tipo, a pá também pode ser bastante útil para limpar corpos, e aqui não é diferente. Caso desfere um ataque usando o veículo que está pilotando na parte dos lados, frente e trás diretamente, além de causar o dano faz o veículo alvo ficar estabilizado, obrigando ao piloto do veículo alvo fazer um teste de Pilotagem com -1d no teste (sua DT é = 10 + Nível de NEX + AGI) para poder estabilizar o veículo, caso falhe, ele terá que rodar uma moeda (1d2), 1 sendo capotar recebendo x5 o dano recebido no veículo para todos dentro do veículo capotando o veículo e 2 irá apenas pará-lo bruscamente."
  }
};

function value(row: VanRow, key: string, fallback: unknown = "") {
  return row[key] ?? fallback;
}

function numeric(input: unknown, fallback = 0): number {
  const result = Number(input);
  return Number.isFinite(result) ? result : fallback;
}

function text(input: unknown): string {
  if (input === null || input === undefined || input === "") return "—";
  return String(input);
}

function Button({
  children,
  onClick,
  disabled = false,
  danger = false
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: danger
          ? "1px solid #a52b2b"
          : "1px solid rgba(255,255,255,.18)",
        background: danger
          ? "rgba(150,25,25,.2)"
          : "rgba(255,255,255,.06)",
        color: "#eee",
        padding: "10px 14px",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? .5 : 1,
        fontWeight: 700,
        letterSpacing: ".04em"
      }}
    >
      {children}
    </button>
  );
}

function Panel({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{
        border: "1px solid rgba(255,255,255,.12)",
        background: "rgba(0,0,0,.2)",
        padding: 16,
        marginTop: 14,
        minWidth: 0
      }}
    >
      <h3 style={{ marginTop: 0, letterSpacing: ".06em" }}>{title}</h3>
      {children}
    </section>
  );
}

function Stat({
  label,
  value
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: 12,
        border: "1px solid rgba(255,255,255,.1)",
        background: "rgba(255,255,255,.025)"
      }}
    >
      <small style={{ opacity: .65 }}>{label}</small>
      <div style={{ fontSize: 20, fontWeight: 800, marginTop: 5 }}>
        {value}
      </div>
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
}: Props) {
  const isAdmin = role === "admin";
  const [activeTab, setActiveTab] = useState("melhorias");
  const [busy, setBusy] = useState(false);
  const [inventoryName, setInventoryName] = useState("");
  const [inventoryDescription, setInventoryDescription] = useState("");
  const [inventoryQuantity, setInventoryQuantity] = useState("1");
  const [foodValues, setFoodValues] = useState({
    nutritive: String(value(data.van_food[0] ?? {}, "nutritive", 2)),
    energetic: String(value(data.van_food[0] ?? {}, "energetic", 2)),
    quick_meal: String(value(data.van_food[0] ?? {}, "quick_meal", 1)),
    water: String(value(data.van_food[0] ?? {}, "water", 5))
  });

  const catalog = data.van_upgrade_catalog;
  const installed = data.van_upgrades;
  const requests = data.van_upgrade_requests;

  const installedCodes = useMemo(
    () => installed.map((item) => String(value(item, "upgrade_code"))),
    [installed]
  );

  const installedMainWeapon = installedCodes.find((code) =>
    MAIN_WEAPONS.includes(code)
  );

  const installedSpikedArmor = installedCodes.includes(SPIKED_ARMOR);
  const hasArmed = installedCodes.includes(ARMED_CODE);

  const pendingCodes = requests
    .filter((request) => value(request, "status") === "pending")
    .map((request) => String(value(request, "upgrade_code")));

  const installedSlots = installed.reduce((total, item) => {
    const code = String(value(item, "upgrade_code"));
    const catalogItem = catalog.find((entry) => value(entry, "code") === code);

    if (
      value(catalogItem ?? {}, "counts_toward_limit", true) === false ||
      value(catalogItem ?? {}, "is_preinstalled", false) === true
    ) {
      return total;
    }

    return total + Math.max(1, numeric(value(item, "quantity"), 1));
  }, 0);

  const inventoryUsed = data.van_inventory.reduce(
    (total, item) =>
      total +
      Math.max(1, numeric(value(item, "spaces"), 1)) *
        Math.max(1, numeric(value(item, "quantity"), 1)),
    0
  );

  const tabs = [
    ["melhorias", "MELHORIAS E ARMAS"],
    ["inventario", "INVENTÁRIO"],
    ["frigobar", "FRIGOBAR"],
    ["reparos", "REPAROS"],
    ["historico", "HISTÓRICO"]
  ];

  async function refreshNotice(message: string) {
    setNotice(message);
  }

  async function requestUpgrade(item: VanRow) {
    const client = supabase;
    if (!client || busy) return;

    const code = String(value(item, "code"));
    const name = String(value(item, "name", code));
    const isWeapon = MAIN_WEAPONS.includes(code) || code === SPIKED_ARMOR;

    if (isWeapon && !hasArmed) {
      setNotice("É NECESSÁRIO INSTALAR ARMADO ANTES DE SOLICITAR UMA ARMA.");
      return;
    }

    if (isWeapon && code !== SPIKED_ARMOR && installedMainWeapon) {
      setNotice(
        "JÁ EXISTE UMA ARMA PRINCIPAL INSTALADA. SOLICITE A TROCA DELA."
      );
      return;
    }

    if (pendingCodes.includes(code)) {
      setNotice("JÁ EXISTE UMA SOLICITAÇÃO PENDENTE PARA ESTA MELHORIA.");
      return;
    }

    if (
      isWeapon &&
      code !== SPIKED_ARMOR &&
      pendingCodes.some((pending) => MAIN_WEAPONS.includes(pending))
    ) {
      setNotice("JÁ EXISTE UMA SOLICITAÇÃO PENDENTE DE ARMA PRINCIPAL.");
      return;
    }

    setBusy(true);
    setNotice("");

    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sessão não encontrada.");

      const { error } = await client.from("van_upgrade_requests").insert({
        upgrade_code: code,
        status: "pending",
        requested_by: userData.user.id
      });

      if (error) throw error;

      setNotice(`SOLICITAÇÃO DE "${name}" ENVIADA AO MESTRE.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `FALHA AO SOLICITAR: ${error.message}`
          : "NÃO FOI POSSÍVEL ENVIAR A SOLICITAÇÃO."
      );
    } finally {
      setBusy(false);
    }
  }

  async function installAsAdmin(item: VanRow) {
    const client = supabase;
    if (!client || busy || !isAdmin) return;

    const code = String(value(item, "code"));
    const name = String(value(item, "name", code));
    const isMainWeapon = MAIN_WEAPONS.includes(code);
    const isArmor = code === SPIKED_ARMOR;
    const isWeapon = isMainWeapon || isArmor;

    if (isWeapon && !hasArmed) {
      setNotice("INSTALE ARMADO ANTES DE INSTALAR QUALQUER ARMA.");
      return;
    }

    if (isMainWeapon && installedMainWeapon && installedMainWeapon !== code) {
      setNotice("REMOVA A ARMA PRINCIPAL ATUAL ANTES DE INSTALAR OUTRA.");
      return;
    }

    if (installedCodes.includes(code)) {
      setNotice("ESTA MELHORIA JÁ ESTÁ INSTALADA.");
      return;
    }

    const countsTowardLimit =
      value(item, "counts_toward_limit", true) !== false &&
      value(item, "is_preinstalled", false) !== true;

    if (countsTowardLimit && installedSlots >= 5) {
      setNotice("LIMITE DE CINCO ESPAÇOS DE MELHORIAS ATINGIDO.");
      return;
    }

    const cost = isWeapon ? 0 : numeric(value(item, "cost_scrap"));

    if (
      !value(item, "is_preinstalled", false) &&
      numeric(stateSummary.scrapCount) < cost
    ) {
      setNotice("SUCATAS INSUFICIENTES.");
      return;
    }

    if (!window.confirm(`INSTALAR ${name}? CUSTO: ${cost} SUCATAS.`)) return;

    setBusy(true);
    setNotice("");

    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;

      const { error: insertError } = await client.from("van_upgrades").insert({
        upgrade_code: code,
        quantity: 1,
        installed_at: new Date().toISOString(),
        installed_by: userData.user?.id ?? null,
        notes: ""
      });

      if (insertError) throw insertError;

      if (cost > 0) {
        const state = data.van_state[0];
        if (!state) throw new Error("Registro da Van não encontrado.");

        const { error: scrapError } = await client
          .from("van_state")
          .update({
            scrap_count: numeric(value(state, "scrap_count")) - cost,
            updated_at: new Date().toISOString(),
            updated_by: userData.user?.id ?? null
          })
          .eq("id", state.id);

        if (scrapError) throw scrapError;
      }

      setNotice(`"${name}" INSTALADA. ATUALIZE A PÁGINA PARA SINCRONIZAR.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `FALHA AO INSTALAR: ${error.message}`
          : "FALHA AO INSTALAR A MELHORIA."
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeUpgrade(item: VanRow) {
    const client = supabase;
    if (!client || busy || !isAdmin) return;

    const code = String(value(item, "upgrade_code"));

    if (code === ARMED_CODE) {
      const installedWeapons = installedCodes.filter(
        (installedCode) =>
          MAIN_WEAPONS.includes(installedCode) ||
          installedCode === SPIKED_ARMOR
      );

      if (installedWeapons.length > 0) {
        setNotice(
          "NÃO É POSSÍVEL REMOVER ARMADO ENQUANTO EXISTIR QUALQUER ARMA INSTALADA. REMOVA PRIMEIRO TODAS AS ARMAS."
        );
        return;
      }
    }

    const catalogItem = catalog.find((entry) => value(entry, "code") === code);
    const name = String(value(catalogItem ?? {}, "name", code));

    if (!window.confirm(`REMOVER "${name}" DA VAN?`)) return;

    setBusy(true);
    setNotice("");

    try {
      const { error } = await client
        .from("van_upgrades")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      setNotice(`"${name}" REMOVIDA. ATUALIZE A PÁGINA PARA SINCRONIZAR.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `FALHA AO REMOVER: ${error.message}`
          : "FALHA AO REMOVER A MELHORIA."
      );
    } finally {
      setBusy(false);
    }
  }

  async function reviewRequest(request: VanRow, approve: boolean) {
    const client = supabase;
    if (!client || busy || !isAdmin) return;

    const requestId = String(value(request, "id"));
    const functionName = approve
      ? "admin_approve_van_upgrade_request"
      : "admin_reject_van_upgrade_request";

    if (!window.confirm(approve ? "APROVAR E INSTALAR ESTA SOLICITAÇÃO?" : "REJEITAR ESTA SOLICITAÇÃO?")) {
      return;
    }

    const note = window.prompt("OBSERVAÇÃO ADMINISTRATIVA (OPCIONAL):", "") ?? "";

    setBusy(true);
    setNotice("");

    try {
      const { data: result, error } = await client.rpc(functionName, {
        p_request_id: requestId,
        p_review_note: note.trim()
      });

      if (error) throw error;

      setNotice(
        result?.message ??
          (approve ? "SOLICITAÇÃO APROVADA." : "SOLICITAÇÃO REJEITADA.")
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `FALHA AO ANALISAR SOLICITAÇÃO: ${error.message}`
          : "FALHA AO ANALISAR SOLICITAÇÃO."
      );
    } finally {
      setBusy(false);
    }
  }

  async function addInventoryItem() {
    const client = supabase;
    if (!client || busy) return;

    const name = inventoryName.trim();
    const quantity = Math.max(1, Math.floor(numeric(inventoryQuantity, 1)));

    if (!name) {
      setNotice("INFORME O NOME DO ITEM.");
      return;
    }

    if (inventoryUsed + quantity > numeric(stateSummary.storageCapacity, 10)) {
      setNotice("ESPAÇO INSUFICIENTE NO ARMAZÉM PRINCIPAL.");
      return;
    }

    setBusy(true);
    setNotice("");

    try {
      const { data: userData } = await client.auth.getUser();

      const { error } = await client.from("van_inventory").insert({
        name,
        description: inventoryDescription.trim(),
        item_type: "geral",
        storage_area: "main",
        spaces: 1,
        quantity,
        created_by: userData.user?.id ?? null,
        updated_by: userData.user?.id ?? null
      });

      if (error) throw error;

      setInventoryName("");
      setInventoryDescription("");
      setInventoryQuantity("1");
      setNotice("ITEM ADICIONADO. ATUALIZE A PÁGINA PARA SINCRONIZAR.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `FALHA AO ADICIONAR ITEM: ${error.message}`
          : "FALHA AO ADICIONAR ITEM."
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteInventoryItem(item: VanRow) {
    const client = supabase;
    if (!client || busy) return;

    if (!window.confirm(`REMOVER "${text(value(item, "name"))}" DO INVENTÁRIO?`)) {
      return;
    }

    setBusy(true);
    try {
      const { error } = await client
        .from("van_inventory")
        .delete()
        .eq("id", item.id);

      if (error) throw error;
      setNotice("ITEM REMOVIDO. ATUALIZE A PÁGINA PARA SINCRONIZAR.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "FALHA AO REMOVER ITEM."
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveFood() {
    const client = supabase;
    if (!client || busy) return;

    const payload = {
      id: 1,
      nutritive: Math.max(0, Math.floor(numeric(foodValues.nutritive))),
      energetic: Math.max(0, Math.floor(numeric(foodValues.energetic))),
      quick_meal: Math.max(0, Math.floor(numeric(foodValues.quick_meal))),
      water: Math.max(0, Math.floor(numeric(foodValues.water))),
      food_capacity: 6,
      water_capacity: 6,
      updated_at: new Date().toISOString()
    };

    if (
      payload.nutritive + payload.energetic + payload.quick_meal >
      payload.food_capacity
    ) {
      setNotice("O ESTOQUE DE ALIMENTOS ULTRAPASSA O LIMITE DE SEIS.");
      return;
    }

    if (payload.water > payload.water_capacity) {
      setNotice("O ESTOQUE DE ÁGUA ULTRAPASSA O LIMITE DE SEIS.");
      return;
    }

    setBusy(true);
    try {
      const { data: userData } = await client.auth.getUser();

      const { error } = await client.from("van_food").upsert({
        ...payload,
        updated_by: userData.user?.id ?? null
      });

      if (error) throw error;
      setNotice("FRIGOBAR ATUALIZADO. ATUALIZE A PÁGINA PARA SINCRONIZAR.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "FALHA AO SALVAR FRIGOBAR."
      );
    } finally {
      setBusy(false);
    }
  }

  const pendingRequests = requests.filter(
    (request) => value(request, "status") === "pending"
  );

  return (
    <aside style={{ minWidth: 0, color: "#eee" }}>
      <Panel title="ESTADO OPERACIONAL">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(105px,1fr))",
            gap: 8
          }}
        >
          <Stat label="INTEGRIDADE" value={`${text(stateSummary.hp)} / ${text(stateSummary.hpMax)}`} />
          <Stat label="COMBUSTÍVEL" value={`${text(stateSummary.fuel)}d6 / ${text(stateSummary.fuelMax)}d6`} />
          <Stat label="DEFESA" value={text(stateSummary.defense)} />
          <Stat label="RD" value={text(stateSummary.rd)} />
          <Stat label="SUCATAS" value={`${text(stateSummary.scrapCount)} / ${text(stateSummary.scrapCapacity)}`} />
          <Stat label="OCUPANTES" value={text(stateSummary.seatsMax)} />
          <Stat label="ARMAZÉM" value={`${inventoryUsed} / ${text(stateSummary.storageCapacity)}`} />
          <Stat label="MELHORIAS" value={`${installedSlots} / 5`} />
        </div>
      </Panel>

      {selectedZone && (
        <Panel title="SETOR SELECIONADO">
          <p>{selectedZone}</p>
          <small>
            Os controles disponíveis para este setor aparecem nos painéis abaixo.
          </small>
        </Panel>
      )}

      <nav
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          marginTop: 18
        }}
      >
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            style={{
              padding: "10px 12px",
              background: activeTab === id ? "#762323" : "rgba(255,255,255,.05)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,.15)",
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 800
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {notice && (
        <div
          role="status"
          style={{
            border: "1px solid rgba(176,44,44,.7)",
            padding: 12,
            marginTop: 14,
            background: "rgba(176,44,44,.1)",
            overflowWrap: "anywhere"
          }}
        >
          {notice}
        </div>
      )}

      {loading && <p>CARREGANDO DADOS DA VAN…</p>}

      {activeTab === "melhorias" && (
        <>
          <Panel title="CATÁLOGO DE MELHORIAS">
            <p style={{ opacity: .7 }}>
              Melhorias instaladas: {installedSlots}/5 espaços. Armamentos
              não ocupam espaços. Armado ocupa um espaço.
            </p>

            {errors.van_upgrade_catalog && (
              <p role="alert">{errors.van_upgrade_catalog}</p>
            )}

            {catalog.map((item) => {
              const code = String(value(item, "code"));
              const name = String(value(item, "name", code));
              const weapon = MAIN_WEAPONS.includes(code) || code === SPIKED_ARMOR;
              const details = WEAPON_DETAILS[code];
              const isInstalled = installedCodes.includes(code);
              const pending = pendingCodes.includes(code);
              const isMain = MAIN_WEAPONS.includes(code);
              const isArmedItem = code === ARMED_CODE;

              const blockedByArmed = weapon && !hasArmed;
              const blockedByMainWeapon =
                isMain && !!installedMainWeapon && installedMainWeapon !== code;
              const blockedByArmor = code === SPIKED_ARMOR && installedSpikedArmor;

              return (
                <article
                  key={code}
                  style={{
                    border: "1px solid rgba(255,255,255,.12)",
                    padding: 14,
                    marginTop: 12,
                    background: "rgba(255,255,255,.025)"
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "wrap"
                    }}
                  >
                    <strong>{name}</strong>
                    <span style={{ color: isInstalled ? "#8acb91" : "#bbb" }}>
                      {isInstalled ? "INSTALADA" : pending ? "SOLICITAÇÃO PENDENTE" : "DISPONÍVEL"}
                    </span>
                  </div>

                  <p>{text(value(item, "description"))}</p>

                  {details && (
                    <div
                      style={{
                        border: "1px solid rgba(176,44,44,.35)",
                        padding: 12,
                        margin: "10px 0",
                        background: "rgba(176,44,44,.06)"
                      }}
                    >
                      <strong>INFORMAÇÕES DE COMBATE</strong>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit,minmax(110px,1fr))",
                          gap: 8,
                          margin: "10px 0"
                        }}
                      >
                        <Stat label="DANO" value={details.damage} />
                        <Stat label="CRÍTICO" value={details.critical} />
                        <Stat label="ALCANCE" value={details.range} />
                        <Stat label="TIPO" value={details.damageType} />
                        <Stat label="MUNIÇÃO" value={details.ammunition} />
                      </div>
                      <p>{details.description}</p>
                    </div>
                  )}

                  <p>
                    <strong>Custo:</strong>{" "}
                    {weapon ? "0 sucatas" : `${numeric(value(item, "cost_scrap"))} sucatas`}
                  </p>
                  <p>
                    <strong>Requisitos:</strong> {text(value(item, "requirements"))}
                  </p>
                  <p>
                    <strong>Efeito:</strong> {text(value(item, "mechanical_effect"))}
                  </p>

                  {isArmedItem && (
                    <p style={{ color: "#e4b86b" }}>
                      Armado ocupa 1 dos 5 espaços e é obrigatório para instalar
                      qualquer armamento.
                    </p>
                  )}

                  {weapon && (
                    <p style={{ color: "#e4b86b" }}>
                      Armamento: não ocupa espaço de melhoria e não possui custo
                      em sucatas. A instalação depende de Armado.
                    </p>
                  )}

                  {!isInstalled && !isAdmin && (
                    <Button
                      disabled={
                        busy ||
                        pending ||
                        blockedByArmed ||
                        blockedByMainWeapon ||
                        blockedByArmor
                      }
                      onClick={() => void requestUpgrade(item)}
                    >
                      {blockedByArmed
                        ? "ARMADO NECESSÁRIO"
                        : blockedByMainWeapon
                          ? "TROQUE A ARMA ATUAL"
                          : blockedByArmor
                            ? "JÁ INSTALADA"
                            : pending
                              ? "SOLICITAÇÃO PENDENTE"
                              : "SOLICITAR INSTALAÇÃO"}
                    </Button>
                  )}

                  {!isInstalled && isAdmin && (
                    <Button
                      disabled={
                        busy ||
                        blockedByArmed ||
                        blockedByMainWeapon ||
                        blockedByArmor
                      }
                      onClick={() => void installAsAdmin(item)}
                    >
                      {blockedByArmed
                        ? "INSTALE ARMADO PRIMEIRO"
                        : blockedByMainWeapon
                          ? "REMOVA A ARMA ATUAL PRIMEIRO"
                          : "INSTALAR"}
                    </Button>
                  )}

                  {isInstalled && isAdmin && (
                    <Button
                      danger
                      disabled={busy}
                      onClick={() => {
                        const row = installed.find(
                          (entry) => value(entry, "upgrade_code") === code
                        );
                        if (row) void removeUpgrade(row);
                      }}
                    >
                      REMOVER
                    </Button>
                  )}
                </article>
              );
            })}
          </Panel>

          <Panel title="MELHORIAS INSTALADAS">
            {installed.length === 0 && <p>NENHUMA MELHORIA INSTALADA.</p>}

            {installed.map((item) => {
              const code = String(value(item, "upgrade_code"));
              const catalogItem = catalog.find(
                (entry) => value(entry, "code") === code
              );

              return (
                <div
                  key={String(value(item, "id", code))}
                  style={{
                    padding: 10,
                    borderBottom: "1px solid rgba(255,255,255,.1)"
                  }}
                >
                  <strong>{text(value(catalogItem ?? {}, "name", code))}</strong>
                  <span style={{ opacity: .7, marginLeft: 8 }}>
                    ×{text(value(item, "quantity", 1))}
                  </span>
                  {isAdmin && (
                    <div style={{ marginTop: 8 }}>
                      <Button danger disabled={busy} onClick={() => void removeUpgrade(item)}>
                        REMOVER MELHORIA
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </Panel>

          <Panel title={isAdmin ? "SOLICITAÇÕES DOS JOGADORES" : "MINHAS SOLICITAÇÕES"}>
            {pendingRequests.length === 0 && <p>NENHUMA SOLICITAÇÃO PENDENTE.</p>}

            {pendingRequests.map((request) => {
              const code = String(value(request, "upgrade_code"));
              const item = catalog.find((entry) => value(entry, "code") === code);

              return (
                <div
                  key={String(value(request, "id"))}
                  style={{
                    padding: 12,
                    borderBottom: "1px solid rgba(255,255,255,.1)"
                  }}
                >
                  <strong>{text(value(item ?? {}, "name", code))}</strong>
                  <p>Status: PENDENTE</p>

                  {isAdmin && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Button disabled={busy} onClick={() => void reviewRequest(request, true)}>
                        APROVAR E INSTALAR
                      </Button>
                      <Button danger disabled={busy} onClick={() => void reviewRequest(request, false)}>
                        REJEITAR
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </Panel>
        </>
      )}

      {activeTab === "inventario" && (
        <Panel title="ARMAZÉM PRINCIPAL">
          <p>
            Ocupação: {inventoryUsed}/{text(stateSummary.storageCapacity)} espaços.
          </p>

          <div style={{ display: "grid", gap: 8 }}>
            <input
              value={inventoryName}
              onChange={(event) => setInventoryName(event.target.value)}
              placeholder="Nome do item"
            />
            <textarea
              value={inventoryDescription}
              onChange={(event) => setInventoryDescription(event.target.value)}
              placeholder="Descrição do item"
              rows={3}
            />
            <input
              type="number"
              min="1"
              value={inventoryQuantity}
              onChange={(event) => setInventoryQuantity(event.target.value)}
              placeholder="Quantidade"
            />
            <Button disabled={busy} onClick={() => void addInventoryItem()}>
              ADICIONAR ITEM
            </Button>
          </div>

          {data.van_inventory.map((item) => (
            <div
              key={String(value(item, "id"))}
              style={{
                padding: 12,
                borderBottom: "1px solid rgba(255,255,255,.1)"
              }}
            >
              <strong>{text(value(item, "name"))}</strong>
              <p>{text(value(item, "description"))}</p>
              <small>
                Quantidade: {text(value(item, "quantity", 1))} · Espaços por
                unidade: {text(value(item, "spaces", 1))}
              </small>
              <div style={{ marginTop: 8 }}>
                <Button danger disabled={busy} onClick={() => void deleteInventoryItem(item)}>
                  REMOVER ITEM
                </Button>
              </div>
            </div>
          ))}
        </Panel>
      )}

      {activeTab === "frigobar" && (
        <Panel title="FRIGOBAR">
          <p>
            Limite: seis unidades de alimentos e seis unidades de água.
          </p>

          {([
            ["nutritive", "REFEIÇÕES NUTRITIVAS"],
            ["energetic", "REFEIÇÕES ENERGÉTICAS"],
            ["quick_meal", "REFEIÇÕES RÁPIDAS"],
            ["water", "ÁGUA"]
          ] as const).map(([key, label]) => (
            <label
              key={key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                margin: "12px 0"
              }}
            >
              {label}
              <input
                type="number"
                min="0"
                max="6"
                value={foodValues[key]}
                onChange={(event) =>
                  setFoodValues((current) => ({
                    ...current,
                    [key]: event.target.value
                  }))
                }
                disabled={!isAdmin}
                style={{ width: 80 }}
              />
            </label>
          ))}

          {isAdmin ? (
            <Button disabled={busy} onClick={() => void saveFood()}>
              SALVAR FRIGOBAR
            </Button>
          ) : (
            <p>Os jogadores podem consultar o estoque. Alterações são administrativas.</p>
          )}

          <p>
            <strong>Nutritiva:</strong> dormir no interlúdio aumenta a recuperação
            de PV em uma vez; confortável/dobrada torna a recuperação triplicada.
          </p>
          <p>
            <strong>Energética:</strong> dormir aumenta a recuperação de PE em
            uma vez; confortável/dobrada torna a recuperação triplicada.
          </p>
          <p>
            <strong>Rápida:</strong> revisar um caso no interlúdio concede +5 no
            teste de perícia.
          </p>
        </Panel>
      )}

      {activeTab === "reparos" && (
        <Panel title="REPAROS E SOLICITAÇÕES">
          {data.van_repairs.length === 0 && <p>NENHUM REPARO REGISTRADO.</p>}

          {data.van_repairs.map((repair) => (
            <div
              key={String(value(repair, "id"))}
              style={{
                padding: 12,
                borderBottom: "1px solid rgba(255,255,255,.1)"
              }}
            >
              <strong>{text(value(repair, "repair_type"))}</strong>
              <p>Status: {text(value(repair, "status"))}</p>
              <p>Custo: {text(value(repair, "scrap_cost"))} sucatas</p>
              <p>PV: {text(value(repair, "hp_amount"))}</p>
              <p>Observação: {text(value(repair, "review_note"))}</p>
            </div>
          ))}

          <p>
            Reparos estruturais e alterações de defeitos permanecem sob controle
            administrativo.
          </p>
        </Panel>
      )}

      {activeTab === "historico" && (
        <Panel title="HISTÓRICO DA VAN">
          {data.van_events.length === 0 && <p>NENHUM EVENTO REGISTRADO.</p>}

          {data.van_events.map((event) => (
            <div
              key={String(value(event, "id"))}
              style={{
                padding: 12,
                borderBottom: "1px solid rgba(255,255,255,.1)"
              }}
            >
              <strong>{text(value(event, "event_type"))}</strong>
              <p>{text(value(event, "description"))}</p>
              <small>{text(value(event, "created_at"))}</small>
            </div>
          ))}
        </Panel>
      )}
    </aside>
  );
}
