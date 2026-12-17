
"use client";

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { useRouter } from "next/navigation";

import {
  ComposableMap,
  Geographies,
  Geography,
  useMapContext
} from "react-simple-maps";

import { geoCentroid } from "d3-geo";
import { supabase } from "@/lib/supabase";

const GEO_URL =
  "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

const INITIAL_POSITION: [number, number] = [-98.35, 39.5];

const VAN_IMAGE =
  "/file_000000007118820e9eb1912e2402efc3.png";

type Trip = {
  origin: [number, number];
  destination: [number, number];
  startedAt: number;
  durationMs: number;
};

type Incident = {
  id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  on_us_map: boolean;
  incident_trip_active: boolean;
  trip_origin_latitude: number | null;
  trip_origin_longitude: number | null;
  trip_destination_latitude: number | null;
  trip_destination_longitude: number | null;
  trip_started_at: string | null;
  trip_duration_ms: number | null;
};

type MapContentsProps = {
  position: [number, number];
  trip: Trip | null;
  progress: number;
  incidents: Incident[];
  incidentProgress: number;
  isAdmin: boolean;
  selected: boolean;
  selectedIncidentId: string | null;
  onSelectVan: () => void;
  onSelectIncident: (id: string) => void;
  onOpenDossier: (code: string) => void;
  onStateClick: (geography: any) => void;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function getDistanceKm(
  a: [number, number],
  b: [number, number]
) {
  const radians = (value: number) => value * Math.PI / 180;

  const lat1 = radians(a[1]);
  const lat2 = radians(b[1]);
  const deltaLat = radians(b[1] - a[1]);
  const deltaLon = radians(b[0] - a[0]);

  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) *
    Math.cos(lat2) *
    Math.sin(deltaLon / 2) ** 2;

  return 6371 * 2 * Math.atan2(
    Math.sqrt(h),
    Math.sqrt(1 - h)
  );
}

function getTripDuration(
  origin: [number, number],
  destination: [number, number]
) {
  const distance = getDistanceKm(origin, destination);

  return Math.min(
    10000,
    Math.max(2500, Math.round(2500 + distance * 1.8))
  );
}

function quadraticPoint(
  start: [number, number],
  control: [number, number],
  end: [number, number],
  t: number
): [number, number] {
  const inverse = 1 - t;

  return [
    inverse * inverse * start[0] +
      2 * inverse * t * control[0] +
      t * t * end[0],

    inverse * inverse * start[1] +
      2 * inverse * t * control[1] +
      t * t * end[1]
  ];
}

function getCurve(
  start: [number, number],
  end: [number, number]
) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const distance = Math.hypot(dx, dy);

  const bend = Math.min(
    90,
    Math.max(25, distance * 0.12)
  );

  const midpointX = (start[0] + end[0]) / 2;
  const midpointY = (start[1] + end[1]) / 2;
  const length = distance || 1;

  const control: [number, number] = [
    midpointX + (dy / length) * bend,
    midpointY - (dx / length) * bend
  ];

  return (t: number) =>
    quadraticPoint(start, control, end, t);
}

const GeographyLayer = memo(function GeographyLayer({
  isAdmin,
  selected,
  moving,
  onStateClick
}: {
  isAdmin: boolean;
  selected: boolean;
  moving: boolean;
  onStateClick: (geography: any) => void;
}) {
  return (
    <Geographies geography={GEO_URL}>
      {({ geographies }: { geographies: any[] }) =>
        geographies.map((geo: any) => (
          <Geography
            key={geo.rsmKey}
            geography={geo}
            onClick={() => onStateClick(geo)}
            style={{
              default: {
                fill: "#e5d39f",
                stroke: "#927f57",
                strokeWidth: 0.7,
                outline: "none",
                cursor:
                  isAdmin && selected && !moving
                    ? "crosshair"
                    : "default"
              },
              hover: {
                fill: "#eadcaf",
                stroke: "#927f57",
                strokeWidth: 0.7,
                outline: "none"
              },
              pressed: {
                fill: "#d9c28a",
                outline: "none"
              }
            }}
          />
        ))
      }
    </Geographies>
  );
});

