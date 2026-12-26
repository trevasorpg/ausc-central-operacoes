
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useMapContext } from "react-simple-maps";
import { supabase } from "@/lib/supabase";

type Destination = {
  id: string;
  name: string;
  state_name: string;
  latitude: number;
  longitude: number;
  active: boolean;
};

type TravelRequest = {
  id: string;
  destination_id: string;
  requested_by: string;
  status: "pending" | "approved" | "rejected" | "completed";
  created_at: string;
};

type OperationRow = {
  van_latitude: number | null;
  van_longitude: number | null;
  van_trip_active: boolean;
};

const STATE_CENTERS: Record<string, [number, number]> = {
  Alabama: [32.806671, -86.791130],
  Alaska: [61.370716, -152.404419],
  Arizona: [33.729759, -111.431221],
  Arkansas: [34.969704, -92.373123],
  California: [36.116203, -119.681564],
  Colorado: [39.059811, -105.311104],
  Connecticut: [41.597782, -72.755371],
  Delaware: [39.318523, -75.507141],
  Florida: [27.766279, -81.686783],
  Georgia: [33.040619, -83.643074],
  Hawaii: [21.094318, -157.498337],
  Idaho: [44.240459, -114.478828],
  Illinois: [40.349457, -88.986137],
  Indiana: [39.849426, -86.258278],
  Iowa: [42.011539, -93.210526],
  Kansas: [38.526600, -96.726486],
  Kentucky: [37.668140, -84.670067],
  Louisiana: [31.169546, -91.867805],
  Maine: [44.693947, -69.381927],
  Maryland: [39.063946, -76.802101],
  Massachusetts: [42.230171, -71.530106],
  Michigan: [43.326618, -84.536095],
  Minnesota: [45.694454, -93.900192],
  Mississippi: [32.741646, -89.678696],
  Missouri: [38.456085, -92.288368],
  Montana: [46.921925, -110.454353],
  Nebraska: [41.125370, -98.268082],
  Nevada: [38.313515, -117.055374],
  "New Hampshire": [43.452492, -71.563896],
  "New Jersey": [40.298904, -74.521011],
  "New Mexico": [34.840515, -106.248482],
  "New York": [42.165726, -74.948051],
  "North Carolina": [35.630066, -79.806419],
  "North Dakota": [47.528912, -99.784012],
  Ohio: [40.388783, -82.764915],
  Oklahoma: [35.565342, -96.928917],
  Oregon: [44.572021, -122.070938],
  Pennsylvania: [40.590752, -77.209755],
  "Rhode Island": [41.680893, -71.511780],
  "South Carolina": [33.856892, -80.945007],
  "South Dakota": [44.299782, -99.438828],
  Tennessee: [35.747845, -86.692345],
  Texas: [31.054487, -97.563461],
  Utah: [40.150032, -111.862434],
  Vermont: [44.045876, -72.710686],
  Virginia: [37.769337, -78.169968],
  Washington: [47.400902, -121.490494],
  "West Virginia": [38.491226, -80.954453],
  Wisconsin: [44.268543, -89.616508],
  Wyoming: [42.755966, -107.302490],
};

const button: CSSProperties = {
  border: "1px solid #655b45",
  background: "#252728",
  color: "#e7d7ad",
  padding: "8px 10px",
  cursor: "pointer",
  fontSize: 10,
  letterSpacing: 0.6,
};

