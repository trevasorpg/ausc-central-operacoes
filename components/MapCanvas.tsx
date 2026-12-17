
"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  ComposableMap,
  Geographies,
  Geography,
  useMapContext
} from "react-simple-maps";
import { geoCentroid } from "d3-geo";
import { supabase } from "@/lib/supabase";

const GEO_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";
const WORLD_GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const INITIAL_POSITION: [number, number] = [-98.35, 39.5];
const PRAGUE_POSITION: [number, number] = [14.4378, 50.0755];
const VAN_IMAGE = "/file_000000007118820e9eb1912e2402efc3.png";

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
  victims_count: number;
  incident_trip_active: boolean;
  trip_origin_latitude: number | null;
  trip_origin_longitude: number | null;
  trip_destination_latitude: number | null;
  trip_destination_longitude: number | null;
  trip_started_at: string | null;
  trip_duration_ms: number | null;
};

type OperationState = {
  van_latitude: number | null;
  van_longitude: number | null;
  van_trip_active: boolean;
  van_trip_origin_latitude: number | null;
  van_trip_origin_longitude: number | null;
  van_trip_destination_latitude: number | null;
  van_trip_destination_longitude: number | null;
  van_trip_started_at: string | null;
  van_trip_duration_ms: number;
  map_region: string | null;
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

function getDistanceKm(a: [number, number], b: [number, number]) {
  const radians = (value: number) => value * Math.PI / 180;
  const lat1 = radians(a[1]);
  const lat2 = radians(b[1]);
  const deltaLat = radians(b[1] - a[1]);
  const deltaLon = radians(b[0] - a[0]);
  const h = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function getTripDuration(origin: [number, number], destination: [number, number]) {
  const distance = getDistanceKm(origin, destination);
  return Math.min(10000, Math.max(2500, Math.round(2500 + distance * 1.8)));
}

function quadraticPoint(
  start: [number, number],
  control: [number, number],
  end: [number, number],
  t: number
): [number, number] {
  const inverse = 1 - t;
  return [
    inverse * inverse * start[0] + 2 * inverse * t * control[0] + t * t * end[0],
    inverse * inverse * start[1] + 2 * inverse * t * control[1] + t * t * end[1]
  ];
}

function getCurve(start: [number, number], end: [number, number]) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const distance = Math.hypot(dx, dy);
  const bend = Math.min(90, Math.max(25, distance * 0.12));
  const midpointX = (start[0] + end[0]) / 2;
  const midpointY = (start[1] + end[1]) / 2;
  const length = distance || 1;
  const control: [number, number] = [
    midpointX + (dy / length) * bend,
    midpointY - (dx / length) * bend
  ];
  return (t: number) => quadraticPoint(start, control, end, t);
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
  const { projection } = useMapContext();

  return (
    <Geographies geography={GEO_URL}>
      {({ geographies }: { geographies: any[] }) => geographies.map((geo: any) => {
        const stateName = geo.properties?.name ?? "";
        const centroid = geoCentroid(geo) as [number, number];
        const labelPoint = projection(centroid);

        const labelWidth =
          stateName.length > 12
            ? 38
            : stateName.length > 8
              ? 31
              : undefined;

        return (
          <g key={geo.rsmKey}>
            <Geography
              geography={geo}
              onClick={() => onStateClick(geo)}
              style={{
                default: {
                  fill: "#e5d39f",
                  stroke: "#927f57",
                  strokeWidth: 0.7,
                  outline: "none",
                  cursor: isAdmin && selected && !moving ? "crosshair" : "default"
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

            {labelPoint && stateName && (
              <text
                x={labelPoint[0]}
                y={labelPoint[1]}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#423923"
                stroke="#f1e4bd"
                strokeWidth={1.5}
                paintOrder="stroke"
                fontSize={6.5}
                fontWeight="bold"
                letterSpacing={0.1}
                textLength={labelWidth}
                lengthAdjust="spacingAndGlyphs"
                pointerEvents="none"
                style={{ userSelect: "none" }}
              >
                {stateName.toUpperCase()}
              </text>
            )}
          </g>
        );
      })}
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
  const originPoint = trip ? projection(trip.origin) : null;
  const destinationPoint = trip ? projection(trip.destination) : null;
  const curve = originPoint && destinationPoint
    ? getCurve(originPoint as [number, number], destinationPoint as [number, number])
    : null;
  const projectedPosition = projection(position);
  const currentPoint = curve ? curve(clamp(progress, 0, 1)) : projectedPosition;
  const moving = Boolean(trip);

  const vanTrail: {
    start: [number, number];
    end: [number, number];
    opacity: number;
    key: number;
  }[] = [];

  if (curve && trip && progress > 0) {
    for (let i = 0; i < 22; i++) {
      const endT = progress - 0.014 - i * 0.018;
      const startT = endT - 0.009;
      if (endT <= 0) continue;

      vanTrail.push({
        start: curve(Math.max(0, startT)),
        end: curve(Math.min(1, endT)),
        opacity: 0.95 * (1 - i / 22),
        key: i
      });
    }
  }

  return (
    <g>
      <GeographyLayer
        isAdmin={isAdmin}
        selected={selected || Boolean(selectedIncidentId)}
        moving={moving}
        onStateClick={onStateClick}
      />

      {vanTrail.map(dash => (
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

      {incidents.filter(incident =>
        incident.code !== "INC-997" &&
        incident.on_us_map &&
        (
          incident.incident_trip_active ||
          (incident.latitude !== null && incident.longitude !== null)
        )
      ).map(incident => {
        const incidentTrip = incident.incident_trip_active &&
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

        const incidentCurve = incidentOrigin && incidentDestination
          ? getCurve(
              incidentOrigin as [number, number],
              incidentDestination as [number, number]
            )
          : null;

        const projectedIncident =
          incident.latitude !== null && incident.longitude !== null
            ? projection([incident.longitude, incident.latitude])
            : null;

        const incidentPoint = incidentCurve
          ? incidentCurve(clamp(incidentProgress, 0, 1))
          : projectedIncident;

        const isSelected = selectedIncidentId === incident.id;

        const trail: {
          start: [number, number];
          end: [number, number];
          opacity: number;
          key: number;
        }[] = [];

        if (
          incidentCurve &&
          incident.incident_trip_active &&
          incidentProgress > 0
        ) {
          for (let i = 0; i < 22; i++) {
            const endT = incidentProgress - 0.014 - i * 0.018;
            const startT = endT - 0.009;
            if (endT <= 0) continue;

            trail.push({
              start: incidentCurve(Math.max(0, startT)),
              end: incidentCurve(Math.min(1, endT)),
              opacity: 0.95 * (1 - i / 22),
              key: i
            });
          }
        }

        return (
          <g key={incident.id}>
            {trail.map(dash => (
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
              <g transform={`translate(${incidentPoint[0]}, ${incidentPoint[1]})`}>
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
                  style={{ cursor: "pointer" }}
                  onClick={event => {
                    event.stopPropagation();

                    if (isAdmin) {
                      if (!incident.incident_trip_active) {
                        onSelectIncident(incident.id);
                      }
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
                  onClick={event => {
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
          onClick={event => {
            event.stopPropagation();
            if (isAdmin && !moving) onSelectVan();
          }}
          style={{
            cursor: isAdmin && !moving ? "pointer" : "default"
          }}
        >
          {selected && isAdmin && !moving && (
            <circle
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

function PragueContents({
  onOpenDossier
}: {
  onOpenDossier: (code: string) => void;
}) {
  const { projection } = useMapContext();
  const point = projection(PRAGUE_POSITION);

  return (
    <g>
      <Geographies geography={WORLD_GEO_URL}>
        {({ geographies }: { geographies: any[] }) => geographies.map((geo: any) => (
          <Geography
            key={geo.rsmKey}
            geography={geo}
            style={{
              default: {
                fill: "#292b2b",
                stroke: "#777064",
                strokeWidth: 0.55,
                outline: "none"
              },
              hover: {
                fill: "#333535",
                outline: "none"
              },
              pressed: {
                fill: "#333535",
                outline: "none"
              }
            }}
          />
        ))}
      </Geographies>

      {point && (
        <g
          transform={`translate(${point[0]}, ${point[1]})`}
          onClick={() => onOpenDossier("INC-997")}
          style={{ cursor: "pointer" }}
        >
          <circle
            r={22}
            fill="rgba(166,25,25,0.2)"
            stroke="#c62828"
            strokeWidth={2}
          />
          <circle
            r={8}
            fill="#c62828"
            stroke="#f2d0c0"
            strokeWidth={2}
          />
          <text
            x={0}
            y={-31}
            textAnchor="middle"
            fill="#f1d5bd"
            fontSize={13}
            fontWeight="bold"
            stroke="#101112"
            strokeWidth={3}
            paintOrder="stroke"
          >
            INC-997
          </text>
        </g>
      )}
    </g>
  );
}

export function MapCanvas() {
  const router = useRouter();

  const [position, setPosition] = useState<[number, number]>(INITIAL_POSITION);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [progress, setProgress] = useState(0);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentProgress, setIncidentProgress] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selected, setSelected] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [mapRegion, setMapRegion] = useState("usa");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const positionRef = useRef<[number, number]>(INITIAL_POSITION);
  const tripRef = useRef<Trip | null>(null);
  const finishedTripRef = useRef<number | null>(null);
  const finishedIncidentRef = useRef<string | null>(null);
  const movementStartingRef = useRef(false);
  const isAdminRef = useRef(false);

  const movingIncident = incidents.find(
    incident => incident.incident_trip_active
  ) ?? null;

  const anyMovement =
    Boolean(trip) ||
    Boolean(movingIncident) ||
    movementStartingRef.current;

  // Soma as vítimas de TODOS os incidentes, inclusive os que não aparecem no mapa.
  const totalVictims = incidents.reduce(
    (total, incident) => total + Math.max(0, Number(incident.victims_count) || 0),
    0
  );

  const victimsLimitReached = totalVictims >= 100;
  const victimsProgress = Math.min(100, Math.max(0, totalVictims));

  const openDossier = useCallback((code: string) => {
    router.push(`/incidentes?incidente=${encodeURIComponent(code)}`);
  }, [router]);

  const applyOperationState = useCallback((state: OperationState | null) => {
    if (!state) return;

    if (state.map_region) setMapRegion(state.map_region);

    if (
      state.van_trip_active &&
      state.van_trip_origin_latitude !== null &&
      state.van_trip_origin_longitude !== null &&
      state.van_trip_destination_latitude !== null &&
      state.van_trip_destination_longitude !== null &&
      state.van_trip_started_at
    ) {
      const nextTrip: Trip = {
        origin: [
          state.van_trip_origin_longitude,
          state.van_trip_origin_latitude
        ],
        destination: [
          state.van_trip_destination_longitude,
          state.van_trip_destination_latitude
        ],
        startedAt: new Date(state.van_trip_started_at).getTime(),
        durationMs: state.van_trip_duration_ms ?? 5000
      };

      positionRef.current = nextTrip.origin;
      setPosition(nextTrip.origin);
      tripRef.current = nextTrip;
      setTrip(nextTrip);
      setProgress(
        clamp(
          (Date.now() - nextTrip.startedAt) / nextTrip.durationMs,
          0,
          1
        )
      );
    } else {
      tripRef.current = null;
      setTrip(null);
      setProgress(0);

      if (
        state.van_latitude !== null &&
        state.van_longitude !== null
      ) {
        const nextPosition: [number, number] = [
          state.van_longitude,
          state.van_latitude
        ];

        positionRef.current = nextPosition;
        setPosition(nextPosition);
      }
    }
  }, []);

  const finishTrip = useCallback(async (finishedTrip: Trip) => {
    if (
      !supabase ||
      !isAdmin ||
      finishedTripRef.current === finishedTrip.startedAt
    ) return;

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
        van_trip_started_at: null,
        van_trip_duration_ms: 0
      })
      .eq("id", 1);

    if (error) {
      console.error("Erro ao finalizar viagem:", error);
      finishedTripRef.current = null;
      setMessage(`Erro ao salvar a posição final da van: ${error.message}`);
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

  const finishIncidentTrip = useCallback(async (incident: Incident) => {
    if (!supabase || !isAdmin || !incident.trip_started_at) return;

    const finishKey = `${incident.id}:${incident.trip_started_at}`;

    if (finishedIncidentRef.current === finishKey) return;

    finishedIncidentRef.current = finishKey;

    const latitude = incident.trip_destination_latitude;
    const longitude = incident.trip_destination_longitude;

    if (latitude === null || longitude === null) {
      finishedIncidentRef.current = null;
      return;
    }

    const { error } = await supabase
      .from("incidents")
      .update({
        latitude,
        longitude,
        incident_trip_active: false,
        trip_origin_latitude: null,
        trip_origin_longitude: null,
        trip_destination_latitude: null,
        trip_destination_longitude: null,
        trip_started_at: null,
        trip_duration_ms: null
      })
      .eq("id", incident.id);

    if (error) {
      console.error("Erro ao finalizar deslocamento do incidente:", error);
      finishedIncidentRef.current = null;
      setMessage("Erro ao salvar a posição final do incidente.");
      return;
    }

    setIncidents(current => current.map(item =>
      item.id === incident.id
        ? {
            ...item,
            latitude,
            longitude,
            incident_trip_active: false,
            trip_origin_latitude: null,
            trip_origin_longitude: null,
            trip_destination_latitude: null,
            trip_destination_longitude: null,
            trip_started_at: null,
            trip_duration_ms: null
          }
        : item
    ));

    setIncidentProgress(0);
    setSelectedIncidentId(null);
    setMessage("Deslocamento do incidente concluído.");
  }, [isAdmin]);

  const startTrip = useCallback(async (destination: [number, number]) => {
    if (
      !supabase ||
      !isAdmin ||
      tripRef.current ||
      movingIncident ||
      movementStartingRef.current
    ) return;

    movementStartingRef.current = true;

    const origin = positionRef.current;
    const startedAt = Date.now();
    const durationMs = getTripDuration(origin, destination);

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
      movementStartingRef.current = false;
      setMessage(`Erro Supabase: ${error.message}`);
      return;
    }

    finishedTripRef.current = null;
    tripRef.current = newTrip;
    setTrip(newTrip);
    setProgress(0);
    setSelected(false);
    setSelectedIncidentId(null);
    setMessage("Van em deslocamento.");
    movementStartingRef.current = false;
  }, [isAdmin, movingIncident]);

  const startIncidentTrip = useCallback(async (
    incidentId: string,
    destination: [number, number]
  ) => {
    if (
      !supabase ||
      !isAdmin ||
      tripRef.current ||
      movingIncident ||
      movementStartingRef.current
    ) return;

    const incident = incidents.find(item => item.id === incidentId);

    if (
      !incident ||
      incident.latitude === null ||
      incident.longitude === null
    ) {
      setMessage("Este incidente ainda não possui posição.");
      return;
    }

    movementStartingRef.current = true;

    const origin: [number, number] = [
      incident.longitude,
      incident.latitude
    ];

    const startedAt = Date.now();
    const durationMs = getTripDuration(origin, destination);

    const tripData = {
      incident_trip_active: true,
      trip_origin_latitude: origin[1],
      trip_origin_longitude: origin[0],
      trip_destination_latitude: destination[1],
      trip_destination_longitude: destination[0],
      trip_started_at: new Date(startedAt).toISOString(),
      trip_duration_ms: durationMs
    };

    const { error } = await supabase
      .from("incidents")
      .update(tripData)
      .eq("id", incidentId);

    if (error) {
      console.error("Erro ao movimentar incidente:", error);
      movementStartingRef.current = false;
      setMessage(`Erro Supabase: ${error.message}`);
      return;
    }

    finishedIncidentRef.current = null;

    setIncidents(current => current.map(item =>
      item.id === incidentId
        ? { ...item, ...tripData }
        : item
    ));

    setSelectedIncidentId(null);
    setSelected(false);
    setIncidentProgress(0);
    setMessage("Incidente em deslocamento.");
    movementStartingRef.current = false;
  }, [isAdmin, incidents, movingIncident]);

  const selectVan = useCallback(() => {
    if (!isAdmin || anyMovement) return;

    setSelected(current => !current);
    setSelectedIncidentId(null);
    setMessage(
      selected
        ? "Van desmarcada."
        : "Van selecionada. Escolha um estado como destino."
    );
  }, [isAdmin, anyMovement, selected]);

  const selectIncident = useCallback((id: string) => {
    if (!isAdmin || anyMovement) return;

    setSelectedIncidentId(current => current === id ? null : id);
    setSelected(false);

    setMessage(
      selectedIncidentId === id
        ? "Incidente desmarcado."
        : "Incidente selecionado. Escolha um estado como destino."
    );
  }, [isAdmin, anyMovement, selectedIncidentId]);

  const selectDestination = useCallback((geography: any) => {
    if (
      !isAdmin ||
      anyMovement ||
      (!selected && !selectedIncidentId)
    ) return;

    const centroid = geoCentroid(geography) as [number, number];

    if (
      !centroid ||
      !Number.isFinite(centroid[0]) ||
      !Number.isFinite(centroid[1])
    ) return;

    if (selectedIncidentId) {
      void startIncidentTrip(selectedIncidentId, centroid);
    } else {
      void startTrip(centroid);
    }
  }, [
    isAdmin,
    anyMovement,
    selected,
    selectedIncidentId,
    startIncidentTrip,
    startTrip
  ]);

  const changeRegion = useCallback(async (
    region: "usa" | "prague"
  ) => {
    if (!isAdmin || !supabase || anyMovement) return;

    const { error } = await supabase
      .from("operation_state")
      .update({ map_region: region })
      .eq("id", 1);

    if (error) {
      console.error("Erro ao alterar região do mapa:", error);
      setMessage(`Não foi possível alterar o mapa: ${error.message}`);
      return;
    }

    setMapRegion(region);
    setSelected(false);
    setSelectedIncidentId(null);

    setMessage(
      region === "prague"
        ? "Mapa alterado para Praga."
        : "Mapa alterado para os Estados Unidos."
    );
  }, [isAdmin, anyMovement]);

  useEffect(() => {
    const client = supabase;

    if (!client) {
      setMessage("Supabase não está configurado.");
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof client.channel> | null = null;

    const load = async () => {
      const { data: sessionData } = await client.auth.getSession();

      if (!active) return;

      let admin = false;

      if (sessionData.session) {
        const { data: role } = await client.rpc("current_user_role");
        admin = role === "admin";

        if (active) {
          isAdminRef.current = admin;
          setIsAdmin(admin);
        }
      }

      const [
        { data: state, error: stateError },
        { data: incidentRows, error: incidentsError }
      ] = await Promise.all([
        client
          .from("operation_state")
          .select("*")
          .eq("id", 1)
          .maybeSingle(),
        client
          .from("incidents")
          .select("*")
      ]);

      if (!active) return;

      if (stateError) {
        console.error("Erro ao carregar estado do mapa:", stateError);
      }

      if (incidentsError) {
        console.error("Erro ao carregar incidentes:", incidentsError);
      }

      if (state) {
        applyOperationState(state as OperationState);
      }

      let rows = (incidentRows ?? []) as Incident[];

      setIncidents(rows);
      setLoading(false);

      if (admin) {
        const unpositioned = rows.filter(item =>
          item.code !== "INC-997" &&
          item.on_us_map &&
          item.latitude === null &&
          item.longitude === null &&
          !item.incident_trip_active
        );

        for (const item of unpositioned) {
          if (!active) return;

          const { error } = await client
            .from("incidents")
            .update({
              latitude: INITIAL_POSITION[1],
              longitude: INITIAL_POSITION[0]
            })
            .eq("id", item.id);

          if (!error) {
            rows = rows.map(row =>
              row.id === item.id
                ? {
                    ...row,
                    latitude: INITIAL_POSITION[1],
                    longitude: INITIAL_POSITION[0]
                  }
                : row
            );
          }
        }

        if (active) {
          setIncidents(rows);
        }
      }

      if (!active) return;

      channel = client
        .channel("ausc-map-sync")
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "operation_state",
            filter: "id=eq.1"
          },
          payload => {
            if (active) {
              applyOperationState(payload.new as OperationState);
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "incidents"
          },
          payload => {
            if (!active) return;

            if (payload.eventType === "DELETE") {
              const oldRow = payload.old as { id?: string };

              setIncidents(current =>
                current.filter(item => item.id !== oldRow.id)
              );

              return;
            }

            const next = payload.new as Incident;

            setIncidents(current => {
              const exists = current.some(item => item.id === next.id);

              return exists
                ? current.map(item =>
                    item.id === next.id
                      ? { ...item, ...next }
                      : item
                  )
                : [...current, next];
            });

            if (
              isAdminRef.current &&
              next.code !== "INC-997" &&
              next.on_us_map &&
              next.latitude === null &&
              next.longitude === null &&
              !next.incident_trip_active
            ) {
              void client
                .from("incidents")
                .update({
                  latitude: INITIAL_POSITION[1],
                  longitude: INITIAL_POSITION[0]
                })
                .eq("id", next.id);
            }
          }
        )
        .subscribe();
    };

    void load();

    return () => {
      active = false;

      if (channel) {
        void client.removeChannel(channel);
      }
    };
  }, [applyOperationState]);

  useEffect(() => {
    if (!trip && !movingIncident) return;

    const timer = window.setInterval(() => {
      if (trip) {
        const nextProgress = clamp(
          (Date.now() - trip.startedAt) / trip.durationMs,
          0,
          1
        );

        setProgress(nextProgress);

        if (nextProgress >= 1 && isAdmin) {
          void finishTrip(trip);
        }
      }

      if (movingIncident) {
        const startedAt = movingIncident.trip_started_at
          ? new Date(movingIncident.trip_started_at).getTime()
          : Date.now();

        const duration = movingIncident.trip_duration_ms ?? 5000;

        const nextProgress = clamp(
          (Date.now() - startedAt) / duration,
          0,
          1
        );

        setIncidentProgress(nextProgress);

        if (nextProgress >= 1 && isAdmin) {
          void finishIncidentTrip(movingIncident);
        }
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [
    trip,
    movingIncident,
    isAdmin,
    finishTrip,
    finishIncidentTrip
  ]);

  return (
    <section
      className="map-canvas-root"
      style={{ width: "100%", color: "#e7d7ad" }}
    >
      <div
        className="map-canvas-toolbar"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 12
        }}
      >
        <div>
          <div
            style={{
              fontFamily: "monospace",
              fontSize: 11,
              letterSpacing: 2,
              color: "#92918a"
            }}
          >
            AUSC / CENTRAL DE OPERAÇÕES
          </div>

          <strong style={{ fontSize: 18 }}>
            {mapRegion === "prague"
              ? "PRAGA — TCHESCOSLOVÁQUIA"
              : "ESTADOS UNIDOS"}
          </strong>
        </div>

        {isAdmin && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              onClick={() => void changeRegion("prague")}
              disabled={mapRegion === "prague" || anyMovement}
              style={toolbarButton(mapRegion === "prague")}
            >
              IR PARA PRAGA
            </button>

            <button
              type="button"
              onClick={() => void changeRegion("usa")}
              disabled={mapRegion === "usa" || anyMovement}
              style={toolbarButton(mapRegion === "usa")}
            >
              IR PARA OS ESTADOS UNIDOS
            </button>
          </div>
        )}
      </div>

      {/* CONTADOR GLOBAL DE VÍTIMAS — SOMA DE TODOS OS INCIDENTES */}
      <div
        style={{
          margin: "10px 0 14px",
          padding: "13px 16px",
          background: "#17191a",
          border: `1px solid ${victimsLimitReached ? "#a71919" : "#514a3c"}`,
          display: "flex",
          flexDirection: "column",
          gap: 8
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8
          }}
        >
          <span
            style={{
              color: "#b8a77e",
              fontSize: 11,
              letterSpacing: 1.5,
              fontWeight: "bold"
            }}
          >
            VÍTIMAS TOTAIS
          </span>

          <span
            style={{
              color: victimsLimitReached ? "#e05b50" : "#b8a77e",
              fontSize: 10,
              letterSpacing: 1,
              fontWeight: "bold"
            }}
          >
            {victimsLimitReached
              ? "LIMITE OPERACIONAL ULTRAPASSADO"
              : "LIMITE OPERACIONAL: 100"}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 5
          }}
        >
          <strong
            style={{
              fontSize: 32,
              lineHeight: 1.1,
              color: victimsLimitReached ? "#e04438" : "#e8d6aa",
              fontVariantNumeric: "tabular-nums"
            }}
          >
            {totalVictims.toLocaleString("pt-BR")}
          </strong>

          <span
            style={{
              color: "#999",
              fontSize: 16
            }}
          >
            / 100
          </span>
        </div>

        <div
          style={{
            width: "100%",
            height: 7,
            background: "#343434",
            borderRadius: 5,
            overflow: "hidden"
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${victimsProgress}%`,
              background: victimsLimitReached ? "#e04438" : "#a71919",
              transition: "width .3s ease"
            }}
          />
        </div>

        <span
          style={{
            color: victimsLimitReached ? "#e05b50" : "#92918a",
            fontSize: 10,
            letterSpacing: 0.5
          }}
        >
          {victimsLimitReached
            ? `${(totalVictims - 100).toLocaleString("pt-BR")} vítima(s) acima do limite estabelecido pela AUSC.`
            : `${(100 - totalVictims).toLocaleString("pt-BR")} vítima(s) até o limite operacional.`}
        </span>
      </div>

      {message && (
        <p
          role="status"
          style={{
            margin: "8px 0",
            color: "#c9b98f",
            fontSize: 13
          }}
        >
          {message}
        </p>
      )}

      {loading ? (
        <div
          style={{
            padding: 30,
            textAlign: "center",
            color: "#92918a"
          }}
        >
          CARREGANDO MAPA E REGISTROS...
        </div>
      ) : mapRegion === "prague" ? (
        <div
          style={{
            background: "#17191a",
            border: "1px solid #37393a",
            padding: 12
          }}
        >
          <ComposableMap
            width={980}
            height={600}
            projection="geoMercator"
            projectionConfig={{
              center: PRAGUE_POSITION,
              scale: 14500
            }}
            style={{
              width: "100%",
              height: "auto"
            }}
          >
            <PragueContents onOpenDossier={openDossier} />
          </ComposableMap>

          <button
            type="button"
            onClick={() => openDossier("INC-997")}
            style={{
              ...toolbarButton(false),
              marginTop: 8
            }}
          >
            ABRIR DOSSIÊ — INC-997 / O POLTERGEIST
          </button>
        </div>
      ) : (
        <div
          style={{
            background: "#17191a",
            border: "1px solid #37393a",
            padding: 8
          }}
        >
          <ComposableMap
            width={980}
            height={600}
            projection="geoAlbersUsa"
            style={{
              width: "100%",
              height: "auto"
            }}
          >
            <MapContents
              position={position}
              trip={trip}
              progress={progress}
              incidents={incidents}
              incidentProgress={incidentProgress}
              isAdmin={isAdmin}
              selected={selected}
              selectedIncidentId={selectedIncidentId}
              onSelectVan={selectVan}
              onSelectIncident={selectIncident}
              onOpenDossier={openDossier}
              onStateClick={selectDestination}
            />
          </ComposableMap>
        </div>
      )}

      {isAdmin && mapRegion === "usa" && (
        <div
          style={{
            marginTop: 10,
            padding: 10,
            border: "1px solid #37393a",
            background: "#17191a",
            fontSize: 12,
            color: "#aaa18d"
          }}
        >
          {anyMovement
            ? "UNIDADE EM DESLOCAMENTO — aguarde a chegada antes de iniciar outro movimento."
            : selectedIncidentId
              ? "INCIDENTE SELECIONADO — toque em um estado para definir o destino."
              : selected
                ? "VAN SELECIONADA — toque em um estado para definir o destino."
                : "ADMINISTRAÇÃO — toque na van ou em um incidente para selecionar uma unidade."}
        </div>
      )}
    </section>
  );
}

function toolbarButton(active: boolean): CSSProperties {
  return {
    border: "1px solid #655b45",
    background: active ? "#3b3020" : "#202223",
    color: "#e7d7ad",
    padding: "9px 12px",
    fontSize: 11,
    letterSpacing: 1,
    cursor: active ? "default" : "pointer"
  };
}