function MapContents({
  position,
  trip,
  progress,
  incidents,
  incidentProgress,
  isAdmin,
  selected,
  selectedIncidentId,
  onSelectVan,
  onSelectIncident,
  onOpenDossier,
  onStateClick
}: MapContentsProps) {
  const { projection } = useMapContext();

  const originPoint = trip
    ? projection(trip.origin)
    : null;

  const destinationPoint = trip
    ? projection(trip.destination)
    : null;

  const curve =
    originPoint && destinationPoint
      ? getCurve(
          originPoint as [number, number],
          destinationPoint as [number, number]
        )
      : null;

  const currentPoint = curve
    ? curve(clamp(progress, 0, 1))
    : projection(position);

  const moving = Boolean(trip);

  const vanTrail = [];

  if (curve && trip && progress > 0) {
    const totalDashes = 22;

    for (let i = 0; i < totalDashes; i++) {
      const endT = progress - 0.014 - i * 0.018;
      const startT = endT - 0.009;

      if (endT <= 0) continue;

      vanTrail.push({
        start: curve(Math.max(0, startT)),
        end: curve(Math.min(1, endT)),
        opacity: 0.95 * (1 - i / totalDashes),
        key: i
      });
    }
  }

  return (
    <g>
      <GeographyLayer
        isAdmin={isAdmin}
        selected={selected}
        moving={moving}
        onStateClick={onStateClick}
      />

      {vanTrail.map((dash) => (
        <line
          key={dash.key}
          x1={dash.start[0]}
          y1={dash.start[1]}
          x2={dash.end[0]}
          y2={dash.end[1]}
          stroke="#080808"
          strokeWidth={4.5}
          strokeLinecap="round"
          opacity={dash.opacity}
          pointerEvents="none"
        />
      ))}

      {incidents
        .filter((incident) =>
          incident.on_us_map &&
          (
            incident.incident_trip_active ||
            (
              incident.latitude !== null &&
              incident.longitude !== null
            )
          )
        )
        .map((incident) => {
          const incidentTrip =
            incident.incident_trip_active &&
            incident.trip_origin_latitude !== null &&
            incident.trip_origin_longitude !== null &&
            incident.trip_destination_latitude !== null &&
            incident.trip_destination_longitude !== null
              ? {
                  origin: [
                    incident.trip_origin_longitude,
                    incident.trip_origin_latitude
                  ] as [number, number],
                  destination: [
                    incident.trip_destination_longitude,
                    incident.trip_destination_latitude
                  ] as [number, number]
                }
              : null;

          const incidentOrigin = incidentTrip
            ? projection(incidentTrip.origin)
            : null;

          const incidentDestination = incidentTrip
            ? projection(incidentTrip.destination)
            : null;

          const incidentCurve =
            incidentOrigin && incidentDestination
              ? getCurve(
                  incidentOrigin as [number, number],
                  incidentDestination as [number, number]
                )
              : null;

          const incidentPoint = incidentCurve
            ? incidentCurve(clamp(incidentProgress, 0, 1))
            : incident.latitude !== null &&
              incident.longitude !== null
              ? projection([
                  incident.longitude,
                  incident.latitude
                ])
              : null;

          const isSelected =
            selectedIncidentId === incident.id;

          const incidentTrail = [];

          if (
            incidentCurve &&
            incident.incident_trip_active &&
            incidentProgress > 0
          ) {
            const totalDashes = 22;

            for (let i = 0; i < totalDashes; i++) {
              const endT =
                incidentProgress - 0.014 - i * 0.018;

              const startT = endT - 0.009;

              if (endT <= 0) continue;

              incidentTrail.push({
                start: incidentCurve(Math.max(0, startT)),
                end: incidentCurve(Math.min(1, endT)),
                opacity: 0.95 * (1 - i / totalDashes),
                key: i
              });
            }
          }

          return (
            <g key={incident.id}>
              {incidentTrail.map((dash) => (
                <line
                  key={dash.key}
                  x1={dash.start[0]}
                  y1={dash.start[1]}
                  x2={dash.end[0]}
                  y2={dash.end[1]}
                  stroke="#c62828"
                  strokeWidth={4.5}
                  strokeLinecap="round"
                  opacity={dash.opacity}
                  pointerEvents="none"
                />
              ))}

              {incidentPoint && (
                <g
                  transform={`translate(${incidentPoint[0]}, ${incidentPoint[1]})`}
                >
                  {isSelected && isAdmin && (
                    <circle
                      r={27}
                      fill="none"
                      stroke="#d4af37"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                      pointerEvents="none"
                    />
                  )}

                  <circle
                    r={15}
                    fill="#a71919"
                    stroke="#f2d0c0"
                    strokeWidth={2}
                    style={{
                      cursor: isAdmin ? "pointer" : "default"
                    }}
                    onClick={(event) => {
                      event.stopPropagation();

                      if (incident.incident_trip_active) {
                        return;
                      }

                      if (isAdmin) {
                        onSelectIncident(incident.id);
                      } else {
                        onOpenDossier(incident.code);
                      }
                    }}
                  />

                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill="white"
                    fontSize={10}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    !
                  </text>

                  <text
                    x={0}
                    y={-23}
                    textAnchor="middle"
                    fill="#f1d5bd"
                    fontSize={11}
                    fontWeight="bold"
                    stroke="#101112"
                    strokeWidth={3}
                    paintOrder="stroke"
                    style={{ cursor: "pointer" }}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenDossier(incident.code);
                    }}
                  >
                    {incident.code}
                  </text>
                </g>
              )}
            </g>
          );
        })}

      {currentPoint && (
        <g
          transform={`translate(${currentPoint[0]}, ${currentPoint[1]})`}
          onClick={(event) => {
            event.stopPropagation();

            if (isAdmin && !moving) {
              onSelectVan();
            }
          }}
          style={{
            cursor:
              isAdmin && !moving
                ? "pointer"
                : "default"
          }}
        >
          {selected && isAdmin && !moving && (
            <circle
              cx={0}
              cy={0}
              r={44}
              fill="none"
              stroke="#d4af37"
              strokeWidth={2.5}
              strokeDasharray="6 5"
              pointerEvents="none"
            />
          )}

          <image
            href={VAN_IMAGE}
            x="-35"
            y="-20"
            width="70"
            height="40"
            preserveAspectRatio="xMidYMid meet"
            style={{
              pointerEvents: "all",
              userSelect: "none"
            }}
          />
        </g>
      )}
    </g>
  );
}

