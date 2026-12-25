
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { VanControls, type VanTableKey } from "@/components/van/VanControls";
import {
  VanStage,
  type VanView,
  type VanZone,
  type SuspensionRollResult,
  type OverheatedEngineRollResult
} from "@/components/van/VanStage";
import styles from "@/app/van/van.module.css";

export type VanRow = Record<string, unknown>;
export type VanData = Record<VanTableKey, VanRow[]>;

const VAN_TABLES: VanTableKey[] = [
  "van_state",
  "van_defects",
  "van_upgrade_catalog",
  "van_upgrades",
  "van_upgrade_requests",
  "van_inventory",
  "van_food",
  "van_repairs",
  "van_events"
];

const EMPTY_DATA: VanData = {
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

type OperationState = Record<string, unknown>;

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (
    typeof value === "string" &&
    value.trim() !== "" &&
    Number.isFinite(Number(value))
  ) {
    return Number(value);
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Falha inesperada ao carregar os dados da van.";
}

export function VanExperience() {
  const router = useRouter();

  const [data, setData] = useState<VanData>(EMPTY_DATA);
  const [tableErrors, setTableErrors] = useState<
    Partial<Record<VanTableKey, string>>
  >({});
  const [operation, setOperation] = useState<OperationState | null>(null);
  const [operationError, setOperationError] = useState("");
  const [effectiveStats, setEffectiveStats] = useState<VanRow | null>(null);
  const [effectiveStatsError, setEffectiveStatsError] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState(
    "CONECTANDO AO CANAL SEGURO"
  );
  const [view, setView] = useState<VanView>("exterior");
  const [zone, setZone] = useState<VanZone | null>(null);
  const [notice, setNotice] = useState("");

  const [suspensionRolling, setSuspensionRolling] = useState(false);
  const [suspensionResult, setSuspensionResult] =
    useState<SuspensionRollResult | null>(null);

  const [overheatedEngineRolling, setOverheatedEngineRolling] =
    useState(false);
  const [overheatedEngineResult, setOverheatedEngineResult] =
    useState<OverheatedEngineRollResult | null>(null);

  const activeRef = useRef(true);
  const refreshTimerRef = useRef<number | null>(null);
  const requestRef = useRef(0);

  const loadData = useCallback(async (background = false) => {
    const client = supabase;

    if (client === null) {
      const errors: Partial<Record<VanTableKey, string>> = {};

      for (const table of VAN_TABLES) {
        errors[table] =
          "Cliente Supabase indisponível neste ambiente.";
      }

      setTableErrors(errors);
      setOperationError(
        "Cliente Supabase indisponível neste ambiente."
      );
      setEffectiveStatsError(
        "Cliente Supabase indisponível neste ambiente."
      );
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const requestId = ++requestRef.current;

    if (background) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const results = await Promise.all([
        ...VAN_TABLES.map((table) =>
          client.from(table).select("*")
        ),
        client
          .from("operation_state")
          .select("*")
          .eq("id", 1)
          .maybeSingle(),
        client
          .from("van_effective_stats")
          .select("*")
          .eq("id", 1)
          .maybeSingle()
      ]);

      if (
        !activeRef.current ||
        requestId !== requestRef.current
      ) {
        return;
      }

      const nextData: Partial<VanData> = {};
      const nextErrors: Partial<Record<VanTableKey, string>> = {};

      VAN_TABLES.forEach((table, index) => {
        const result = results[index] as {
          data: VanRow[] | null;
          error: { message: string } | null;
        };

        if (result.error) {
          nextErrors[table] = result.error.message;
        } else {
          nextData[table] = result.data ?? [];
        }
      });

      const opResult = results[VAN_TABLES.length] as {
        data: OperationState | null;
        error: { message: string } | null;
      };

      const effectiveResult = results[VAN_TABLES.length + 1] as {
        data: VanRow | null;
        error: { message: string } | null;
      };

      setData((current) => ({
        ...current,
        ...nextData
      }));

      setTableErrors(nextErrors);
      setOperation(opResult.data ?? null);
      setOperationError(opResult.error?.message ?? "");

      setEffectiveStats(effectiveResult.data ?? null);
      setEffectiveStatsError(
        effectiveResult.error?.message ?? ""
      );
    } catch (error: unknown) {
      if (
        !activeRef.current ||
        requestId !== requestRef.current
      ) {
        return;
      }

      setOperationError(getErrorMessage(error));
    } finally {
      if (
        activeRef.current &&
        requestId === requestRef.current
      ) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const rollSuspensionDamage = useCallback(async () => {
    if (role !== "admin") {
      setNotice("APENAS O MESTRE PODE REALIZAR ESTA ROLAGEM.");
      return;
    }

    const client = supabase;

    if (client === null) {
      setNotice("ERRO: CLIENTE SUPABASE INDISPONÍVEL.");
      return;
    }

    if (suspensionRolling) {
      return;
    }

    setSuspensionRolling(true);
    setSuspensionResult(null);
    setNotice("");

    try {
      const { data: result, error } = await client.rpc(
        "roll_van_suspension_damage"
      );

      if (error) {
        throw new Error(error.message);
      }

      const payload = result as unknown as SuspensionRollResult;

      if (
        !payload ||
        !Array.isArray(payload.rolls) ||
        payload.rolls.length !== 2
      ) {
        throw new Error(
          "O banco retornou um resultado de rolagem inválido."
        );
      }

      setSuspensionResult(payload);

      setNotice(
        "ROLAGEM REGISTRADA NO HISTÓRICO DA VAN."
      );

      await loadData(true);
    } catch (error: unknown) {
      setNotice(
        `FALHA NA ROLAGEM: ${getErrorMessage(error)}`
      );
    } finally {
      setSuspensionRolling(false);
    }
  }, [role, suspensionRolling, loadData]);

  const rollOverheatedEngine = useCallback(async () => {
    if (role !== "admin") {
      setNotice("APENAS O MESTRE PODE REALIZAR ESTA ROLAGEM.");
      return;
    }

    const client = supabase;

    if (client === null) {
      setNotice("ERRO: CLIENTE SUPABASE INDISPONÍVEL.");
      return;
    }

    if (overheatedEngineRolling) {
      return;
    }

    setOverheatedEngineRolling(true);
    setOverheatedEngineResult(null);
    setNotice("");

    try {
      const { data: result, error } = await client.rpc(
        "roll_van_overheated_engine"
      );

      if (error) {
        throw new Error(error.message);
      }

      const payload =
        result as unknown as OverheatedEngineRollResult;

      if (
        !payload ||
        !Number.isInteger(payload.roll) ||
        payload.roll < 1 ||
        payload.roll > 6 ||
        !["stable", "total_loss"].includes(payload.outcome)
      ) {
        throw new Error(
          "O banco retornou um resultado de rolagem inválido."
        );
      }

      setOverheatedEngineResult(payload);

      setNotice(
        payload.outcome === "total_loss"
          ? "RESULTADO ÍMPAR: PERDA TOTAL APLICADA À VAN."
          : "RESULTADO PAR: MOTOR PERMANECEU ESTÁVEL."
      );

      await loadData(true);
    } catch (error: unknown) {
      setNotice(
        `FALHA NA ROLAGEM: ${getErrorMessage(error)}`
      );
    } finally {
      setOverheatedEngineRolling(false);
    }
  }, [role, overheatedEngineRolling, loadData]);

  useEffect(() => {
    activeRef.current = true;

    const client = supabase;

    if (client === null) {
      setAuthReady(true);
      void loadData();

      return () => {
        activeRef.current = false;
        requestRef.current += 1;
      };
    }

    let cancelled = false;
    let channel: ReturnType<typeof client.channel> | null = null;

    const resolveRole = async () => {
      try {
        const { data: sessionData, error: sessionError } =
          await client.auth.getSession();

        if (cancelled) {
          return;
        }

        if (sessionError || !sessionData.session) {
          setRole(null);
          setAuthReady(true);
          router.replace("/login");
          return;
        }

        const { data: currentRole, error: roleError } =
          await client.rpc("current_user_role");

        if (cancelled) {
          return;
        }

        setRole(
          roleError || typeof currentRole !== "string"
            ? null
            : currentRole
        );

        setAuthReady(true);
        void loadData();
      } catch {
        if (!cancelled) {
          setRole(null);
          setAuthReady(true);
          router.replace("/login");
        }
      }
    };

    void resolveRole();

    const { data: authListener } =
      client.auth.onAuthStateChange((_event, session) => {
        if (!session) {
          setRole(null);
          router.replace("/login");
        } else {
          void resolveRole();
        }
      });

    channel = client.channel("ausc-van-read-sync");

    const scheduleRefresh = () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }

      refreshTimerRef.current = window.setTimeout(() => {
        void loadData(true);
      }, 120);
    };

    for (const table of VAN_TABLES) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table
        },
        scheduleRefresh
      );
    }

    channel
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "operation_state",
          filter: "id=eq.1"
        },
        scheduleRefresh
      )
      .subscribe((status) => {
        setRealtimeStatus(
          status === "SUBSCRIBED"
            ? "REALTIME ATIVO"
            : `REALTIME: ${status}`
        );

        if (status === "SUBSCRIBED") {
          void loadData(true);
        }
      });

    return () => {
      cancelled = true;
      activeRef.current = false;
      requestRef.current += 1;

      authListener.subscription.unsubscribe();

      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }

      if (channel) {
        void client.removeChannel(channel);
      }
    };
  }, [loadData, router]);

  const state = data.van_state[0] ?? null;

  const hp = asNumber(state?.hp_current);

  const hpMax =
    asNumber(effectiveStats?.effective_hp_max) ??
    asNumber(state?.hp_max);

  const fuel = asNumber(state?.fuel_dice);

  const fuelMax =
    asNumber(effectiveStats?.effective_fuel_max) ??
    asNumber(state?.fuel_dice_max);

  const defenseBase = asNumber(state?.base_defense);
  const driverAgi = asNumber(state?.driver_agi);

  const defense =
    asNumber(effectiveStats?.effective_defense) ??
    (
      defenseBase !== null && driverAgi !== null
        ? defenseBase + driverAgi
        : null
    );

  const rd = asNumber(effectiveStats?.effective_rd);

  const scrapCount =
    asNumber(effectiveStats?.scrap_count) ??
    asNumber(state?.scrap_count);

  const scrapCapacity =
    asNumber(effectiveStats?.effective_scrap_capacity) ??
    asNumber(state?.scrap_capacity);

  const storageCapacity =
    asNumber(effectiveStats?.effective_storage_capacity) ??
    asNumber(state?.storage_capacity);

  const tripActive = operation?.van_trip_active === true;

  const selectZone = (next: VanZone | null) => {
    setZone(next);
    setNotice("");
  };

  return (
    <section
      className={styles.page}
      aria-label="Área da Van AUSC"
    >
      <div className={styles.topline}>
        <div>
          <span className={styles.eyebrow}>
            AUSC // TRANSPORT UNIT
          </span>
          <h1>VAN OPERACIONAL</h1>
        </div>

        <div
          className={styles.liveState}
          aria-live="polite"
        >
          <span
            className={
              realtimeStatus === "REALTIME ATIVO"
                ? styles.liveDot
                : styles.offlineDot
            }
          />

          {realtimeStatus}

          {refreshing && (
            <span className={styles.refreshing}>
              {" "}· SINCRONIZANDO
            </span>
          )}
        </div>
      </div>

      {tripActive && (
        <div
          className={styles.operationNotice}
          role="status"
        >
          <span className={styles.liveDot} />
          VAN EM DESLOCAMENTO — posição e viagem são controladas
          pelo mapa operacional.
        </div>
      )}

      {operationError && (
        <div
          className={styles.inlineError}
          role="status"
        >
          Estado operacional indisponível: {operationError}
        </div>
      )}

      {effectiveStatsError && (
        <div
          className={styles.inlineError}
          role="status"
        >
          Melhorias da van: não foi possível carregar os atributos
          efetivos. Os valores básicos estão sendo utilizados.
          {" "}Detalhe: {effectiveStatsError}
        </div>
      )}

      <div className={styles.garage}>
        <VanStage
          view={view}
          setView={setView}
          defects={data.van_defects}
          zone={zone}
          setZone={selectZone}
          loading={loading}
          canRollSuspension={role === "admin"}
          suspensionRolling={suspensionRolling}
          suspensionResult={suspensionResult}
          onSuspensionRoll={rollSuspensionDamage}
          canRollOverheatedEngine={role === "admin"}
          overheatedEngineRolling={overheatedEngineRolling}
          overheatedEngineResult={overheatedEngineResult}
          onOverheatedEngineRoll={rollOverheatedEngine}
        />

        <VanControls
          data={data}
          errors={tableErrors}
          role={role}
          loading={loading}
          selectedZone={
            view === "interior" ? zone : null
          }
          notice={notice}
          setNotice={setNotice}
          stateSummary={{
            hp,
            hpMax,
            fuel,
            fuelMax,
            defenseBase,
            driverAgi,
            defense,
            rd,
            scrapCount,
            scrapCapacity,
            seatsMax: asNumber(state?.seats_max),
            storageCapacity
          }}
        />
      </div>

      {!authReady && (
        <div className={styles.authLoading}>
          VALIDANDO ACESSO SEGURO…
        </div>
      )}
    </section>
  );
}
