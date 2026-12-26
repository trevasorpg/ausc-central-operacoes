
"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Fuel,
  Lock,
  Shield,
  Utensils,
  Wrench,
  Send,
  Clock3,
  Package,
  Droplets,
  Gauge,
  CalendarDays,
  Crosshair,
  Flame,
  Snowflake,
  Truck,
  Target,
  Swords
} from "lucide-react";

import type { VanData, VanRow } from "@/components/van/VanExperience";
import type { VanZone } from "@/components/van/VanStage";

import { supabase } from "@/lib/supabase";
import styles from "@/app/van/van.module.css";

/* -------------------------------------------------------------------------- */
/* TIPOS                                                                       */
/* -------------------------------------------------------------------------- */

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
  category?: string;
  cost_scrap?: number;
  description?: string;
  mechanical_effect?: string;
  requirements?: string;
  max_acquisitions?: number;
  counts_toward_limit?: boolean;
  is_preinstalled?: boolean;
};

type InstalledUpgrade = VanRow & {
  id?: string;
  upgrade_code?: string;
  quantity?: number;
};

type UpgradeRequest = VanRow & {
  id?: string;
  upgrade_code?: string;
  status?: string;
  request_note?: string;
  created_at?: string;
};

type Defect = VanRow & {
  id?: string;
  defect_code?: string;
  defect_name?: string;
  quantity?: number;
  max_quantity?: number;
  description?: string;
};

type InventoryItem = VanRow & {
  id?: string;
  name?: string;
  item_type?: string;
  storage_area?: string;
  spaces?: number;
  category?: string;
  description?: string;
  quantity?: number;
};

type FoodStock = VanRow & {
  nutritive?: number;
  energetic?: number;
  quick_meal?: number;
  water?: number;
  food_capacity?: number;
  water_capacity?: number;
};

type Repair = VanRow & {
  id?: string;
  repair_type?: string;
  hp_amount?: number;
  scrap_cost?: number;
  status?: string;
  request_note?: string;
  review_note?: string;
  created_at?: string;
  reviewed_at?: string;
};

type VanEvent = VanRow & {
  event_type?: string;
  description?: string;
  created_at?: string;
};

/* -------------------------------------------------------------------------- */
/* CATÁLOGO DE ARMAMENTOS                                                      */
/* -------------------------------------------------------------------------- */

type WeaponInfo = {
  name: string;
  damage: string;
  critical: string;
  range: string;
  damageType: string;
  ammunition: string;
  description: string;
  main: boolean;
};

const WEAPONS: Record<string, WeaponInfo> = {
  weapon_metralhadora: {
    name: "Metralhadora",
    damage: "2d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "Balas longas",
    description:
      "Uma arma de fogo pesada. Ela ignora 20 de redução de dano balístico do alvo alvejado.",
    main: true
  },

  weapon_m134: {
    name: "M134 Minigun",
    damage: "3d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "Balas longas",
    description:
      "Uma supermetralhadora de alta qualidade, extremamente forte para obliterar veículos. Pode ser colocada em todos os lados do veículo. Por causa de seu grande peso e cadência de ataque, o piloto sofre -1d em AGI todas as vezes que desferir um ataque enquanto estiver pilotando, exceto em veículos enormes e colossais. Sempre que um resultado 12 aparecer em um dado de dano, adicione +1d adicional de dano.",
    main: true
  },

  weapon_missile_launcher: {
    name: "Lança-mísseis",
    damage: "6d8",
    critical: "20/x5",
    range: "Longa",
    damageType: "Fogo / Impacto",
    ammunition: "Mísseis",
    description:
      "Mísseis totalmente teleguiados, colocados cuidadosamente dentro da lataria do veículo. O acionamento exige uma rodada para recarregar e preparar o sistema e mais uma rodada para analisar e localizar o alvo. Na terceira rodada ocorre o ataque teleguiado, sendo quase impossível de ser esquivado: apenas motoristas além das capacidades humanas podem fazê-lo. O alvo tem cinco rodadas para escapar do míssil, precisando obter 18, 19 ou 20 em Pilotagem em cada uma dessas cinco rodadas consecutivas.",
    main: true
  },

  weapon_spiked_armor: {
    name: "Couraça de Espinhos",
    damage: "3d12",
    critical: "19/x3",
    range: "Médio",
    damageType: "Balístico",
    ammunition: "Não utiliza",
    description:
      "A lataria do veículo recebe espinhos que protegem contra possíveis impactos e podem causar dano de volta. Só pode ser utilizada em veículos médios ou maiores. Recebe +1d de dano para cada categoria de tamanho acima de Médio: Grande +1d, Enorme +2d e Colossal +3d.",
    main: false
  },

  weapon_flamethrower: {
    name: "Lança-chamas",
    damage: "1d8",
    critical: "20/x3",
    range: "Corpo a corpo",
    damageType: "Fogo",
    ammunition: "Combustível",
    description:
      "Lança-chamas especializados para derreter a lataria e causar desfoque no alvo. O alvo precisa fazer um teste de Fortitude (DT = 10 + Nível de NEX + AGI) para não ficar Ofuscado. Em seguida, precisa fazer um teste de Pilotagem para não sair da pista ou causar problemas. Veículos com partes abertas, como motos e conversíveis, também causam danos ao motorista.",
    main: true
  },

  weapon_snowplow: {
    name: "Pá de neve",
    damage: "1d12",
    critical: "20/x2",
    range: "Corpo a corpo",
    damageType: "Impacto",
    ammunition: "Não utiliza",
    description:
      "Usada principalmente para limpar neve, a pá também pode ser útil para limpar corpos. Ao atacar diretamente um veículo pela frente, pelos lados ou por trás, além de causar dano, deixa o veículo alvo instável. O piloto precisa realizar um teste de Pilotagem com -1d (DT = 10 + Nível de NEX + AGI). Se falhar, deve rolar 1d2: resultado 1 significa capotar, recebendo dano x5 no veículo e atingindo todos dentro dele; resultado 2 significa parar bruscamente.",
    main: true
  }
};