export function MapCanvas() {
  const router = useRouter();

  const [position, setPosition] =
    useState<[number, number]>(INITIAL_POSITION);

  const [trip, setTrip] = useState<Trip | null>(null);
  const [progress, setProgress] = useState(0);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentProgress, setIncidentProgress] = useState(0);

  const [isAdmin, setIsAdmin] = useState(false);
  const [selected, setSelected] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] =
    useState<string | null>(null);

  const [mapRegion, setMapRegion] = useState("usa");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const positionRef = useRef<[number, number]>(
    INITIAL_POSITION
  );

  const tripRef = useRef<Trip | null>(null);
  const finishedTripRef = useRef<number | null>(null);
  const finishedIncidentRef = useRef<string | null>(null);

  const movingIncident = incidents.find(
    (incident) => incident.incident_trip_active
  );

  const anyMovement =
    Boolean(trip) || Boolean(movingIncident);

  const finishTrip = useCallback(async (finishedTrip: Trip) => {
    if (!supabase || !isAdmin) return;

    if (
      finishedTripRef.current === finishedTrip.startedAt
    ) {
      return;
    }

    finishedTripRef.current = finishedTrip.startedAt;

    const [longitude, latitude] = finishedTrip.destination;

    const { error } = await supabase
      .from("operation_state")
      .update({
        van_latitude: latitude,
        van_longitude: longitude,
        van_trip_active: false,
        van_trip_origin_latitude: null,
        van_trip_origin_longitude: null,
        van_trip_destination_latitude: null,
        van_trip_destination_longitude: null,
        van_trip_started_at: null
      })
      .eq("id", 1);

    if (error) {
      console.error("Erro ao finalizar viagem:", error);
      finishedTripRef.current = null;
      setMessage("Erro ao salvar a posição final da van.");
      return;
    }

    positionRef.current = finishedTrip.destination;
    setPosition(finishedTrip.destination);

    tripRef.current = null;
    setTrip(null);
    setProgress(0);
    setSelected(false);
    setMessage("Viagem concluída.");
  }, [isAdmin]);

  const startTrip = useCallback(
    async (destination: [number, number]) => {
      if (!supabase || !isAdmin) return;
      if (tripRef.current || movingIncident) return;

      const origin = positionRef.current;
      const startedAt = Date.now();

      const durationMs = getTripDuration(
        origin,
        destination
      );

      const newTrip: Trip = {
        origin,
        destination,
        startedAt,
        durationMs
      };

      setMessage("Iniciando deslocamento...");

      const { error } = await supabase
        .from("operation_state")
        .update({
          van_trip_active: true,
          van_trip_origin_latitude: origin[1],
          van_trip_origin_longitude: origin[0],
          van_trip_destination_latitude: destination[1],
          van_trip_destination_longitude: destination[0],
          van_trip_started_at: new Date(startedAt).toISOString(),
          van_trip_duration_ms: durationMs
        })
        .eq("id", 1);

      if (error) {
        console.error("Erro ao iniciar viagem:", error);
        setMessage(`Erro Supabase: ${error.message}`);
        return;
      }

      tripRef.current = newTrip;
      setTrip(newTrip);
      setProgress(0);
      setSelected(false);
      setSelectedIncidentId(null);
      setMessage("Van em deslocamento.");
    },
    [isAdmin, movingIncident]
  );

  const startIncidentTrip = useCallback(
    async (incidentId: string, destination: [number, number]) => {
      if (!supabase || !isAdmin) return;
      if (tripRef.current || movingIncident) return;

      const incident = incidents.find(
        (item) => item.id === incidentId
      );

      if (
        !incident ||
        incident.latitude === null ||
        incident.longitude === null
      ) {
        setMessage("Este incidente ainda não possui posição.");
        return;
      }

      const origin: [number, number] = [
        incident.longitude,
        incident.latitude
      ];

      const startedAt = Date.now();
      const durationMs = getTripDuration(origin, destination);

      setMessage("Iniciando deslocamento do incidente...");

      const { error } = await supabase
        .from("incidents")
        .update({
          incident_trip_active: true,
          trip_origin_latitude: origin[1],
          trip_origin_longitude: origin[0],
          trip_destination_latitude: destination[1],
          trip_destination_longitude: destination[0],
          trip_started_at: new Date(startedAt).toISOString(),
          trip_duration_ms: durationMs
        })
        .eq("id", incidentId);

      if (error) {
        console.error("Erro ao movimentar incidente:", error);
        setMessage(`Erro Supabase: ${error.message}`);
        return;
      }

      setSelectedIncidentId(null);
      setSelected(false);
      setIncidentProgress(0);
      setMessage("Incidente em deslocamento.");
    },
    [isAdmin, incidents, movingIncident]
  );

  const selectVan = useCallback(() => {
    if (!isAdmin || anyMovement) return;

    setSelectedIncidentId(null);

    setSelected((current) => !current);

    setMessage(
      selected
        ? "Van desmarcada."
        : "Van selecionada. Escolha um estado de destino."
    );
  }, [isAdmin, anyMovement, selected]);

  const selectIncident = useCallback((id: string) => {
    if (!isAdmin || anyMovement) return;

    setSelected(false);

    setSelectedIncidentId((current) =>
      current === id ? null : id
    );

    setMessage(
      selectedIncidentId === id
        ? "Incidente desmarcado."
        : "Incidente selecionado. Escolha um estado de destino."
    );
  }, [isAdmin, anyMovement, selectedIncidentId]);

  const openDossier = useCallback((code: string) => {
    router.push(
      `/incidentes?incidente=${encodeURIComponent(code)}`
    );
  }, [router]);

  const selectDestination = useCallback(
    (geography: any) => {
      if (!isAdmin || anyMovement) return;

      const [longitude, latitude] = geoCentroid(geography);

      if (
        !Number.isFinite(longitude) ||
        !Number.isFinite(latitude)
      ) {
        return;
      }

      if (selectedIncidentId) {
        void startIncidentTrip(selectedIncidentId, [
          longitude,
          latitude
        ]);
        return;
      }

      if (selected) {
        void startTrip([longitude, latitude]);
      }
    },
    [
      isAdmin,
      anyMovement,
      selectedIncidentId,
      selected,
      startIncidentTrip,
      startTrip
    ]
  );

  // Carrega usuário, permissões, van, região e incidentes.
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setMessage("Conexão com o Supabase indisponível.");
      return;
    }

    let active = true;

    async function initialize() {
      const { data: userData } =
        await supabase!.auth.getUser();

      if (!active) return;

      if (!userData.user) {
        setLoading(false);
        setMessage("Faça login para acessar o mapa.");
        return;
      }

      const { data: role, error: roleError } =
        await supabase!.rpc("current_user_role");

      if (!active) return;

      const anst selectDestination = useCallback(
    (geography: any) => {
      if (!isAdmin || !selected || tripRef.current) {
        return;
      }

      const [longitude, latitude] = geoCentroid(geography);

      if (
        !Number.isFinite(longitude) ||
        !Number.isFinite(latitude)
      ) {
        return;
      }

      void startTrip([longitude, latitude]);
    },
    [isAdmin, selected, startTrip]
  );

  // Consulta o usuário, a permissão e o estado atual da van.
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setMessage("Conexão com o Supabase indisponível.");
      return;
    }

    let active = true;

    async function initialize() {
      const { data: userData } =
        await supabase!.auth.getUser();

      if (!active) return;

      if (!userData.user) {
        setLoading(false);
        setMessage("Faça login para acessar o mapa.");
        return;
      }

      const { data: role, error: roleError } =
        await supabase!.rpc("current_user_role");

      if (!active) return;

      const admin = !roleError && role === "admin";

      setIsAdmin(admin);

      const { data: state, error } = await supabase!
        .from("operation_state")
        .select(`
          van_latitude,
          van_longitude,
          van_trip_active,
          van_trip_origin_latitude,
          van_trip_origin_longitude,
          van_trip_destination_latitude,
          van_trip_destination_longitude,
          van_trip_started_at,
          van_trip_duration_ms
        `)
        .eq("id", 1)
        .single();

      if (!active) return;

      if (error || !state) {
        setLoading(false);
        setMessage("Não foi possível carregar a posição da van.");
        return;
      }

      if (
        state.van_trip_active &&
        state.van_trip_origin_longitude !== null &&
        state.van_trip_origin_latitude !== null &&
        state.van_trip_destination_longitude !== null &&
        state.van_trip_destination_latitude !== null &&
        state.van_trip_started_at
      ) {
        const savedTrip: Trip = {
          origin: [
            state.van_trip_origin_longitude,
            state.van_trip_origin_latitude
          ],
          destination: [
            state.van_trip_destination_longitude,
            state.van_trip_destination_latitude
          ],
          startedAt: new Date(
            state.van_trip_started_at
          ).getTime(),
          durationMs: state.van_trip_duration_ms || 6000
        };

        tripRef.current = savedTrip;
        setTrip(savedTrip);

        const elapsed = Date.now() - savedTrip.startedAt;

        const currentProgress = clamp(
          elapsed / savedTrip.durationMs,
          0,
          1
        );

        setProgress(currentProgress);

        if (currentProgress >= 1) {
          positionRef.current = savedTrip.destination;
          setPosition(savedTrip.destination);
        }
      } else {
        const savedPosition: [number, number] = [
          state.van_longitude ?? INITIAL_POSITION[0],
          state.van_latitude ?? INITIAL_POSITION[1]
        ];

        positionRef.current = savedPosition;
        setPosition(savedPosition);
      }

      setLoading(false);
    }

    void initialize();

    const channel = supabase
      .channel("ausc-van-position")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "operation_state",
          filter: "id=eq.1"
        },
        (payload) => {
          const state = payload.new;

          if (state.van_trip_active) {
            if (
              state.van_trip_origin_longitude === null ||
              state.van_trip_origin_latitude === null ||
              state.van_trip_destination_longitude === null ||
              state.van_trip_destination_latitude === null ||
              !state.van_trip_started_at
            ) {
              return;
            }

            const newTrip: Trip = {
              origin: [
                state.van_trip_origin_longitude,
                state.van_trip_origin_latitude
              ],
              destination: [
                state.van_trip_destination_longitude,
                state.van_trip_destination_latitude
              ],
              startedAt: new Date(
                state.van_trip_started_at
              ).getTime(),
              durationMs: state.van_trip_duration_ms || 6000
            };

            tripRef.current = newTrip;
            finishedTripRef.current = null;
            setTrip(newTrip);
            setSelected(false);
            setMessage("Van em deslocamento.");
          } else {
            if (
              state.van_longitude !== null &&
              state.van_latitude !== null
            ) {
              const newPosition: [number, number] = [
                state.van_longitude,
                state.van_latitude
              ];

              positionRef.current = newPosition;
              setPosition(newPosition);
            }

            tripRef.current = null;
            finishedTripRef.current = null;
            setTrip(null);
            setProgress(0);
            setSelected(false);
            setMessage("Viagem concluída.");
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase!.removeChannel(channel);
    };
  }, []);

  // Cada jogador reproduz a viagem usando o mesmo horário
  // de início armazenado no Supabase.
  useEffect(() => {
    if (!trip) return;

    let animationFrame = 0;

    const animate = () => {
      const elapsed = Date.now() - trip.startedAt;

      const currentProgress = clamp(
        elapsed / trip.durationMs,
        0,
        1
      );

      setProgress(currentProgress);

      if (currentProgress >= 1) {
        positionRef.current = trip.destination;
        setPosition(trip.destination);

        if (isAdmin) {
          void finishTrip(trip);
        }

        return;
      }

      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [trip, isAdmin, finishTrip]);

  return (
    <section
      style={{
        background: "#101112",
        padding: "20px",
        minHeight: "600px",
        color: "white"
      }}
    >
      <h1>MAPA OPERACIONAL</h1>

      <p
        style={{
          color: "#aaa",
          fontSize: "13px",
          minHeight: "18px"
        }}
      >
        {loading
          ? "Carregando mapa..."
          : trip
          ? "Van em deslocamento..."
          : isAdmin
          ? selected
            ? "Van selecionada. Toque no estado de destino."
            : "Toque na van para selecioná-la."
          : "Visualização operacional."}
      </p>

      {message && (
        <p
          style={{
            color: "#d4af37",
            fontSize: "12px"
          }}
        >
          {message}
        </p>
      )}

      <ComposableMap
        projection="geoAlbersUsa"
        width={900}
        height={600}
        style={{
          width: "100%",
          height: "auto"
        }}
      >
        <MapContents
          position={position}
          trip={trip}
          progress={progress}
          isAdmin={isAdmin}
          selected={selected}
          onSelectVan={selectVan}
          onStateClick={selectDestination}
        />
      </ComposableMap>
    </section>
  );
}