function distanceKm(a: [number, number], b: [number, number]) {
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const lat1 = rad(a[1]);
  const lat2 = rad(b[1]);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLon / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function visualDuration(
  origin: [number, number],
  destination: [number, number]
) {
  return Math.min(
    20000,
    Math.max(
      10000,
      Math.round(10000 + distanceKm(origin, destination) * 2)
    )
  );
}

function etaText(hours: number) {
  if (hours < 1) {
    return `aprox. ${Math.max(1, Math.round(hours * 60))} minuto(s)`;
  }

  if (hours < 24) {
    return `aprox. ${Math.round(hours)} hora(s)`;
  }

  return `aprox. ${Math.ceil(hours / 24)} dia(s)`;
}

export function FastTravelPanel() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [requests, setRequests] = useState<TravelRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fuelDice, setFuelDice] = useState(0);
  const [turbo, setTurbo] = useState(false);
  const [position, setPosition] = useState<[number, number]>([-98.35, 39.5]);
  const [moving, setMoving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newState, setNewState] = useState("California");

  // Captura a instância do Supabase antes de utilizá-la
  // em funções assíncronas.
  const load = useCallback(async () => {
    const client = supabase;

    if (!client) {
      setLoading(false);
      return;
    }

    try {
      const [
        { data: role, error: roleError },
        { data: ds, error: destinationsError },
        { data: rs, error: requestsError },
        { data: op, error: operationError },
        { data: van, error: vanError },
        { data: upgrade, error: upgradeError },
      ] = await Promise.all([
        client.rpc("current_user_role"),

        client
          .from("fast_travel_destinations")
          .select("*")
          .eq("active", true)
          .order("name"),

        client
          .from("fast_travel_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60),

        client
          .from("operation_state")
          .select("van_latitude,van_longitude,van_trip_active")
          .eq("id", 1)
          .maybeSingle(),

        client
          .from("van_state")
          .select("fuel_dice")
          .eq("id", 1)
          .maybeSingle(),

        client
          .from("van_upgrades")
          .select("quantity")
          .eq("upgrade_code", "turbo")
          .maybeSingle(),
      ]);

      if (roleError) console.error("Erro ao verificar cargo:", roleError);
      if (destinationsError) console.error("Erro ao carregar destinos:", destinationsError);
      if (requestsError) console.error("Erro ao carregar solicitações:", requestsError);
      if (operationError) console.error("Erro ao carregar operação:", operationError);
      if (vanError) console.error("Erro ao carregar combustível:", vanError);
      if (upgradeError) console.error("Erro ao carregar melhorias:", upgradeError);

      setIsAdmin(role === "admin");

      setDestinations((ds ?? []) as Destination[]);
      setRequests((rs ?? []) as TravelRequest[]);

      const operation = op as OperationRow | null;

      if (
        operation?.van_latitude != null &&
        operation?.van_longitude != null
      ) {
        setPosition([
          operation.van_longitude,
          operation.van_latitude,
        ]);
      }

      setMoving(Boolean(operation?.van_trip_active));
      setFuelDice(Number(van?.fuel_dice ?? 0));
      setTurbo(Number(upgrade?.quantity ?? 0) > 0);
    } catch (error) {
      console.error("Erro ao carregar painel de Atalhos:", error);
      setMessage("Não foi possível carregar os dados dos Atalhos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const client = supabase;

    void load();

    if (!client) return;

    const channel = client
      .channel("ausc-fast-travel-panel")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "fast_travel_destinations",
        },
        () => void load()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "fast_travel_requests",
        },
        () => void load()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "operation_state",
          filter: "id=eq.1",
        },
        () => void load()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "van_state",
          filter: "id=eq.1",
        },
        () => void load()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "van_upgrades",
        },
        () => void load()
      )
      .subscribe();

    const onMarker = (event: Event) => {
      const custom = event as CustomEvent<string>;
      setSelectedId(custom.detail);
    };

    window.addEventListener("ausc-fast-travel-select", onMarker);

    return () => {
      window.removeEventListener("ausc-fast-travel-select", onMarker);
      void client.removeChannel(channel);
    };
  }, [load]);

  const selected =
    destinations.find((destination) => destination.id === selectedId) ?? null;

  const pending = requests.filter((request) => request.status === "pending");

  const selectedEta = useMemo(() => {
    if (!selected) return null;

    let hours =
      distanceKm(position, [
        selected.longitude,
        selected.latitude,
      ]) /
      70 /
      2;

    if (turbo) hours /= 2;

    return Math.max(1 / 3600, hours);
  }, [selected, position, turbo]);

  const requestShortcut = async (destinationId: string) => {
    const client = supabase;

    if (!client) {
      setMessage("Conexão com o banco de dados indisponível.");
      return;
    }

    setBusyId(destinationId);
    setMessage("");

    const { error } = await client
      .from("fast_travel_requests")
      .insert({ destination_id: destinationId });

    setBusyId(null);

    setMessage(
      error
        ? `Não foi possível solicitar: ${error.message}`
        : "Solicitação enviada à administração."
    );

    if (!error) await load();
  };

  const approve = async (request: TravelRequest) => {
    const client = supabase;

    if (!client) {
      setMessage("Conexão com o banco de dados indisponível.");
      return;
    }

    const destination = destinations.find(
      (item) => item.id === request.destination_id
    );

    if (!destination) {
      setMessage("O destino desta solicitação não foi encontrado.");
      return;
    }

    setBusyId(request.id);
    setMessage("");

    const duration = visualDuration(position, [
      destination.longitude,
      destination.latitude,
    ]);

    const { data, error } = await client.rpc(
      "approve_fast_travel_request",
      {
        p_request_id: request.id,
        p_duration_ms: duration,
      }
    );

    setBusyId(null);

    if (error) {
      setMessage(`Não foi possível aprovar: ${error.message}`);
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;

    setMessage(
      `Atalho aprovado. Custo: ${Number(result?.fuel_cost ?? 0)}d6. ` +
      `Combustível restante: ${Number(result?.remaining_fuel ?? 0)}d6.`
    );

    await load();
  };

  const reject = async (requestId: string) => {
    const client = supabase;

    if (!client) {
      setMessage("Conexão com o banco de dados indisponível.");
      return;
    }

    setBusyId(requestId);
    setMessage("");

    const { error } = await client.rpc("reject_fast_travel_request", {
      p_request_id: requestId,
    });

    setBusyId(null);

    setMessage(
      error
        ? `Não foi possível rejeitar: ${error.message}`
        : "Solicitação rejeitada."
    );

    if (!error) await load();
  };

  const addDestination = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const client = supabase;

    if (!client) {
      setMessage("Conexão com o banco de dados indisponível.");
      return;
    }

    const name = newName.trim();
    const center = STATE_CENTERS[newState];

    if (!name || !center) {
      setMessage("Informe um nome e um estado válido.");
      return;
    }

    setBusyId("new");
    setMessage("");

    const { error } = await client
      .from("fast_travel_destinations")
      .insert({
        name,
        state_name: newState,
        latitude: center[0],
        longitude: center[1],
        active: true,
      });

    setBusyId(null);

    setMessage(
      error
        ? `Erro ao cadastrar destino: ${error.message}`
        : "Destino cadastrado."
    );

    if (!error) {
      setNewName("");
      setShowAdd(false);
      await load();
    }
  };

  const deactivate = async (destinationId: string) => {
    const client = supabase;

    if (!client || !isAdmin) return;

    setBusyId(destinationId);
    setMessage("");

    const { error } = await client
      .from("fast_travel_destinations")
      .update({ active: false })
      .eq("id", destinationId);

    setBusyId(null);

    setMessage(
      error
        ? `Erro ao desativar: ${error.message}`
        : "Destino desativado."
    );

    if (!error) {
      if (selectedId === destinationId) setSelectedId(null);
      await load();
    }
  };

  return (
    <section
      style={{
        margin: "0 0 12px",
        padding: 13,
        background: "#17191a",
        border: "1px solid #655b45",
        color: "#e7d7ad",
        fontFamily: "'IBM Plex Mono', monospace",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <div>
          <div
            style={{
              color: "#b9a77d",
              fontSize: 9,
              letterSpacing: 1.5,
            }}
          >
            REDE DE DESLOCAMENTO
          </div>

          <strong
            style={{
              display: "block",
              fontSize: 16,
              marginTop: 3,
            }}
          >
            ATALHOS
          </strong>
        </div>

        <button
          type="button"
          style={button}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "RECOLHER −" : "EXPANDIR +"}
        </button>
      </div>

      {expanded && (
        <>
          <p
            style={{
              color: "#99917e",
              fontSize: 10,
              lineHeight: 1.5,
              margin: "9px 0",
            }}
          >
            Tempo: metade do deslocamento normal. Com Turbo, metade novamente.
            Custo: metade dos dados de combustível atuais, arredondada para
            baixo.
          </p>

          {loading ? (
            <div style={{ color: "#999", fontSize: 10 }}>
              CARREGANDO DESTINOS...
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                gap: 8,
              }}
            >
              {destinations.map((destination) => {
                const active = selectedId === destination.id;

                return (
                  <div
                    key={destination.id}
                    style={{
                      border: active
                        ? "1px solid #e2c16e"
                        : "1px solid #46433b",
                      background: active ? "#30291c" : "#202223",
                      padding: 10,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(destination.id)}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        border: 0,
                        padding: 0,
                        background: "transparent",
                        color: active ? "#ffe3a0" : "#e7d7ad",
                        cursor: "pointer",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          fontSize: 12,
                        }}
                      >
                        {destination.name}
                      </strong>

                      <span
                        style={{
                          display: "block",
                          color: "#99917e",
                          fontSize: 9,
                          marginTop: 4,
                        }}
                      >
                        {destination.state_name}
                      </span>
                    </button>

                    {active && selectedEta !== null && (
                      <div
                        style={{
                          fontSize: 10,
                          color: "#d8c18c",
                          marginTop: 8,
                        }}
                      >
                        ETA: {etaText(selectedEta)}
                        {turbo ? " · TURBO" : ""}

                        <div style={{ marginTop: 3 }}>
                          CUSTO: {Math.floor(fuelDice / 2)}d6 · TANQUE:{" "}
                          {fuelDice}d6
                        </div>

                        {fuelDice === 1 && (
                          <div
                            style={{
                              color: "#e4a45a",
                              marginTop: 3,
                            }}
                          >
                            Ao chegar: combustível será zerado para 0d6.
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                        marginTop: 9,
                      }}
                    >
                      {!isAdmin && (
                        <button
                          type="button"
                          disabled={
                            moving ||
                            fuelDice <= 0 ||
                            busyId === destination.id
                          }
                          style={{
                            ...button,
                            opacity: moving || fuelDice <= 0 ? 0.45 : 1,
                          }}
                          onClick={() =>
                            void requestShortcut(destination.id)
                          }
                        >
                          {busyId === destination.id
                            ? "ENVIANDO..."
                            : "SOLICITAR"}
                        </button>
                      )}

                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busyId === destination.id}
                          style={{
                            ...button,
                            opacity:
                              busyId === destination.id ? 0.5 : 1,
                          }}
                          onClick={() =>
                            void deactivate(destination.id)
                          }
                        >
                          {busyId === destination.id
                            ? "AGUARDE..."
                            : "DESATIVAR"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {destinations.length === 0 && (
                <div
                  style={{
                    color: "#888",
                    fontSize: 10,
                    padding: 8,
                  }}
                >
                  Nenhum destino ativo cadastrado.
                </div>
              )}
            </div>
          )}

          {!isAdmin && (
            <div
              style={{
                color: "#99917e",
                fontSize: 9,
                marginTop: 9,
              }}
            >
              As solicitações precisam ser aprovadas pela administração.
            </div>
          )}

          {isAdmin && (
            <>
              <div
                style={{
                  borderTop: "1px solid #393a39",
                  marginTop: 12,
                  paddingTop: 10,
                }}
              >
                <strong
                  style={{
                    color: "#b9a77d",
                    fontSize: 10,
                  }}
                >
                  SOLICITAÇÕES PENDENTES ({pending.length})
                </strong>

                {pending.length === 0 ? (
                  <div
                    style={{
                      color: "#888",
                      fontSize: 10,
                      marginTop: 7,
                    }}
                  >
                    Nenhuma solicitação pendente.
                  </div>
                ) : (
                  pending.map((request) => (
                    <div
                      key={request.id}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        padding: "8px 0",
                        borderBottom: "1px solid #303233",
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 11 }}>
                          {destinations.find(
                            (destination) =>
                              destination.id === request.destination_id
                          )?.name ?? "Destino removido"}
                        </strong>

                        <div
                          style={{
                            color: "#888",
                            fontSize: 9,
                          }}
                        >
                          {new Date(request.created_at).toLocaleString(
                            "pt-BR"
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          disabled={
                            moving ||
                            fuelDice <= 0 ||
                            busyId === request.id
                          }
                          style={{
                            ...button,
                            borderColor: "#66805a",
                          }}
                          onClick={() => void approve(request)}
                        >
                          {busyId === request.id
                            ? "AGUARDE..."
                            : "APROVAR"}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === request.id}
                          style={{
                            ...button,
                            borderColor: "#87443f",
                          }}
                          onClick={() => void reject(request.id)}
                        >
                          REJEITAR
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div
                style={{
                  borderTop: "1px solid #393a39",
                  marginTop: 12,
                  paddingTop: 10,
                }}
              >
                <button
                  type="button"
                  style={button}
                  onClick={() => setShowAdd((value) => !value)}
                >
                  {showAdd ? "CANCELAR" : "+ CADASTRAR DESTINO"}
                </button>

                {showAdd && (
                  <form
                    onSubmit={addDestination}
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "minmax(0,1fr) minmax(140px,.8fr) auto",
                      gap: 7,
                      marginTop: 8,
                    }}
                  >
                    <input
                      required
                      value={newName}
                      onChange={(event) =>
                        setNewName(event.target.value)
                      }
                      placeholder="Nome do local"
                      style={{
                        minWidth: 0,
                        background: "#101112",
                        border: "1px solid #555",
                        color: "#eee",
                        padding: 9,
                        fontSize: 11,
                      }}
                    />

                    <select
                      value={newState}
                      onChange={(event) =>
                        setNewState(event.target.value)
                      }
                      style={{
                        minWidth: 0,
                        background: "#101112",
                        border: "1px solid #555",
                        color: "#eee",
                        padding: 8,
                        fontSize: 10,
                      }}
                    >
                      {Object.keys(STATE_CENTERS)
                        .sort()
                        .map((state) => (
                          <option key={state} value={state}>
                            {state}
                          </option>
                        ))}
                    </select>

                    <button
                      type="submit"
                      disabled={busyId === "new"}
                      style={button}
                    >
                      {busyId === "new" ? "SALVANDO..." : "SALVAR"}
                    </button>
                  </form>
                )}

                <div
                  style={{
                    color: "#888",
                    fontSize: 9,
                    marginTop: 6,
                  }}
                >
                  O destino será posicionado no centro geográfico aproximado
                  do estado escolhido.
                </div>
              </div>
            </>
          )}
        </>
      )}

      {message && (
        <div
          role="status"
          style={{
            marginTop: 10,
            padding: 8,
            background: "#222426",
            borderLeft: "2px solid #a88a4f",
            fontSize: 10,
          }}
        >
          {message}
        </div>
      )}
    </section>
  );
}

/** Coloque este componente dentro do ComposableMap dos EUA. */
export function FastTravelMapMarkers() {
  const { projection } = useMapContext();

  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const client = supabase;

    if (!client) return;

    const load = async () => {
      const { data, error } = await client
        .from("fast_travel_destinations")
        .select("*")
        .eq("active", true);

      if (error) {
        console.error("Erro ao carregar marcadores dos Atalhos:", error);
        return;
      }

      setDestinations((data ?? []) as Destination[]);
    };

    void load();

    const channel = client
      .channel("ausc-fast-travel-markers")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "fast_travel_destinations",
        },
        () => void load()
      )
      .subscribe();

    const onSelect = (event: Event) => {
      setSelectedId((event as CustomEvent<string>).detail);
    };

    window.addEventListener("ausc-fast-travel-select", onSelect);

    return () => {
      window.removeEventListener("ausc-fast-travel-select", onSelect);
      void client.removeChannel(channel);
    };
  }, []);

  return (
    <g>
      {destinations.map((destination) => {
        const point = projection([
          destination.longitude,
          destination.latitude,
        ]);

        if (!point) return null;

        const active = selectedId === destination.id;

        return (
          <g
            key={destination.id}
            transform={`translate(${point[0]},${point[1]})`}
            style={{ cursor: "pointer" }}
            onClick={(event) => {
              event.stopPropagation();

              setSelectedId(destination.id);

              window.dispatchEvent(
                new CustomEvent("ausc-fast-travel-select", {
                  detail: destination.id,
                })
              );
            }}
          >
            {active && (
              <circle
                r={22}
                fill="none"
                stroke="#e7c56f"
                strokeWidth={2.5}
                strokeDasharray="4 3"
              />
            )}

            <path
              d="M-9 -5 L-5 -13 L1 -10 L7 -14 L11 -5 L8 2 L4 9 L-3 8 L-8 2 Z"
              fill={active ? "#e9c875" : "#242321"}
              stroke={active ? "#fff0bd" : "#080808"}
              strokeWidth={2.2}
            />

            <path
              d="M-5 -3 L0 2 L5 -5 M-3 5 L3 1"
              fill="none"
              stroke={active ? "#302516" : "#e7d7ad"}
              strokeWidth={1.4}
              strokeLinecap="round"
            />

            <text
              x={0}
              y={-19}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight="bold"
              fill={active ? "#ffe7a5" : "#171717"}
              stroke="#e8d8b5"
              strokeWidth={2.4}
              paintOrder="stroke"
              pointerEvents="none"
            >
              {destination.name.toUpperCase()}
            </text>
          </g>
        );
      })}
    </g>
  );
}