const MAIN_WEAPON_CODES = Object.entries(WEAPONS)
  .filter(([, weapon]) => weapon.main)
  .map(([code]) => code);

const ALL_WEAPON_CODES = Object.keys(WEAPONS);

const PREINSTALLED_CODES = [
  "computer",
  "technological_computer",
  "fridge",
  "frigobar",
  "reclining_seats",
  "reclining_benches"
];

function isWeapon(code: string) {
  return ALL_WEAPON_CODES.includes(code);
}

function isMainWeapon(code: string) {
  return MAIN_WEAPON_CODES.includes(code);
}

function isArmored(code: string) {
  return code === "weapon_spiked_armor";
}

function isArmedUpgrade(code: string) {
  return code === "armed";
}

/* -------------------------------------------------------------------------- */
/* NAVEGAÇÃO                                                                    */
/* -------------------------------------------------------------------------- */

const sections: {
  id: string;
  title: string;
  table: VanTableKey;
  icon: typeof Boxes;
  note?: string;
}[] = [
  { id: "fuel", title: "COMBUSTÍVEL", table: "van_state", icon: Fuel },
  { id: "defects", title: "DEFEITOS", table: "van_defects", icon: AlertTriangle },
  {
    id: "upgrades",
    title: "MELHORIAS",
    table: "van_upgrade_catalog",
    icon: Wrench,
    note: "A instalação de melhorias e armamentos depende de aprovação administrativa."
  },
  { id: "inventory", title: "INVENTÁRIO", table: "van_inventory", icon: Boxes },
  { id: "food", title: "FRIGOBAR", table: "van_food", icon: Utensils },
  { id: "repairs", title: "REPAROS", table: "van_repairs", icon: Wrench },
  { id: "requests", title: "SOLICITAÇÕES", table: "van_upgrade_requests", icon: Check },
  { id: "events", title: "HISTÓRICO", table: "van_events", icon: Activity }
];

/* -------------------------------------------------------------------------- */
/* UTILITÁRIOS                                                                  */
/* -------------------------------------------------------------------------- */

function textValue(value: unknown, fallback = ""): string {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return fallback;
}

function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function humanize(value: unknown, fallback: string): string {
  return textValue(value, fallback)
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .toLocaleLowerCase("pt-BR")
    .replace(/(^\w|\s\w)/g, (letter) =>
      letter.toLocaleUpperCase("pt-BR")
    );
}

function formatDate(value: unknown): string {
  if (!value) return "Data não informada";

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) return "Data não disponível";

  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function statusLabel(status: unknown): string {
  switch (String(status ?? "").toLowerCase()) {
    case "pending": return "Aguardando aprovação";
    case "approved": return "Aprovada";
    case "rejected": return "Rejeitada";
    case "completed": return "Concluído";
    case "cancelled": return "Cancelado";
    case "in_progress": return "Em andamento";
    case "active": return "Ativo";
    case "resolved": return "Resolvido";
    default: return humanize(status, "Situação não informada");
  }
}

function statusClass(status: unknown): string {
  switch (String(status ?? "").toLowerCase()) {
    case "approved":
    case "completed":
    case "resolved":
      return styles.statusSuccess;
    case "rejected":
    case "cancelled":
      return styles.statusDanger;
    case "pending":
    case "in_progress":
      return styles.statusPending;
    default:
      return styles.statusNeutral;
  }
}

function EmptyState({
  children = "Nenhum registro disponível no momento."
}: {
  children?: string;
}) {
  return (
    <div className={styles.emptyCard}>
      <Package size={20} />
      <p>{children}</p>
    </div>
  );
}

function CardGrid({ children }: { children: ReactNode }) {
  return <div className={styles.cardGrid}>{children}</div>;
}

function InfoCard({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
  status,
  className
}: {
  icon?: typeof Boxes;
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
  status?: ReactNode;
  className?: string;
}) {
  return (
    <article className={`${styles.infoCard} ${className ?? ""}`}>
      <div className={styles.infoCardHeader}>
        <div className={styles.infoCardTitle}>
          {Icon && (
            <span className={styles.infoCardIcon}>
              <Icon size={16} />
            </span>
          )}
          <div>
            {eyebrow && <span className={styles.cardEyebrow}>{eyebrow}</span>}
            <h3>{title}</h3>
          </div>
        </div>
        {status}
      </div>

      {description && <p className={styles.cardDescription}>{description}</p>}
      {children && <div className={styles.cardContent}>{children}</div>}
    </article>
  );
}

function CardStat({
  label,
  value
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className={styles.cardStat}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function FriendlyLoadError() {
  return (
    <div className={styles.dataError}>
      <AlertTriangle size={16} />
      <div>
        <strong>INFORMAÇÕES INDISPONÍVEIS</strong>
        <p>Não foi possível carregar esta área. Tente novamente mais tarde.</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* MELHORIAS E ARMAMENTOS                                                       */
/* -------------------------------------------------------------------------- */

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

  const installedQuantity = (code: string) =>
    installedItems
      .filter((item) => item.upgrade_code === code)
      .reduce((total, item) => total + numberValue(item.quantity, 1), 0);

  const isInstalled = (code: string) => installedQuantity(code) > 0;
  const hasArmed = isInstalled("armed");

  const installedMainWeapon = MAIN_WEAPON_CODES.find(isInstalled) ?? null;

  const acquiredCount = catalogItems.reduce((total, item) => {
    const code = String(item.code ?? "");

    if (isWeapon(code)) return total;
    if (!item.counts_toward_limit) return total;

    return total + installedQuantity(code);
  }, 0);

  const pendingFor = (code: string) =>
    requestItems.some(
      (request) =>
        request.upgrade_code === code &&
        request.status === "pending"
    );

  const pendingMainWeapon = requestItems.some(
    (request) =>
      isMainWeapon(String(request.upgrade_code ?? "")) &&
      request.status === "pending"
  );

  const pendingWeaponSwap = Boolean(
    installedMainWeapon && pendingMainWeapon
  );

  const regularUpgrades = catalogItems.filter(
    (item) => !isWeapon(String(item.code ?? ""))
  );

  const weaponUpgrades = catalogItems.filter(
    (item) => isWeapon(String(item.code ?? ""))
  );

  function validateRequest(upgrade: Upgrade): string | null {
    const code = String(upgrade.code ?? "");

    if (isWeapon(code)) {
      if (!hasArmed) {
        return "É necessário instalar a melhoria Armado antes de solicitar um armamento.";
      }

      if (isMainWeapon(code)) {
        if (installedMainWeapon === code) {
          return "Este armamento já está instalado.";
        }

        if (pendingMainWeapon) {
          return "Já existe uma solicitação pendente de arma principal.";
        }
      }

      if (isArmored(code) && isInstalled(code)) {
        return "A Couraça de Espinhos já está instalada.";
      }
    }

    if (isArmedUpgrade(code)) {
      if (hasArmed) return "A melhoria Armado já está instalada.";

      if (ALL_WEAPON_CODES.some(isInstalled)) {
        return "Remova todos os armamentos antes de remover ou reinstalar Armado.";
      }
    }

    return null;
  }

  async function requestUpgrade(upgrade: Upgrade) {
    const code = String(upgrade.code ?? "");

    if (!code || !supabase) {
      onNotice("NÃO FOI POSSÍVEL ENVIAR A SOLICITAÇÃO.");
      return;
    }

    if (!operator) {
      onNotice("APENAS JOGADORES PODEM ENVIAR SOLICITAÇÕES.");
      return;
    }

    if (upgrade.is_preinstalled || PREINSTALLED_CODES.includes(code)) {
      onNotice("ESTA MELHORIA JÁ FAZ PARTE DA VAN.");
      return;
    }

    if (pendingFor(code)) {
      onNotice("JÁ EXISTE UMA SOLICITAÇÃO PENDENTE PARA ESTA MELHORIA.");
      return;
    }

    const validation = validateRequest(upgrade);

    if (validation) {
      onNotice(validation.toUpperCase());
      return;
    }

    const weapon = isWeapon(code);
    const acquired = installedQuantity(code);
    const maximum = numberValue(upgrade.max_acquisitions, 1);

    if (!weapon && acquired >= maximum) {
      onNotice("LIMITE DE AQUISIÇÕES DESTA MELHORIA ATINGIDO.");
      return;
    }

    if (
      !weapon &&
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

      if (userError) throw userError;
      if (!user) throw new Error("SUA SESSÃO NÃO FOI CONFIRMADA.");

      const noteParts: string[] = [];

      if (requestNote.trim()) {
        noteParts.push(requestNote.trim());
      }

      if (isMainWeapon(code) && installedMainWeapon) {
        noteParts.push(
          `SOLICITAÇÃO DE TROCA: substituir ${WEAPONS[installedMainWeapon].name} por ${WEAPONS[code].name}.`
        );
      }

      if (isArmored(code)) {
        noteParts.push(
          "ARMAMENTO SECUNDÁRIO: pode coexistir com uma arma principal."
        );
      }

      const { error } = await supabase
        .from("van_upgrade_requests")
        .insert({
          upgrade_code: code,
          requested_by: user.id,
          status: "pending",
          request_note: noteParts.join("\n")
        });

      if (error) throw error;

      onSubmitted(code);
      setRequestNote("");

      onNotice(
        `SOLICITAÇÃO DE "${WEAPONS[code]?.name ?? upgrade.name}" ENVIADA COM SUCESSO.`
      );
    } catch (error: unknown) {
      console.error("[AUSC] Erro ao solicitar melhoria:", error);

      onNotice(
        error instanceof Error
          ? `NÃO FOI POSSÍVEL ENVIAR A SOLICITAÇÃO: ${error.message}`
          : "OCORREU UM ERRO AO ENVIAR A SOLICITAÇÃO."
      );
    } finally {
      setSubmitting(null);
    }
  }

  const renderUpgradeCard = (upgrade: Upgrade) => {
    const code = String(upgrade.code ?? "");
    const weapon = isWeapon(code);
    const weaponInfo = WEAPONS[code];

    const quantity = installedQuantity(code);
    const maximum = numberValue(upgrade.max_acquisitions, 1);

    const preinstalled =
      Boolean(upgrade.is_preinstalled) ||
      PREINSTALLED_CODES.includes(code);

    const pending = pendingFor(code);
    const reachedMaximum = quantity >= maximum;

    const reachedGlobalLimit =
      !weapon &&
      Boolean(upgrade.counts_toward_limit) &&
      acquiredCount >= 5;

    const validation = validateRequest(upgrade);

    const unavailable =
      preinstalled ||
      pending ||
      reachedMaximum ||
      reachedGlobalLimit ||
      Boolean(validation);

    const isCurrentWeapon =
      isMainWeapon(code) && installedMainWeapon === code;

    return (
      <InfoCard
        key={code}
        eyebrow={
          weapon
            ? "ARMAMENTO ESPECIAL"
            : humanize(upgrade.category, "Melhoria")
        }
        title={
          weaponInfo?.name ??
          textValue(upgrade.name, "Melhoria sem nome")
        }
        description={
          weaponInfo?.description ??
          textValue(upgrade.description, "Nenhuma descrição disponível.")
        }
        icon={weapon ? Crosshair : Wrench}
        className={
          preinstalled
            ? styles.cardPreinstalled
            : quantity > 0
              ? styles.cardInstalled
              : ""
        }
        status={
          preinstalled ? (
            <span className={styles.statusNeutral}>
              <Lock size={11} /> DE FÁBRICA
            </span>
          ) : quantity > 0 ? (
            <span className={styles.statusSuccess}>
              <CheckCircle2 size={12} /> INSTALADA
            </span>
          ) : pending ? (
            <span className={styles.statusPending}>PENDENTE</span>
          ) : null
        }
      >
        {weaponInfo && (
          <div className={styles.cardStats}>
            <CardStat label="DANO" value={weaponInfo.damage} />
            <CardStat label="CRÍTICO" value={weaponInfo.critical} />
            <CardStat label="ALCANCE" value={weaponInfo.range} />
            <CardStat label="TIPO" value={weaponInfo.damageType} />
            <CardStat label="MUNIÇÃO" value={weaponInfo.ammunition} />
          </div>
        )}

        {upgrade.mechanical_effect && (
          <div className={styles.effectBox}>
            <span>EFEITO CADASTRADO</span>
            <p>{textValue(upgrade.mechanical_effect)}</p>
          </div>
        )}

        {upgrade.requirements && (
          <p className={styles.requirementText}>
            REQUISITOS: {upgrade.requirements}
          </p>
        )}

        <div className={styles.cardStats}>
          <CardStat
            label="CUSTO"
            value={
              weapon
                ? "0 sucata"
                : `${numberValue(upgrade.cost_scrap)} sucata`
            }
          />

          <CardStat
            label="INSTALADAS"
            value={
              weapon
                ? quantity > 0
                  ? "SIM"
                  : "NÃO"
                : `${quantity} / ${maximum}`
            }
          />
        </div>

        {weapon && (
          <div className={styles.effectBox}>
            <span>REGRAS DE INSTALAÇÃO</span>
            <p>
              {code === "weapon_spiked_armor"
                ? "Armamento secundário: não ocupa espaço adicional e pode coexistir com uma arma principal."
                : "Arma principal: somente uma pode estar instalada por vez."}
            </p>
          </div>
        )}

        {isCurrentWeapon && (
          <span className={styles.preinstalledNote}>
            <CheckCircle2 size={12} />
            ARMA PRINCIPAL ATUAL
          </span>
        )}

        {preinstalled && (
          <span className={styles.preinstalledNote}>
            <Lock size={11} />
            PRÉ-INSTALADA DE FÁBRICA
          </span>
        )}

        {!admin && (
          <button
            type="button"
            className={styles.cardAction}
            disabled={unavailable || submitting === code}
            onClick={() => requestUpgrade(upgrade)}
          >
            {submitting === code
              ? "ENVIANDO..."
              : preinstalled
                ? "PRÉ-INSTALADA"
                : pending
                  ? "SOLICITAÇÃO PENDENTE"
                  : !hasArmed && weapon
                    ? "REQUER ARMADO"
                    : isCurrentWeapon
                      ? "JÁ INSTALADA"
                      : validation
                        ? "INDISPONÍVEL"
                        : weapon &&
                            installedMainWeapon &&
                            isMainWeapon(code)
                          ? "SOLICITAR TROCA"
                          : (
                              <>
                                <Send size={13} />
                                {weapon
                                  ? "SOLICITAR ARMAMENTO"
                                  : "SOLICITAR MELHORIA"}
                              </>
                            )}
          </button>
        )}

        {admin && (
          <span className={styles.adminManagementNote}>
            GERENCIAMENTO PELO PAINEL ADMINISTRATIVO
          </span>
        )}

        {/* CATÁLOGO DE ARMAS DENTRO DE ARMADO */}

        {isArmedUpgrade(code) && (
          <div className={styles.armedWeaponCatalog}>
            <div className={styles.detailHeading}>
              <Crosshair size={16} />
              <div>
                <span className={styles.eyebrow}>
                  SISTEMA DE ARMAMENTO
                </span>
                <h2>CATÁLOGO DE ARMAMENTOS</h2>
              </div>
            </div>

            <p className={styles.cardPlainText}>
              Consulte os armamentos disponíveis e suas características.
              As armas não ocupam espaços adicionais no limite de melhorias.
            </p>

            <div className={styles.effectBox}>
              <span>REGRAS DO SISTEMA</span>
              <p>
                Apenas uma arma principal pode estar instalada por vez.
                A Couraça de Espinhos é um armamento secundário e pode
                coexistir com uma arma principal.
              </p>
              <p>
                {hasArmed
                  ? "Sistema Armado instalado. Os armamentos podem ser solicitados."
                  : "Sistema Armado ainda não instalado. O catálogo está disponível para consulta, mas as solicitações estão bloqueadas."}
              </p>
            </div>

            {weaponUpgrades.length === 0 ? (
              <EmptyState>
                Os armamentos ainda não foram cadastrados no catálogo
                do banco de dados.
              </EmptyState>
            ) : (
              <CardGrid>
                {weaponUpgrades.map(renderUpgradeCard)}
              </CardGrid>
            )}
          </div>
        )}
      </InfoCard>
    );
  };

  return (
    <div className={styles.panelContent}>
      <div className={styles.upgradeCapacity}>
        <div className={styles.upgradeCapacityHeader}>
          <div>
            <span className={styles.cardEyebrow}>
              CAPACIDADE DE MELHORIAS
            </span>
            <strong>
              {acquiredCount} <small>/ 5</small>
            </strong>
          </div>
          <span className={styles.capacityCaption}>
            MELHORIAS QUE OCUPAM ESPAÇO
          </span>
        </div>

        <div className={styles.capacityTrack}>
          <i
            style={{
              width: `${Math.min(100, (acquiredCount / 5) * 100)}%`
            }}
          />
        </div>

        <p>
          Armado ocupa 1 espaço e custa 6 sucatas. Os armamentos não
          ocupam espaços adicionais. Computador, Frigobar e Bancos
          Reclináveis também não ocupam o limite.
        </p>
      </div>

      <div className={styles.effectBox}>
        <span>SITUAÇÃO DO SISTEMA DE ARMAS</span>
        <p>
          {hasArmed
            ? "Sistema Armado instalado. A Van está habilitada para receber armamentos."
            : "Sistema Armado não instalado. Instale Armado antes de solicitar qualquer armamento."}
        </p>
        <p>
          Arma principal atual:{" "}
          <strong>
            {installedMainWeapon
              ? WEAPONS[installedMainWeapon].name
              : "Nenhuma"}
          </strong>
        </p>
        <p>
          Couraça de Espinhos:{" "}
          <strong>
            {isInstalled("weapon_spiked_armor")
              ? "Instalada"
              : "Não instalada"}
          </strong>
        </p>
        {pendingWeaponSwap && (
          <p>
            Existe uma solicitação pendente de troca de arma principal.
          </p>
        )}
      </div>

      {!admin && (
        <div className={styles.requestNoteField}>
          <label htmlFor="upgrade-request-note">
            OBSERVAÇÃO DA SOLICITAÇÃO · OPCIONAL
          </label>
          <textarea
            id="upgrade-request-note"
            value={requestNote}
            onChange={(event) => setRequestNote(event.target.value)}
            maxLength={500}
            placeholder="Explique por que esta melhoria ou armamento é necessário..."
            rows={3}
          />
        </div>
      )}

      <div className={styles.detailHeading}>
        <Wrench size={16} />
        <div>
          <span className={styles.eyebrow}>CATÁLOGO</span>
          <h2>MELHORIAS DA VAN</h2>
        </div>
      </div>

      {regularUpgrades.length === 0 ? (
        <EmptyState>
          Nenhuma melhoria disponível no catálogo.
        </EmptyState>
      ) : (
        <CardGrid>
          {regularUpgrades.map(renderUpgradeCard)}
        </CardGrid>
      )}

      {requestItems.length > 0 && (
        <div className={styles.recentRequests}>
          <h3>SOLICITAÇÕES RECENTES</h3>
          <CardGrid>
            {requestItems.map((request, index) => {
              const upgrade = catalogItems.find(
                (item) => item.code === request.upgrade_code
              );

              const code = String(request.upgrade_code ?? "");

              return (
                <InfoCard
                  key={String(request.id ?? index)}
                  title={
                    WEAPONS[code]?.name ??
                    textValue(upgrade?.name, "Melhoria solicitada")
                  }
                  description={textValue(
                    request.request_note,
                    "Nenhuma observação registrada."
                  )}
                  icon={Clock3}
                  status={
                    <span className={statusClass(request.status)}>
                      {statusLabel(request.status)}
                    </span>
                  }
                />
              );
            })}
          </CardGrid>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* COMBUSTÍVEL                                                                  */
/* -------------------------------------------------------------------------- */

function FuelPanel({
  summary,
  inventory
}: {
  summary: StateSummary;
  inventory: VanRow[];
}) {
  const fuelItems = (inventory as InventoryItem[]).filter((item) => {
    const searchable = [
      item.name,
      item.item_type,
      item.category,
      item.storage_area
    ].filter(Boolean).join(" ").toLowerCase();

    return /gal[aã]o|combust[ií]vel|gasolina/.test(searchable);
  });

  const percentage =
    summary.fuel !== null &&
    summary.fuelMax !== null &&
    summary.fuelMax > 0
      ? Math.max(0, Math.min(100, (summary.fuel / summary.fuelMax) * 100))
      : 0;

  return (
    <div className={styles.panelContent}>
      <CardGrid>
        <InfoCard
          icon={Fuel}
          eyebrow="RESERVA ATUAL"
          title="Combustível disponível"
          description="Dados de combustível restantes para as viagens da Van."
          className={styles.fuelMainCard}
        >
          <div className={styles.fuelAmount}>
            <strong>{summary.fuel ?? "—"}</strong>
            <span>d6 disponíveis de {summary.fuelMax ?? "—"}d6</span>
          </div>
          <div className={styles.fuelTrack}>
            <i style={{ width: `${percentage}%` }} />
          </div>
        </InfoCard>

        <InfoCard
          icon={Gauge}
          eyebrow="REGRAS DE VIAGEM"
          title="Consumo de combustível"
          description="A reserva é verificada durante o deslocamento."
        >
          <p className={styles.cardPlainText}>
            Ao iniciar uma viagem, os dados de combustível são rolados.
            Cada resultado 1 representa um dado perdido permanentemente.
            Os demais dados permanecem na reserva. O consumo durante a viagem
            é de 1d6 por hora percorrida.
          </p>
        </InfoCard>

        <InfoCard
          icon={Droplets}
          eyebrow="REABASTECIMENTO"
          title="Galões disponíveis"
          description="Itens de combustível identificados no inventário."
        >
          {fuelItems.length > 0 ? (
            <div className={styles.miniItemList}>
              {fuelItems.map((item, index) => (
                <div key={String(item.id ?? index)} className={styles.miniItem}>
                  <div>
                    <strong>{textValue(item.name, "Galão de combustível")}</strong>
                    <span>{textValue(item.description, "Item armazenado na Van.")}</span>
                  </div>
                  <b>×{numberValue(item.quantity, 1)}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.cardPlainText}>
              Nenhum galão identificado no inventário.
            </p>
          )}
          <p className={styles.cardPlainText}>
            Cada galão recupera 2d6 de combustível, respeitando a capacidade
            máxima do tanque.
          </p>
        </InfoCard>
      </CardGrid>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* DEFEITOS                                                                     */
/* -------------------------------------------------------------------------- */

function DefectsPanel({ rows }: { rows: VanRow[] }) {
  const defects = rows as Defect[];

  if (defects.length === 0) {
    return <EmptyState>Nenhuma avaria cadastrada para a Van.</EmptyState>;
  }

  return (
    <CardGrid>
      {defects.map((defect, index) => {
        const quantity = numberValue(defect.quantity);
        const maximum = Math.max(1, numberValue(defect.max_quantity, 1));
        const active = quantity > 0;

        return (
          <InfoCard
            key={String(defect.id ?? index)}
            icon={AlertTriangle}
            eyebrow="AVARIA"
            title={textValue(defect.defect_name, "Defeito sem identificação")}
            description={textValue(defect.description, "Nenhuma descrição disponível.")}
            status={
              <span className={active ? styles.statusDanger : styles.statusSuccess}>
                {active ? "ATIVO" : "SEM AVARIA"}
              </span>
            }
            className={active ? styles.cardDefectActive : ""}
          >
            <div className={styles.defectQuantity}>
              <strong>{quantity}</strong>
              <span>de {maximum} ocorrências</span>
            </div>
            <div className={styles.defectTrack}>
              <i style={{ width: `${Math.min(100, (quantity / maximum) * 100)}%` }} />
            </div>
          </InfoCard>
        );
      })}
    </CardGrid>
  );
}

/* -------------------------------------------------------------------------- */
/* INVENTÁRIO                                                                   */
/* -------------------------------------------------------------------------- */

function InventoryPanel({ rows }: { rows: VanRow[] }) {
  const items = rows as InventoryItem[];

  if (items.length === 0) {
    return <EmptyState>O inventário está vazio.</EmptyState>;
  }

  return (
    <CardGrid>
      {items.map((item, index) => (
        <InfoCard
          key={String(item.id ?? index)}
          icon={Boxes}
          eyebrow={humanize(item.category, "Item armazenado")}
          title={textValue(item.name, "Item sem nome")}
          description={textValue(item.description, "Nenhuma descrição disponível.")}
        >
          <div className={styles.cardStats}>
            <CardStat label="QUANTIDADE" value={numberValue(item.quantity, 1)} />
            <CardStat label="ESPAÇOS" value={numberValue(item.spaces)} />
          </div>
          {(item.storage_area || item.item_type) && (
            <div className={styles.itemLocation}>
              {item.storage_area && (
                <span>
                  <Package size={12} />
                  {humanize(item.storage_area, "Armazenamento")}
                </span>
              )}
              {item.item_type && <span>{humanize(item.item_type, "Item")}</span>}
            </div>
          )}
        </InfoCard>
      ))}
    </CardGrid>
  );
}

/* -------------------------------------------------------------------------- */
/* FRIGOBAR                                                                     */
/* -------------------------------------------------------------------------- */

function FoodPanel({ rows }: { rows: VanRow[] }) {
  const food = rows[0] as FoodStock | undefined;

  if (!food) {
    return <EmptyState>As informações do frigobar ainda não estão disponíveis.</EmptyState>;
  }

  const foodCards = [
    {
      key: "nutritive",
      title: "Comida nutritiva",
      value: numberValue(food.nutritive),
      icon: Utensils,
      description: "Dormir após consumir aumenta a recuperação de PV no interlúdio."
    },
    {
      key: "energetic",
      title: "Comida energética",
      value: numberValue(food.energetic),
      icon: Activity,
      description: "Dormir após consumir aumenta a recuperação de PE no interlúdio."
    },
    {
      key: "quick_meal",
      title: "Refeições rápidas",
      value: numberValue(food.quick_meal),
      icon: Clock3,
      description: "Revisar um caso no interlúdio concede +5 em um teste de perícia."
    },
    {
      key: "water",
      title: "Água",
      value: numberValue(food.water),
      icon: Droplets,
      description: "Unidades de água disponíveis."
    }
  ];

  return (
    <div className={styles.panelContent}>
      <CardGrid>
        {foodCards.map((item) => (
          <InfoCard
            key={item.key}
            icon={item.icon}
            eyebrow="ESTOQUE"
            title={item.title}
            description={item.description}
          >
            <div className={styles.foodAmount}>
              <strong>{item.value}</strong>
              <span>unidades disponíveis</span>
            </div>
            <p className={styles.cardPlainText}>Limite: 6 unidades por categoria.</p>
          </InfoCard>
        ))}
      </CardGrid>

      <div className={styles.capacityCards}>
        <div className={styles.capacityCard}>
          <Utensils size={15} />
          <div>
            <span>CAPACIDADE DE ALIMENTOS</span>
            <strong>{numberValue(food.food_capacity)}</strong>
          </div>
        </div>
        <div className={styles.capacityCard}>
          <Droplets size={15} />
          <div>
            <span>CAPACIDADE DE ÁGUA</span>
            <strong>{numberValue(food.water_capacity)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* REPAROS                                                                      */
/* -------------------------------------------------------------------------- */

function RepairsPanel({ rows }: { rows: VanRow[] }) {
  const repairs = rows as Repair[];

  if (repairs.length === 0) {
    return <EmptyState>Nenhum reparo solicitado ou registrado.</EmptyState>;
  }

  return (
    <CardGrid>
      {repairs.map((repair, index) => (
        <InfoCard
          key={String(repair.id ?? index)}
          icon={Wrench}
          eyebrow="SERVIÇO DE MANUTENÇÃO"
          title={humanize(repair.repair_type, "Reparo")}
          description={textValue(repair.request_note, "Nenhuma observação informada.")}
          status={
            <span className={statusClass(repair.status)}>
              {statusLabel(repair.status)}
            </span>
          }
        >
          <div className={styles.cardStats}>
            <CardStat
              label="RECUPERAÇÃO"
              value={numberValue(repair.hp_amount) > 0 ? `${numberValue(repair.hp_amount)} PV` : "—"}
            />
            <CardStat label="CUSTO" value={`${numberValue(repair.scrap_cost)} sucata`} />
          </div>
          {repair.review_note && (
            <div className={styles.reviewNote}>
              <span>RESPOSTA DA MANUTENÇÃO</span>
              <p>{repair.review_note}</p>
            </div>
          )}
          <div className={styles.cardDate}>
            <CalendarDays size={12} />
            {formatDate(repair.created_at)}
          </div>
        </InfoCard>
      ))}
    </CardGrid>
  );
}

/* -------------------------------------------------------------------------- */
/* SOLICITAÇÕES                                                                  */
/* -------------------------------------------------------------------------- */

function RequestsPanel({
  upgradeRequests,
  repairs,
  catalog
}: {
  upgradeRequests: VanRow[];
  repairs: VanRow[];
  catalog: VanRow[];
}) {
  const upgrades = catalog as Upgrade[];
  const requests = upgradeRequests as UpgradeRequest[];
  const repairRequests = repairs as Repair[];

  const combined = [
    ...requests.map((request) => ({
      id: request.id,
      kind: "upgrade" as const,
      status: request.status,
      created_at: request.created_at,
      note: request.request_note,
      title:
        WEAPONS[String(request.upgrade_code ?? "")]?.name ??
        upgrades.find((upgrade) => upgrade.code === request.upgrade_code)?.name ??
        "Solicitação de melhoria"
    })),
    ...repairRequests.map((repair) => ({
      id: repair.id,
      kind: "repair" as const,
      status: repair.status,
      created_at: repair.created_at,
      note: repair.request_note,
      review_note: repair.review_note,
      title: humanize(repair.repair_type, "Solicitação de reparo")
    }))
  ].sort((a, b) => {
    const dateA = a.created_at ? new Date(String(a.created_at)).getTime() : 0;
    const dateB = b.created_at ? new Date(String(b.created_at)).getTime() : 0;
    return dateB - dateA;
  });

  if (combined.length === 0) {
    return <EmptyState>Não existem solicitações registradas.</EmptyState>;
  }

  return (
    <CardGrid>
      {combined.map((request, index) => (
        <InfoCard
          key={String(request.id ?? `${request.kind}-${index}`)}
          icon={request.kind === "upgrade" ? Wrench : Shield}
          eyebrow={request.kind === "upgrade" ? "SOLICITAÇÃO DE MELHORIA" : "SOLICITAÇÃO DE REPARO"}
          title={request.title}
          description={textValue(request.note, "Nenhuma observação enviada.")}
          status={
            <span className={statusClass(request.status)}>
              {statusLabel(request.status)}
            </span>
          }
        >
          {"review_note" in request && request.review_note && (
            <div className={styles.reviewNote}>
              <span>RESPOSTA DA ADMINISTRAÇÃO</span>
              <p>{request.review_note}</p>
            </div>
          )}
          <div className={styles.cardDate}>
            <CalendarDays size={12} />
            {formatDate(request.created_at)}
          </div>
        </InfoCard>
      ))}
    </CardGrid>
  );
}

/* -------------------------------------------------------------------------- */
/* HISTÓRICO                                                                     */
/* -------------------------------------------------------------------------- */

function EventsPanel({ rows }: { rows: VanRow[] }) {
  const events = [...(rows as VanEvent[])].sort((a, b) => {
    const dateA = a.created_at ? new Date(String(a.created_at)).getTime() : 0;
    const dateB = b.created_at ? new Date(String(b.created_at)).getTime() : 0;
    return dateB - dateA;
  });

  if (events.length === 0) {
    return <EmptyState>Nenhum acontecimento registrado até o momento.</EmptyState>;
  }

  return (
    <div className={styles.timeline}>
      {events.map((event, index) => (
        <article key={String(event.id ?? index)} className={styles.timelineItem}>
          <div className={styles.timelineMarker}>
            <Activity size={13} />
          </div>
          <div className={styles.timelineCard}>
            <span className={styles.timelineDate}>{formatDate(event.created_at)}</span>
            <h3>{humanize(event.event_type, "Acontecimento")}</h3>
            <p>{textValue(event.description, "Nenhuma descrição registrada.")}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SETORES INTERNOS                                                              */
/* -------------------------------------------------------------------------- */

function ZoneInformation({
  zone,
  summary,
  events,
  inventory,
  food
}: {
  zone: VanZone;
  summary: StateSummary;
  events: VanRow[];
  inventory: VanRow[];
  food: VanRow[];
}) {
  if (zone === "storage") {
    return (
      <div className={styles.zoneCards}>
        <InventoryPanel rows={inventory} />
      </div>
    );
  }

  if (zone === "equipment") {
    return (
      <div className={styles.zoneCards}>
        <FoodPanel rows={food} />
      </div>
    );
  }

  if (zone === "operations") {
    return (
      <div className={styles.zoneCards}>
        <EventsPanel rows={events} />
      </div>
    );
  }

  if (zone === "driver") {
    return (
      <CardGrid>
        <InfoCard
          icon={Shield}
          eyebrow="CABINE DO MOTORISTA"
          title="Condução da Van"
          description="Informações relacionadas à condução e proteção do veículo."
        >
          <div className={styles.cardStats}>
            <CardStat label="DEFESA FINAL" value={summary.defense ?? "—"} />
            <CardStat label="AGILIDADE DO MOTORISTA" value={summary.driverAgi ?? "—"} />
          </div>
        </InfoCard>
        <InfoCard
          icon={Gauge}
          eyebrow="PROTEÇÃO"
          title="Resistência do veículo"
        >
          <div className={styles.cardStats}>
            <CardStat label="RESISTÊNCIA A DANO" value={summary.rd ?? "—"} />
            <CardStat label="DEFESA BASE" value={summary.defenseBase ?? "—"} />
          </div>
        </InfoCard>
      </CardGrid>
    );
  }

  if (zone === "passengers") {
    return (
      <CardGrid>
        <InfoCard
          icon={Boxes}
          eyebrow="ÁREA DOS PASSAGEIROS"
          title="Capacidade de transporte"
          description="Espaço disponível para a equipe durante as operações."
        >
          <div className={styles.fuelAmount}>
            <strong>{summary.seatsMax ?? "—"}</strong>
            <span>assentos disponíveis na Van</span>
          </div>
        </InfoCard>
      </CardGrid>
    );
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* COMPONENTE PRINCIPAL                                                         */
/* -------------------------------------------------------------------------- */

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

  const [active, setActive] = useState("fuel");
  const [submittedCodes, setSubmittedCodes] = useState<string[]>([]);

  const admin = role === "admin";

  const hpLow =
    stateSummary.hp !== null &&
    stateSummary.hpMax !== null &&
    stateSummary.hp <= stateSummary.hpMax / 2;

  function openAdminPanel() {
    if (!admin) {
      setNotice("ACESSO RESTRITO AO MESTRE.");
      return;
    }

    router.push("/van/controle");
  }

  const activeSection = sections.find((section) => section.id === active);

  const relatedTables: VanTableKey[] =
    active === "upgrades"
      ? ["van_upgrade_catalog", "van_upgrades", "van_upgrade_requests"]
      : active === "requests"
        ? ["van_upgrade_requests", "van_repairs"]
        : active === "repairs"
          ? ["van_repairs"]
          : active === "inventory"
            ? ["van_inventory"]
            : active === "food"
              ? ["van_food"]
              : active === "defects"
                ? ["van_defects"]
                : active === "events"
                  ? ["van_events"]
                  : ["van_state"];

  const hasLoadError = relatedTables.some((table) => Boolean(errors[table]));

  const hasAdminAction = [
    "upgrades",
    "repairs",
    "food",
    "inventory"
  ].includes(active);

  return (
    <aside
      className={styles.controls}
      aria-label="Informações e controles da van"
    >
      {/* MÉTRICAS SUPERIORES */}

      <div className={styles.metrics}>
        <div className={styles.metricMain}>
          <span className={styles.metricLabel}>INTEGRIDADE</span>
          <strong className={hpLow ? styles.metricDanger : styles.metricValue}>
            {stateSummary.hp ?? "—"}
            <small> / {stateSummary.hpMax ?? "—"} PV</small>
          </strong>
          <div className={styles.meter}>
            <i
              style={{
                width: `${
                  stateSummary.hp !== null && stateSummary.hpMax
                    ? Math.max(
                        0,
                        Math.min(
                          100,
                          (stateSummary.hp / stateSummary.hpMax) * 100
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
          <span className={styles.metricLabel}>COMBUSTÍVEL</span>
          <strong>
            {stateSummary.fuel ?? "—"}
            <small> d6 / {stateSummary.fuelMax ?? "—"}d6</small>
          </strong>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>DEFESA FINAL</span>
          <strong>{stateSummary.defense ?? "—"}</strong>
          <small>
            BASE {stateSummary.defenseBase ?? "—"} + AGI{" "}
            {stateSummary.driverAgi ?? "—"} + MELHORIAS
          </small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>RESISTÊNCIA A DANO</span>
          <strong>{stateSummary.rd ?? "—"}</strong>
          <small>RD TOTAL DA VAN</small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>SUCATA</span>
          <strong>
            {stateSummary.scrapCount ?? "—"}
            <small> / {stateSummary.scrapCapacity ?? "—"}</small>
          </strong>
          <small>CAPACIDADE TOTAL</small>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>PASSAGEIROS</span>
          <strong>
            {stateSummary.seatsMax ?? "—"}
            <small> ASSENTOS</small>
          </strong>
        </div>

        <div className={styles.metric}>
          <span className={styles.metricLabel}>ARMAZENAMENTO</span>
          <strong>
            {stateSummary.storageCapacity ?? "—"}
            <small> ESPAÇOS</small>
          </strong>
        </div>
      </div>

      <div className={styles.roleLine}>
        <span className={admin ? styles.adminBadge : styles.playerBadge}>
          {admin
            ? "ADMINISTRADOR"
            : role === "operator"
              ? "JOGADOR"
              : "PAPEL NÃO CONFIRMADO"}
        </span>
        <span>VAN · SISTEMA OPERACIONAL</span>
      </div>

      {/* NAVEGAÇÃO */}

      <nav className={styles.sectionNav} aria-label="Painéis da van">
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
              {selectedZone === "driver"
                ? "CABINE DO MOTORISTA"
                : selectedZone === "passengers"
                  ? "ÁREA DOS PASSAGEIROS"
                  : selectedZone === "operations"
                    ? "CENTRAL DE OPERAÇÕES"
                    : selectedZone === "storage"
                      ? "ARMAZENAMENTO"
                      : "EQUIPAMENTOS"}
            </strong>

            <ZoneInformation
              zone={selectedZone}
              summary={stateSummary}
              events={data.van_events}
              inventory={data.van_inventory}
              food={data.van_food}
            />
          </div>
        )}

        {activeSection && (
          <section className={styles.detailSection}>
            <div className={styles.detailHeading}>
              <activeSection.icon size={16} />
              <div>
                <span className={styles.eyebrow}>CENTRAL DE OPERAÇÕES</span>
                <h2>{activeSection.title}</h2>
              </div>
            </div>

            {loading ? (
              <p className={styles.emptyData}>
                CARREGANDO INFORMAÇÕES...
              </p>
            ) : hasLoadError ? (
              <FriendlyLoadError />
            ) : (
              <>
                {active === "fuel" && (
                  <FuelPanel
                    summary={stateSummary}
                    inventory={data.van_inventory}
                  />
                )}

                {active === "defects" && (
                  <DefectsPanel rows={data.van_defects} />
                )}

                {active === "upgrades" && (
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

                {active === "inventory" && (
                  <InventoryPanel rows={data.van_inventory} />
                )}

                {active === "food" && (
                  <FoodPanel rows={data.van_food} />
                )}

                {active === "repairs" && (
                  <RepairsPanel rows={data.van_repairs} />
                )}

                {active === "requests" && (
                  <RequestsPanel
                    upgradeRequests={data.van_upgrade_requests}
                    repairs={data.van_repairs}
                    catalog={data.van_upgrade_catalog}
                  />
                )}

                {active === "events" && (
                  <EventsPanel rows={data.van_events} />
                )}
              </>
            )}

            {activeSection.note && (
              <p className={styles.policyNote}>
                {activeSection.note}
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
                    : "GERENCIAMENTO RESTRITO AO MESTRE"}
                </span>
              </div>
            )}
          </section>
        )}

        {notice && (
          <div className={styles.inlineNotice} role="status">
            {notice}
          </div>
        )}
      </div>
    </aside>
  );
}
