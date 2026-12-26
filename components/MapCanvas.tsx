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
paused: boolean;
fastTravel?: boolean;
emptyFuelOnArrival?: boolean;
};

type RoutePreview = {
origin: [number, number];
destination: [number, number];
etaHours: number;
unit: "van" | "incident";
incidentId?: string;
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
van_fast_travel_active?: boolean;
van_fast_travel_empty_fuel_on_arrival?: boolean;
};

type FastTravelDestination = { id: string; name: string; state_name: string; latitude: number; longitude: number; active: boolean; };
type FastTravelRequest = { id: string; destination_id: string; requested_by: string; status: "pending" | "approved" | "rejected"; created_at: string; destination?: FastTravelDestination | null; };
type VanFuelStatus = {
fuel_dice: number;
fuel_dice_max: number;
};

type VanFuelLastRoll = {
trip_id: string;
roll_results: number[];
fuel_before: number;
fuel_capacity: number;
dice_lost: number;
dice_kept: number;
fuel_after: number;
rolled_at: string;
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
vanPreview: RoutePreview | null;
incidentPreview: RoutePreview | null;
vanTimeRemaining: string;
onPauseResumeVan: () => void;
onCancelVan: () => void;
destinations: FastTravelDestination[];
selectedFastDestinationId: string | null;
onSelectFastDestination: (id: string) => void;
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

const h =
Math.sin(deltaLat / 2) ** 2 +
Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;

return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function getTripDuration(
origin: [number, number],
destination: [number, number]
) {
const distance = getDistanceKm(origin, destination);
return Math.min(12000, Math.max(3500, Math.round(3500 + distance * 2)));
}

function getVanTripDuration(
origin: [number, number],
destination: [number, number]
) {
const distance = getDistanceKm(origin, destination);
return Math.min(20000, Math.max(10000, Math.round(10000 + distance * 2)));
}

function getNarrativeEtaHours(
origin: [number, number],
destination: [number, number]
) {
return Math.max(1 / 3600, getDistanceKm(origin, destination) / 70);
}

function getFastTravelDuration(origin: [number, number], destination: [number, number], turboInstalled: boolean) { return Math.max(1000, Math.round(getVanTripDuration(origin, destination) / (turboInstalled ? 4 : 2))); }
function getFastTravelEtaHours(origin: [number, number], destination: [number, number], turboInstalled: boolean) { return Math.max(1 / 3600, getNarrativeEtaHours(origin, destination) / (turboInstalled ? 4 : 2)); }

// TURBO: reduz duas horas do tempo narrativo da van.
// O tempo mínimo de viagem continua sendo um segundo.
function getVanNarrativeEtaHours(
origin: [number, number],
destination: [number, number],
turboInstalled: boolean
) {
const baseHours = getNarrativeEtaHours(origin, destination);

const adjustedHours = turboInstalled
? baseHours - 2
: baseHours;

return Math.max(1 / 3600, adjustedHours);
}

function formatNarrativeEta(hours: number) {
if (hours < 1) {
return `aprox. ${Math.max(1, Math.round(hours * 60))} minuto(s)`;
}

if (hours < 24) {
return `aprox. ${Math.max(1, Math.round(hours))} hora(s)`;
}

const days = hours / 24;

return `aprox. ${     days < 2 ? days.toFixed(1).replace(".", ",") : Math.ceil(days)   } dia(s)`;
}

function formatRemainingNarrativeEta(hours: number) {
if (hours <= 0.5) return "menos de 1 hora";
return formatNarrativeEta(hours);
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
{({ geographies }: { geographies: any[] }) =>
geographies.map((geo: any) => {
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
    })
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
onStateClick,
vanPreview,
incidentPreview,
vanTimeRemaining,
onPauseResumeVan,
onCancelVan,
destinations,
selectedFastDestinationId,
onSelectFastDestination
}: MapContentsProps) {
const { projection } = useMapContext();

const originPoint = trip ? projection(trip.origin) : null;
const destinationPoint = trip ? projection(trip.destination) : null;

const curve =
originPoint && destinationPoint
? getCurve(
originPoint as [number, number],
destinationPoint as [number, number]
)
: null;

const projectedPosition = projection(position);
const currentPoint = curve
? curve(clamp(progress, 0, 1))
: projectedPosition;

const moving = Boolean(trip);

const previewStart = vanPreview
? projection(vanPreview.origin)
: null;

const previewEnd = vanPreview
? projection(vanPreview.destination)
: null;

const incidentPreviewStart = incidentPreview
? projection(incidentPreview.origin)
: null;

const incidentPreviewEnd = incidentPreview
? projection(incidentPreview.destination)
: null;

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


  {previewStart && previewEnd && !trip && (
    <line
      x1={previewStart[0]}
      y1={previewStart[1]}
      x2={previewEnd[0]}
      y2={previewEnd[1]}
      stroke="#e4c66f"
      strokeWidth={3}
      strokeDasharray="8 7"
      opacity={0.95}
      pointerEvents="none"
    />
  )}

  {incidentPreviewStart && incidentPreviewEnd && !moving && (
    <line
      x1={incidentPreviewStart[0]}
      y1={incidentPreviewStart[1]}
      x2={incidentPreviewEnd[0]}
      y2={incidentPreviewEnd[1]}
      stroke="#e05a50"
      strokeWidth={3}
      strokeDasharray="8 7"
      opacity={0.95}
      pointerEvents="none"
    />
  )}

  {previewStart && previewEnd && !trip && (
    <g
      transform={`translate(${
        (previewStart[0] + previewEnd[0]) / 2
      }, ${(previewStart[1] + previewEnd[1]) / 2 - 20})`}
      pointerEvents="none"
    >
      <rect
        x={-104}
        y={-17}
        width={208}
        height={31}
        rx={7}
        fill="#17191a"
        stroke="#d4b66a"
        strokeWidth={1.8}
        opacity={0.98}
      />

      <text
        x={0}
        y={4}
        textAnchor="middle"
        fill="#ffe6a3"
        fontSize={13}
        fontWeight="bold"
      >
        VAN · {formatNarrativeEta(vanPreview!.etaHours)}
      </text>
    </g>
  )}

  {isAdmin &&
    incidentPreviewStart &&
    incidentPreviewEnd &&
    !moving && (
      <g
        transform={`translate(${
          (incidentPreviewStart[0] + incidentPreviewEnd[0]) / 2
        }, ${(incidentPreviewStart[1] + incidentPreviewEnd[1]) / 2 - 20})`}
        pointerEvents="none"
      >
        <rect
          x={-112}
          y={-17}
          width={224}
          height={31}
          rx={7}
          fill="#17191a"
          stroke="#c94c45"
          strokeWidth={1.8}
          opacity={0.98}
        />

        <text
          x={0}
          y={4}
          textAnchor="middle"
          fill="#ffd1c8"
          fontSize={12}
          fontWeight="bold"
        >
          INCIDENTE · {formatNarrativeEta(incidentPreview!.etaHours)}
        </text>
      </g>
    )}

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

  {incidents
    .filter(
      incident =>
        incident.code !== "INC-997" &&
        incident.on_us_map &&
        (incident.incident_trip_active ||
          (incident.latitude !== null &&
            incident.longitude !== null))
    )
    .map(incident => {
      const hasIncidentRoute =
        incident.trip_origin_latitude !== null &&
        incident.trip_origin_longitude !== null &&
        incident.trip_destination_latitude !== null &&
        incident.trip_destination_longitude !== null;

      const incidentTrip = hasIncidentRoute
        ? {
            origin: [
              incident.trip_origin_longitude!,
              incident.trip_origin_latitude!
            ] as [number, number],
            destination: [
              incident.trip_destination_longitude!,
              incident.trip_destination_latitude!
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

      const projectedIncident =
        incident.latitude !== null &&
        incident.longitude !== null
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

  {destinations.map(destination => {
const destinationPoint = projection([destination.longitude, destination.latitude]);
if (!destinationPoint) return null;
const selectedDestination = selectedFastDestinationId === destination.id;
return <g key={destination.id} transform={`translate(${destinationPoint[0]}, ${destinationPoint[1]})`} onClick={event => { event.stopPropagation(); onSelectFastDestination(destination.id); }} style={{ cursor: "pointer" }}>
{selectedDestination && <circle r={25} fill="rgba(212,175,55,0.20)" stroke="#e0bd61" strokeWidth={2} />}
<path d="M -12 -5 C -8 -15 3 -13 9 -8 C 16 -2 11 9 3 11 C -6 14 -15 5 -10 -2 M -8 -8 C -1 -15 11 -8 12 1" fill="none" stroke="#080909" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
<circle r={3} fill="#d7bd76" stroke="#080909" strokeWidth={1.5} />
<text x={0} y={-19} textAnchor="middle" fill="#f0dfb2" fontSize={9} fontWeight="bold" stroke="#101112" strokeWidth={3} paintOrder="stroke" pointerEvents="none">{destination.name.toUpperCase()}</text>
</g>;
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

  {trip && currentPoint && (
    <foreignObject
      x={clamp(currentPoint[0] - 132, 6, 980 - 270)}
      y={clamp(
        currentPoint[1] - (isAdmin ? 126 : 77),
        6,
        600 - (isAdmin ? 118 : 68)
      )}
      width={264}
      height={isAdmin ? 112 : 62}
      style={{ overflow: "visible", pointerEvents: "all" }}
    >
      <div
        style={{
          boxSizing: "border-box",
          width: "264px",
          padding: "8px 9px",
          border: "2px solid #d4b66a",
          borderRadius: "9px",
          background: "rgba(20, 22, 22, 0.97)",
          color: "#ffe6a3",
          fontFamily: "Arial, sans-serif",
          textAlign: "center",
          boxShadow: "0 3px 12px rgba(0,0,0,.65)"
        }}
      >
        <div
          style={{
            fontSize: "12px",
            fontWeight: 800,
            letterSpacing: "0.7px",
            marginBottom: isAdmin ? "7px" : "0"
          }}
        >
          {trip.paused
            ? "VAN PAUSADA"
            : "VAN EM DESLOCAMENTO"}

          <div
            style={{
              fontSize: "13px",
              marginTop: "3px",
              color: "#fff0c5"
            }}
          >
            FALTA: {vanTimeRemaining}
          </div>
        </div>

        {isAdmin && (
          <div
            style={{
              display: "flex",
              gap: "7px",
              justifyContent: "center"
            }}
          >
            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                onPauseResumeVan();
              }}
              style={{
                flex: 1,
                border: "1px solid #b69b55",
                borderRadius: "5px",
                background: "#39301e",
                color: "#ffe6a3",
                padding: "7px 5px",
                fontSize: "10px",
                fontWeight: 800,
                cursor: "pointer"
              }}
            >
              {trip.paused
                ? "RETOMAR VIAGEM"
                : "PAUSAR VIAGEM"}
            </button>

            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                onCancelVan();
              }}
              style={{
                flex: 1,
                border: "1px solid #b94c45",
                borderRadius: "5px",
                background: "#4a211f",
                color: "#ffd1c8",
                padding: "7px 5px",
                fontSize: "10px",
                fontWeight: 800,
                cursor: "pointer"
              }}
            >
              CANCELAR VIAGEM
            </button>
          </div>
        )}
      </div>
    </foreignObject>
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
{({ geographies }: { geographies: any[] }) =>
geographies.map((geo: any) => (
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
))
}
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

const [position, setPosition] =
useState<[number, number]>(INITIAL_POSITION);

const [trip, setTrip] = useState<Trip | null>(null);
const [vanPreview, setVanPreview] =
useState<RoutePreview | null>(null);
const [progress, setProgress] = useState(0);

const [incidents, setIncidents] = useState<Incident[]>([]);
const [incidentProgress, setIncidentProgress] = useState(0);
const [incidentPreview, setIncidentPreview] =
useState<RoutePreview | null>(null);

const [isAdmin, setIsAdmin] = useState(false);
const [selected, setSelected] = useState(false);
const [selectedIncidentId, setSelectedIncidentId] =
useState<string | null>(null);

const [mapRegion, setMapRegion] = useState("usa");
const [loading, setLoading] = useState(true);
const [message, setMessage] = useState("");

// NOVO SISTEMA DE COMBUSTÍVEL
const [fuelStatus, setFuelStatus] = useState<VanFuelStatus>({
fuel_dice: 10,
fuel_dice_max: 10
});

const [fuelLastRoll, setFuelLastRoll] =
useState<VanFuelLastRoll | null>(null);

const [fuelLoading, setFuelLoading] = useState(false);
const [fastTravelDestinations, setFastTravelDestinations] = useState<FastTravelDestination[]>([]);
const [fastTravelRequests, setFastTravelRequests] = useState<FastTravelRequest[]>([]);
const [selectedFastDestinationId, setSelectedFastDestinationId] = useState<string | null>(null);
const [newFastDestinationName, setNewFastDestinationName] = useState("");
const [registeringFastDestination, setRegisteringFastDestination] = useState(false);

// TURBO
const [turboInstalled, setTurboInstalled] = useState(false);
const turboInstalledRef = useRef(false);

const positionRef = useRef<[number, number]>(INITIAL_POSITION);
const tripRef = useRef<Trip | null>(null);
const finishedTripRef = useRef<number | null>(null);
const finishedIncidentRef = useRef<string | null>(null);
const movementStartingRef = useRef(false);
const isAdminRef = useRef(false);

const movingIncident =
incidents.find(incident => incident.incident_trip_active) ?? null;

const anyMovement =
Boolean(trip) ||
Boolean(movingIncident) ||
movementStartingRef.current;

// Soma as vítimas de TODOS os incidentes,
// inclusive os que não aparecem no mapa.
const totalVictims = incidents.reduce(
(total, incident) =>
total + Math.max(0, Number(incident.victims_count) || 0),
0
);

const victimsLimitReached = totalVictims >= 100;
const victimsProgress = Math.min(100, Math.max(0, totalVictims));

const openDossier = useCallback(
(code: string) => {
router.push(`/incidentes?incidente=${encodeURIComponent(code)}`);
},
[router]
);

// CARREGAMENTO DO NOVO SISTEMA DE COMBUSTÍVEL
const loadFuelData = useCallback(async () => {
if (!supabase) return;


setFuelLoading(true);

try {
  const [
    { data: fuelData, error: fuelError },
    { data: rollData, error: rollError }
  ] = await Promise.all([
    supabase
      .from("van_state")
      .select("fuel_dice, fuel_dice_max")
      .eq("id", 1)
      .maybeSingle(),

    supabase.rpc("get_van_fuel_last_roll")
  ]);

  if (fuelError) {
    console.error(
      "Erro ao carregar combustível:",
      fuelError
    );
  } else if (fuelData) {
    setFuelStatus({
      fuel_dice: Number(fuelData.fuel_dice) || 0,
      fuel_dice_max: Number(fuelData.fuel_dice_max) || 10
    });
  }

  if (rollError) {
    console.error(
      "Erro ao carregar última rolagem:",
      rollError
    );
  } else {
    const roll = Array.isArray(rollData)
      ? rollData[0]
      : rollData;

    setFuelLastRoll(
      roll?.roll_results
        ? {
            ...roll,
            roll_results: roll.roll_results.map(Number)
          } as VanFuelLastRoll
        : null
    );
  }
} catch (error) {
  console.error(
    "Erro inesperado ao carregar combustível:",
    error
  );
} finally {
  setFuelLoading(false);
}


}, []);

const applyOperationState = useCallback(
(state: OperationState | null) => {
if (!state) return;


  if (state.map_region) {
    setMapRegion(state.map_region);
  }

  if (
    state.van_trip_active &&
    state.van_trip_origin_latitude !== null &&
    state.van_trip_origin_longitude !== null &&
    state.van_trip_destination_latitude !== null &&
    state.van_trip_destination_longitude !== null
  ) {
    const nextTrip: Trip = {
      fastTravel: Boolean(state.van_fast_travel_active),
      emptyFuelOnArrival: Boolean(state.van_fast_travel_empty_fuel_on_arrival),
      origin: [
        state.van_trip_origin_longitude,
        state.van_trip_origin_latitude
      ],
      destination: [
        state.van_trip_destination_longitude,
        state.van_trip_destination_latitude
      ],
      startedAt: state.van_trip_started_at
        ? new Date(state.van_trip_started_at).getTime()
        : 0,
      durationMs: state.van_trip_duration_ms ?? 5000,
      paused: !state.van_trip_started_at
    };

    positionRef.current = nextTrip.origin;
    setPosition(nextTrip.origin);
    tripRef.current = nextTrip;
    setTrip(nextTrip);
    setVanPreview(null);

    setProgress(
      clamp(
        nextTrip.paused
          ? 0
          : (Date.now() - nextTrip.startedAt) /
              nextTrip.durationMs,
        0,
        1
      )
    );
  } else {
    tripRef.current = null;
    setTrip(null);
    setProgress(0);

    if (
      state.van_trip_origin_latitude !== null &&
      state.van_trip_origin_longitude !== null &&
      state.van_trip_destination_latitude !== null &&
      state.van_trip_destination_longitude !== null
    ) {
      const origin: [number, number] = [
        state.van_trip_origin_longitude,
        state.van_trip_origin_latitude
      ];

      const destination: [number, number] = [
        state.van_trip_destination_longitude,
        state.van_trip_destination_latitude
      ];

      setVanPreview({
        origin,
        destination,
        etaHours: getVanNarrativeEtaHours(
          origin,
          destination,
          turboInstalledRef.current
        ),
        unit: "van"
      });
    } else {
      setVanPreview(null);
    }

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
},
[]


);

const finishTrip = useCallback(
async (finishedTrip: Trip) => {
if (
!supabase ||
!isAdmin ||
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
      van_trip_started_at: null,
      van_trip_duration_ms: 0,
      van_fast_travel_active: false,
      van_fast_travel_empty_fuel_on_arrival: false
    })
    .eq("id", 1);

  if (error) {
    console.error("Erro ao finalizar viagem:", error);
    finishedTripRef.current = null;
    setMessage(
      `Erro ao salvar a posição final da van: ${error.message}`
    );
    return;
  }

  let arrivalFuelError: string | null = null;
  if (finishedTrip.emptyFuelOnArrival && supabase) {
    const { error: fuelError } = await supabase
      .from("van_state")
      .update({ fuel_dice: 0 })
      .eq("id", 1);
    if (fuelError) {
      arrivalFuelError = fuelError.message;
    } else {
      setFuelStatus(current => ({ ...current, fuel_dice: 0 }));
      await loadFuelData();
    }
  }
  positionRef.current = finishedTrip.destination;
  setPosition(finishedTrip.destination);
  tripRef.current = null;
  setTrip(null);
  setProgress(0);
  setSelected(false);
  setMessage(
    arrivalFuelError
      ? `Atalho concluído, mas houve erro ao zerar o combustível: ${arrivalFuelError}`
      : "Viagem concluída."
  );
},
[isAdmin, loadFuelData]
);

const refreshFastTravelData = useCallback(async () => {
if (!supabase) return;
const [{ data: destinations }, { data: requests }] = await Promise.all([
supabase.from("fast_travel_destinations").select("*").eq("active", true).order("created_at"),
supabase.from("fast_travel_requests").select("*, destination:fast_travel_destinations(*)").order("created_at", { ascending: false }).limit(30)
]);
setFastTravelDestinations((destinations ?? []) as FastTravelDestination[]);
setFastTravelRequests((requests ?? []) as FastTravelRequest[]);
}, []);
const requestFastTravel = useCallback(async (destinationId: string) => {
if (!supabase || !destinationId || anyMovement) return;
const { data: userData } = await supabase.auth.getUser();
if (!userData.user) { setMessage("Entre na sua conta para solicitar um atalho."); return; }
const { error } = await supabase.from("fast_travel_requests").insert({ destination_id: destinationId, requested_by: userData.user.id, status: "pending" });
if (error) { setMessage(`Não foi possível solicitar: ${error.message}`); return; }
setMessage("Solicitação enviada à administração."); await refreshFastTravelData();
}, [anyMovement, refreshFastTravelData]);
const startFastTravel = useCallback(async (destinationId: string, requestId?: string) => {
if (!supabase || !isAdmin || anyMovement) return;
const destination = fastTravelDestinations.find(item => item.id === destinationId); if (!destination) return;
const origin: [number, number] = positionRef.current;
const durationMs = getFastTravelDuration(origin, [destination.longitude, destination.latitude], turboInstalledRef.current);
const startedAt = Date.now();
const startedAtIso = new Date(startedAt).toISOString();
movementStartingRef.current = true;
try {
const { data, error } = await supabase.rpc("approve_fast_travel_request", { p_destination_id: destinationId, p_request_id: requestId ?? null, p_duration_ms: durationMs, p_started_at: startedAtIso });
if (error) { setMessage(`Não foi possível iniciar o atalho: ${error.message}`); return; }
const result = Array.isArray(data) ? data[0] : data;
if (Number.isFinite(Number(result?.remaining_fuel))) setFuelStatus(current => ({ ...current, fuel_dice: Number(result.remaining_fuel) }));
const nextTrip: Trip = {
  origin,
  destination: [destination.longitude, destination.latitude],
  startedAt,
  durationMs,
  paused: false,
  fastTravel: true,
  emptyFuelOnArrival: Boolean(result?.empty_fuel_on_arrival)
};
finishedTripRef.current = null;
tripRef.current = nextTrip;
setTrip(nextTrip);
setProgress(0);
setSelectedFastDestinationId(null); setSelected(false); setSelectedIncidentId(null); setVanPreview(null);
setMessage(result?.empty_fuel_on_arrival ? "Atalho iniciado. O combustível será zerado ao chegar." : "Atalho rápido iniciado.");
await loadFuelData(); await refreshFastTravelData();
} finally { movementStartingRef.current = false; }
}, [isAdmin, anyMovement, fastTravelDestinations, loadFuelData, refreshFastTravelData]);
const rejectFastTravelRequest = useCallback(async (requestId: string) => {
if (!supabase || !isAdmin) return;
const { data: userData } = await supabase.auth.getUser();
const { error } = await supabase.from("fast_travel_requests").update({ status: "rejected", reviewed_by: userData.user?.id ?? null, reviewed_at: new Date().toISOString() }).eq("id", requestId).eq("status", "pending");
if (error) { setMessage(`Não foi possível rejeitar: ${error.message}`); return; }
await refreshFastTravelData(); setMessage("Solicitação rejeitada.");
}, [isAdmin, refreshFastTravelData]);
const selectFastDestination = useCallback((id: string) => {
setSelectedFastDestinationId(current => current === id ? null : id);
setSelected(false); setSelectedIncidentId(null);
}, []);

const finishIncidentTrip = useCallback(
async (incident: Incident) => {
if (!supabase || !isAdmin || !incident.trip_started_at) {
return;
}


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
    console.error(
      "Erro ao finalizar deslocamento do incidente:",
      error
    );
    finishedIncidentRef.current = null;
    setMessage(
      "Erro ao salvar a posição final do incidente."
    );
    return;
  }

  setIncidents(current =>
    current.map(item =>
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
    )
  );

  setIncidentProgress(0);
  setSelectedIncidentId(null);
  setMessage("Deslocamento do incidente concluído.");
},
[isAdmin]


);

// CONFIRMAÇÃO DA VIAGEM E ROLAGEM AUTOMÁTICA NO SERVIDOR
const confirmVanTrip = useCallback(
async (preview: RoutePreview) => {
if (!supabase || !isAdmin || movementStartingRef.current) {
return;
}


  movementStartingRef.current = true;

  const startedAt = Date.now();
  const durationMs = getVanTripDuration(
    preview.origin,
    preview.destination
  );

  const durationSeconds = Math.max(
    1,
    Math.round(preview.etaHours * 3600)
  );

  const tripId = crypto.randomUUID();

  try {
    const { data, error } = await supabase.rpc(
      "confirm_van_trip_with_fuel",
      {
        p_trip_id: tripId,
        p_duration_seconds: durationSeconds,
        p_origin_latitude: preview.origin[1],
        p_origin_longitude: preview.origin[0],
        p_destination_latitude: preview.destination[1],
        p_destination_longitude: preview.destination[0],
        p_duration_ms: durationMs,
        p_started_at: new Date(startedAt).toISOString()
      }
    );

    if (error) {
      const detail = error.message || "Erro desconhecido.";

      setMessage(
        detail.toLowerCase().includes("combustível")
          ? `NÃO FOI POSSÍVEL INICIAR A VIAGEM: ${detail}`
          : `Não foi possível confirmar a viagem: ${detail}`
      );

      return;
    }

    const tracking = Array.isArray(data)
      ? data[0]
      : data;

    if (
      tracking &&
      Number.isFinite(Number(tracking.remaining_fuel))
    ) {
      setFuelStatus(current => ({
        ...current,
        fuel_dice: Number(tracking.remaining_fuel)
      }));
    }

    // Busca a rolagem completa registrada no servidor.
    await loadFuelData();

    const nextTrip: Trip = {
      origin: preview.origin,
      destination: preview.destination,
      startedAt,
      durationMs,
      paused: false
    };

    finishedTripRef.current = null;
    tripRef.current = nextTrip;
    setTrip(nextTrip);
    setProgress(0);
    setVanPreview(null);
    setSelected(false);
    setSelectedIncidentId(null);

    setMessage(
      "Viagem confirmada. Rolagem de combustível registrada."
    );
  } catch (error) {
    const detail =
      error instanceof Error
        ? error.message
        : "Erro inesperado.";

    setMessage(
      `Não foi possível confirmar a viagem: ${detail}`
    );
  } finally {
    movementStartingRef.current = false;
  }
},
[isAdmin, loadFuelData]


);

const confirmIncidentTrip = useCallback(
async (preview: RoutePreview) => {
if (
!supabase ||
!isAdmin ||
!preview.incidentId ||
movementStartingRef.current
) {
return;
}


  const incident = incidents.find(
    item => item.id === preview.incidentId
  );

  if (!incident) return;

  movementStartingRef.current = true;

  const startedAt = Date.now();
  const durationMs = getTripDuration(
    preview.origin,
    preview.destination
  );

  const tripData = {
    incident_trip_active: true,
    trip_origin_latitude: preview.origin[1],
    trip_origin_longitude: preview.origin[0],
    trip_destination_latitude: preview.destination[1],
    trip_destination_longitude: preview.destination[0],
    trip_started_at: new Date(startedAt).toISOString(),
    trip_duration_ms: durationMs
  };

  const { error } = await supabase
    .from("incidents")
    .update(tripData)
    .eq("id", preview.incidentId);

  movementStartingRef.current = false;

  if (error) {
    setMessage(`Erro Supabase: ${error.message}`);
    return;
  }

  finishedIncidentRef.current = null;

  setIncidents(current =>
    current.map(item =>
      item.id === preview.incidentId
        ? { ...item, ...tripData }
        : item
    )
  );

  setIncidentPreview(null);
  setSelectedIncidentId(null);
  setSelected(false);
  setIncidentProgress(0);
  setMessage("Incidente em deslocamento.");
},
[isAdmin, incidents]


);

const createVanPreview = useCallback(
async (destination: [number, number]) => {
if (!supabase || !isAdmin || movementStartingRef.current) {
return;
}


  const origin = positionRef.current;

  const preview: RoutePreview = {
    origin,
    destination,
    etaHours: getVanNarrativeEtaHours(
      origin,
      destination,
      turboInstalled
    ),
    unit: "van"
  };

  const { error } = await supabase
    .from("operation_state")
    .update({
      van_trip_active: false,
      van_trip_origin_latitude: origin[1],
      van_trip_origin_longitude: origin[0],
      van_trip_destination_latitude: destination[1],
      van_trip_destination_longitude: destination[0],
      van_trip_started_at: null,
      van_trip_duration_ms: 0,
      van_fast_travel_active: false,
      van_fast_travel_empty_fuel_on_arrival: false
    })
    .eq("id", 1);

  if (error) {
    setMessage(
      `Não foi possível salvar a prévia: ${error.message}`
    );
    return;
  }

  setVanPreview(preview);

  setMessage(
    `Prévia da van: ${formatNarrativeEta(
      preview.etaHours
    )}. Clique novamente no mesmo estado para confirmar.`
  );
},
[isAdmin, turboInstalled]


);

const createIncidentPreview = useCallback(
async (
incidentId: string,
destination: [number, number]
) => {
if (!supabase || !isAdmin) return;


  const incident = incidents.find(
    item => item.id === incidentId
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

  const preview: RoutePreview = {
    origin,
    destination,
    etaHours: getNarrativeEtaHours(origin, destination),
    unit: "incident",
    incidentId
  };

  const { error } = await supabase
    .from("incidents")
    .update({
      incident_trip_active: false,
      trip_origin_latitude: origin[1],
      trip_origin_longitude: origin[0],
      trip_destination_latitude: destination[1],
      trip_destination_longitude: destination[0],
      trip_started_at: null,
      trip_duration_ms: null
    })
    .eq("id", incidentId);

  if (error) {
    setMessage(
      `Não foi possível salvar a prévia: ${error.message}`
    );
    return;
  }

  setIncidentPreview(preview);

  setMessage(
    `Prévia do incidente calculada: ${formatNarrativeEta(
      preview.etaHours
    )}. Somente a administração vê essa duração.`
  );
},
[isAdmin, incidents]


);

const pauseOrResume = useCallback(async () => {
if (!supabase || !isAdmin || !trip) return;


if (trip.paused) {
  const startedAt = Date.now();

  const { error } = await supabase
    .from("operation_state")
    .update({
      van_trip_started_at: new Date(startedAt).toISOString(),
      van_trip_origin_latitude: trip.origin[1],
      van_trip_origin_longitude: trip.origin[0],
      van_trip_duration_ms: trip.durationMs
    })
    .eq("id", 1);

  if (error) {
    setMessage(`Erro ao retomar viagem: ${error.message}`);
    return;
  }

  const resumed = {
    ...trip,
    startedAt,
    paused: false
  };

  tripRef.current = resumed;
  setTrip(resumed);
  setProgress(0);
  setMessage("Viagem retomada.");
  return;
}

const currentProgress = clamp(
  (Date.now() - trip.startedAt) / trip.durationMs,
  0,
  1
);

const point: [number, number] = [
  trip.origin[0] +
    (trip.destination[0] - trip.origin[0]) *
      currentProgress,
  trip.origin[1] +
    (trip.destination[1] - trip.origin[1]) *
      currentProgress
];

const remaining = Math.max(
  500,
  Math.round(trip.durationMs * (1 - currentProgress))
);

const { error } = await supabase
  .from("operation_state")
  .update({
    van_latitude: point[1],
    van_longitude: point[0],
    van_trip_started_at: null,
    van_trip_origin_latitude: point[1],
    van_trip_origin_longitude: point[0],
    van_trip_duration_ms: remaining
  })
  .eq("id", 1);

if (error) {
  setMessage(`Erro ao pausar viagem: ${error.message}`);
  return;
}

const pausedTrip: Trip = {
  ...trip,
  origin: point,
  startedAt: 0,
  durationMs: remaining,
  paused: true
};

tripRef.current = pausedTrip;
setTrip(pausedTrip);
setProgress(0);
positionRef.current = point;
setPosition(point);
setMessage("Viagem pausada.");


}, [isAdmin, trip]);

const pauseOrResumeIncident = useCallback(async () => {
if (!supabase || !isAdmin || !movingIncident) return;


const incident = movingIncident;

const origin: [number, number] = [
  incident.trip_origin_longitude!,
  incident.trip_origin_latitude!
];

const destination: [number, number] = [
  incident.trip_destination_longitude!,
  incident.trip_destination_latitude!
];

if (!incident.trip_started_at) {
  const startedAt = new Date().toISOString();

  const { error } = await supabase
    .from("incidents")
    .update({ trip_started_at: startedAt })
    .eq("id", incident.id);

  if (error) {
    setMessage(`Erro ao retomar incidente: ${error.message}`);
    return;
  }

  setIncidents(rows =>
    rows.map(item =>
      item.id === incident.id
        ? { ...item, trip_started_at: startedAt }
        : item
    )
  );

  setMessage("Deslocamento do incidente retomado.");
  return;
}

const startedAt = new Date(
  incident.trip_started_at
).getTime();

const duration = incident.trip_duration_ms ?? 5000;

const p = clamp(
  (Date.now() - startedAt) / duration,
  0,
  1
);

const point: [number, number] = [
  origin[0] + (destination[0] - origin[0]) * p,
  origin[1] + (destination[1] - origin[1]) * p
];

const remaining = Math.max(
  500,
  Math.round(duration * (1 - p))
);

const { error } = await supabase
  .from("incidents")
  .update({
    latitude: point[1],
    longitude: point[0],
    trip_origin_latitude: point[1],
    trip_origin_longitude: point[0],
    trip_started_at: null,
    trip_duration_ms: remaining
  })
  .eq("id", incident.id);

if (error) {
  setMessage(`Erro ao pausar incidente: ${error.message}`);
  return;
}

setIncidents(rows =>
  rows.map(item =>
    item.id === incident.id
      ? {
          ...item,
          latitude: point[1],
          longitude: point[0],
          trip_origin_latitude: point[1],
          trip_origin_longitude: point[0],
          trip_started_at: null,
          trip_duration_ms: remaining
        }
      : item
  )
);

setIncidentProgress(0);
setMessage("Deslocamento do incidente pausado.");


}, [isAdmin, movingIncident]);

const cancelTravel = useCallback(async () => {
if (!supabase || !isAdmin) return;


if (trip) {
  const p = trip.paused
    ? 0
    : clamp(
        (Date.now() - trip.startedAt) / trip.durationMs,
        0,
        1
      );

  const current: [number, number] = [
    trip.origin[0] +
      (trip.destination[0] - trip.origin[0]) * p,
    trip.origin[1] +
      (trip.destination[1] - trip.origin[1]) * p
  ];

  const nearest =
    getDistanceKm(current, trip.origin) <=
    getDistanceKm(current, trip.destination)
      ? trip.origin
      : trip.destination;

  const { error } = await supabase
    .from("operation_state")
    .update({
      van_latitude: nearest[1],
      van_longitude: nearest[0],
      van_trip_active: false,
      van_trip_origin_latitude: null,
      van_trip_origin_longitude: null,
      van_trip_destination_latitude: null,
      van_trip_destination_longitude: null,
      van_trip_started_at: null,
      van_trip_duration_ms: 0,
      van_fast_travel_active: false,
      van_fast_travel_empty_fuel_on_arrival: false
    })
    .eq("id", 1);

  if (error) {
    setMessage(`Erro ao cancelar: ${error.message}`);
    return;
  }

  positionRef.current = nearest;
  setPosition(nearest);
  tripRef.current = null;
  setTrip(null);
  setProgress(0);

  setMessage(
    "Viagem cancelada. Unidade posicionada no ponto mais próximo da rota."
  );

  return;
}

if (movingIncident) {
  const incident = movingIncident;

  const origin: [number, number] = [
    incident.trip_origin_longitude!,
    incident.trip_origin_latitude!
  ];

  const destination: [number, number] = [
    incident.trip_destination_longitude!,
    incident.trip_destination_latitude!
  ];

  const started = incident.trip_started_at
    ? new Date(incident.trip_started_at).getTime()
    : 0;

  const p = incident.trip_started_at
    ? clamp(
        (Date.now() - started) /
          (incident.trip_duration_ms ?? 5000),
        0,
        1
      )
    : 0;

  const current: [number, number] = [
    origin[0] + (destination[0] - origin[0]) * p,
    origin[1] + (destination[1] - origin[1]) * p
  ];

  const nearest =
    getDistanceKm(current, origin) <=
    getDistanceKm(current, destination)
      ? origin
      : destination;

  const { error } = await supabase
    .from("incidents")
    .update({
      latitude: nearest[1],
      longitude: nearest[0],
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
    setMessage(
      `Erro ao cancelar deslocamento: ${error.message}`
    );
    return;
  }

  setIncidents(currentRows =>
    currentRows.map(item =>
      item.id === incident.id
        ? {
            ...item,
            latitude: nearest[1],
            longitude: nearest[0],
            incident_trip_active: false,
            trip_origin_latitude: null,
            trip_origin_longitude: null,
            trip_destination_latitude: null,
            trip_destination_longitude: null,
            trip_started_at: null,
            trip_duration_ms: null
          }
        : item
    )
  );

  setIncidentProgress(0);

  setMessage(
    "Deslocamento do incidente cancelado no ponto mais próximo da rota."
  );
}


}, [isAdmin, trip, movingIncident]);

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

const selectIncident = useCallback(
(id: string) => {
if (!isAdmin || anyMovement) return;


  setSelectedIncidentId(current =>
    current === id ? null : id
  );

  setSelected(false);

  setMessage(
    selectedIncidentId === id
      ? "Incidente desmarcado."
      : "Incidente selecionado. Escolha um estado como destino."
  );
},
[isAdmin, anyMovement, selectedIncidentId]


);

const selectDestination = useCallback(
(geography: any) => {
if (!isAdmin || !supabase || anyMovement) return;
if (registeringFastDestination) {
const name = newFastDestinationName.trim();
const centroid = geoCentroid(geography) as [number, number];
const stateName = String(geography.properties?.name ?? "Estado");
if (!name) { setMessage("Digite o nome do destino."); return; }
void (async () => {
const { data: userData } = await supabase.auth.getUser();
const { error } = await supabase.from("fast_travel_destinations").insert({ name, state_name: stateName, longitude: centroid[0], latitude: centroid[1], active: true, created_by: userData.user?.id ?? null });
if (error) { setMessage(`Erro ao cadastrar destino: ${error.message}`); return; }
setNewFastDestinationName(""); setRegisteringFastDestination(false); setMessage(`Destino cadastrado em ${stateName}.`); await refreshFastTravelData();
})();
return;
}
if (!selected && !selectedIncidentId) return;


  const centroid = geoCentroid(geography) as [
    number,
    number
  ];

  if (
    !centroid ||
    !Number.isFinite(centroid[0]) ||
    !Number.isFinite(centroid[1])
  ) {
    return;
  }

  if (selectedIncidentId) {
    if (
      incidentPreview?.incidentId === selectedIncidentId &&
      getDistanceKm(
        incidentPreview.destination,
        centroid
      ) < 1
    ) {
      void confirmIncidentTrip(incidentPreview);
    } else {
      void createIncidentPreview(
        selectedIncidentId,
        centroid
      );
    }
  } else if (selected) {
    if (
      vanPreview &&
      getDistanceKm(vanPreview.destination, centroid) < 1
    ) {
      void confirmVanTrip(vanPreview);
    } else {
      void createVanPreview(centroid);
    }
  }
},
[
  isAdmin,
  anyMovement,
  selected,
  selectedIncidentId,
  vanPreview,
  incidentPreview,
  confirmIncidentTrip,
  confirmVanTrip,
  createIncidentPreview,
createVanPreview,
registeringFastDestination,
newFastDestinationName,
refreshFastTravelData
]


);

const changeRegion = useCallback(
async (region: "usa" | "prague") => {
if (!isAdmin || !supabase || anyMovement) return;


  const { error } = await supabase
    .from("operation_state")
    .update({ map_region: region })
    .eq("id", 1);

  if (error) {
    console.error(
      "Erro ao alterar região do mapa:",
      error
    );

    setMessage(
      `Não foi possível alterar o mapa: ${error.message}`
    );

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
},
[isAdmin, anyMovement]


);

// ATUALIZA A PRÉVIA QUANDO O TURBO É INSTALADO OU REMOVIDO.
useEffect(() => {
setVanPreview(current => {
if (!current) return current;


  return {
    ...current,
    etaHours: getVanNarrativeEtaHours(
      current.origin,
      current.destination,
      turboInstalled
    )
  };
});


}, [turboInstalled]);

// CARREGAMENTO INICIAL E REALTIME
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
  const { data: sessionData } =
    await client.auth.getSession();

  if (!active) return;

  let admin = false;

  if (sessionData.session) {
    const { data: role } =
      await client.rpc("current_user_role");

    admin = role === "admin";

    if (active) {
      isAdminRef.current = admin;
      setIsAdmin(admin);
    }
  }

  const [
    { data: state, error: stateError },
    { data: incidentRows, error: incidentsError },
    { data: turboUpgrade, error: turboError }
  ] = await Promise.all([
    client
      .from("operation_state")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),

    client
      .from("incidents")
      .select("*"),

    client
      .from("van_upgrades")
      .select("quantity")
      .eq("upgrade_code", "turbo")
      .maybeSingle()
  ]);

  if (!active) return;

  if (turboError) {
    console.error(
      "Erro ao carregar estado do Turbo:",
      turboError
    );
  }

  const isTurboInstalled =
    Number(turboUpgrade?.quantity ?? 0) > 0;

  turboInstalledRef.current = isTurboInstalled;
  setTurboInstalled(isTurboInstalled);

  if (stateError) {
    console.error(
      "Erro ao carregar estado do mapa:",
      stateError
    );
  }

  if (incidentsError) {
    console.error(
      "Erro ao carregar incidentes:",
      incidentsError
    );
  }

  if (state) {
    applyOperationState(state as OperationState);
  }

  let rows = (incidentRows ?? []) as Incident[];

  setIncidents(rows);

  const pendingIncidentRoute = rows.find(
    item =>
      !item.incident_trip_active &&
      item.trip_origin_latitude !== null &&
      item.trip_origin_longitude !== null &&
      item.trip_destination_latitude !== null &&
      item.trip_destination_longitude !== null
  );

  setIncidentPreview(
    pendingIncidentRoute
      ? {
          origin: [
            pendingIncidentRoute.trip_origin_longitude!,
            pendingIncidentRoute.trip_origin_latitude!
          ],
          destination: [
            pendingIncidentRoute.trip_destination_longitude!,
            pendingIncidentRoute.trip_destination_latitude!
          ],
          etaHours: getNarrativeEtaHours(
            [
              pendingIncidentRoute.trip_origin_longitude!,
              pendingIncidentRoute.trip_origin_latitude!
            ],
            [
              pendingIncidentRoute.trip_destination_longitude!,
              pendingIncidentRoute.trip_destination_latitude!
            ]
          ),
          unit: "incident",
          incidentId: pendingIncidentRoute.id
        }
      : null
  );

  setLoading(false);

  // Todos os usuários autenticados precisam carregar os destinos;
  // apenas o painel de combustível permanece restrito à administração.
  await refreshFastTravelData();
  if (!active) return;

  if (admin) {
    // Carrega o tanque e a última rolagem.
    await loadFuelData();
    if (!active) return;

    const unpositioned = rows.filter(
      item =>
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
          applyOperationState(
            payload.new as OperationState
          );
        }
      }
    )

    // Sincroniza alterações no tanque.
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "van_state",
        filter: "id=eq.1"
      },
      payload => {
        if (!active || !isAdminRef.current) return;

        const next = payload.new as VanFuelStatus;

        setFuelStatus({
          fuel_dice: Number(next.fuel_dice) || 0,
          fuel_dice_max:
            Number(next.fuel_dice_max) || 10
        });
      }
    )

    // SINCRONIZA INSTALAÇÃO E REMOÇÃO DO TURBO.
    // Consulta novamente o estado atual para funcionar
    // tanto em alterações quanto em exclusões de registros.
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "van_upgrades"
      },
      async () => {
        if (!active) return;

        const { data, error } = await client
          .from("van_upgrades")
          .select("quantity")
          .eq("upgrade_code", "turbo")
          .maybeSingle();

        if (!active) return;

        if (error) {
          console.error(
            "Erro ao sincronizar Turbo:",
            error
          );
          return;
        }

        const installed =
          Number(data?.quantity ?? 0) > 0;

        turboInstalledRef.current = installed;
        setTurboInstalled(installed);
      }
    )

     .on("postgres_changes", { event: "*", schema: "public", table: "fast_travel_destinations" }, () => { if (active) void refreshFastTravelData(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "fast_travel_requests" }, () => { if (active) void refreshFastTravelData(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "incidents" },
      payload => {
        if (!active) return;

        if (payload.eventType === "DELETE") {
          const oldRow = payload.old as {
            id?: string;
          };

          setIncidents(current =>
            current.filter(item => item.id !== oldRow.id)
          );

          return;
        }

        const next = payload.new as Incident;

        if (
          next.incident_trip_active &&
          !next.trip_started_at
        ) {
          setIncidentProgress(0);
        }

        if (
          !next.incident_trip_active &&
          next.trip_origin_latitude !== null &&
          next.trip_origin_longitude !== null &&
          next.trip_destination_latitude !== null &&
          next.trip_destination_longitude !== null
        ) {
          const origin: [number, number] = [
            next.trip_origin_longitude,
            next.trip_origin_latitude
          ];

          const destination: [number, number] = [
            next.trip_destination_longitude,
            next.trip_destination_latitude
          ];

          setIncidentPreview({
            origin,
            destination,
            etaHours: getNarrativeEtaHours(
              origin,
              destination
            ),
            unit: "incident",
            incidentId: next.id
          });
        } else if (
          next.incident_trip_active ||
          (next.trip_origin_latitude === null &&
            next.trip_destination_latitude === null)
        ) {
          setIncidentPreview(current =>
            current?.incidentId === next.id
              ? null
              : current
          );
        }

        setIncidents(current => {
          const exists = current.some(
            item => item.id === next.id
          );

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


}, [applyOperationState, loadFuelData, refreshFastTravelData]);

// ATUALIZAÇÃO VISUAL DOS DESLOCAMENTOS
useEffect(() => {
if (!trip && !movingIncident) return;


const timer = window.setInterval(() => {
  if (trip && !trip.paused) {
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

  if (
    movingIncident &&
    movingIncident.trip_started_at
  ) {
    const startedAt = new Date(
      movingIncident.trip_started_at
    ).getTime();

    const duration =
      movingIncident.trip_duration_ms ?? 5000;

    const nextProgress = clamp(
      (Date.now() - startedAt) / duration,
      0,
      1
    );

    setIncidentProgress(nextProgress);

    if (nextProgress >= 1 && isAdmin) {
      void finishIncidentTrip(movingIncident);
    }
  } else if (movingIncident) {
    setIncidentProgress(0);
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
style={{
width: "100%",
color: "#e7d7ad"
}}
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

    {isAdmin && mapRegion === "usa" && (
      <button
        type="button"
        className="map-mobile-van-action"
        onClick={selectVan}
        disabled={anyMovement}
        aria-pressed={selected}
        style={toolbarButton(selected)}
      >
        {selected
          ? "VAN SELECIONADA"
          : "SELECIONAR VAN"}
      </button>
    )}

    {isAdmin && (
      <div
        className="map-region-actions"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8
        }}
      >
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

  {/* PAINEL DE ATALHOS RÁPIDOS */}
{mapRegion === "usa" && <div className="map-fast-travel-panel" style={{ margin: "10px 0 14px", padding: 14, background: "#17191a", border: "1px solid #655b45", color: "#e7d7ad", display: "flex", flexDirection: "column", gap: 10 }}>
<strong style={{ fontSize: 12, letterSpacing: 1.5, color: "#d4bd80" }}>ATALHOS</strong>
<div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{fastTravelDestinations.map(destination => <button key={destination.id} type="button" onClick={() => selectFastDestination(destination.id)} style={toolbarButton(selectedFastDestinationId === destination.id)}>{destination.name} · {destination.state_name}</button>)}</div>
{selectedFastDestinationId && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{isAdmin ? <button type="button" disabled={anyMovement} onClick={() => void startFastTravel(selectedFastDestinationId)} style={toolbarButton(false)}>INICIAR ATALHO</button> : <button type="button" disabled={anyMovement} onClick={() => void requestFastTravel(selectedFastDestinationId)} style={toolbarButton(false)}>SOLICITAR ATALHO</button>}</div>}
{isAdmin && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><input value={newFastDestinationName} onChange={event => setNewFastDestinationName(event.target.value)} placeholder="Nome do destino" disabled={registeringFastDestination} /><button type="button" disabled={!newFastDestinationName.trim() || anyMovement} onClick={() => { setRegisteringFastDestination(true); setMessage("Clique no estado no mapa para cadastrar o destino."); }} style={toolbarButton(registeringFastDestination)}>{registeringFastDestination ? "SELECIONE O ESTADO NO MAPA" : "CADASTRAR DESTINO"}</button>{registeringFastDestination && <button type="button" onClick={() => setRegisteringFastDestination(false)} style={toolbarButton(false)}>CANCELAR</button>}</div>}
{isAdmin && fastTravelRequests.filter(item => item.status === "pending").map(request => <div key={request.id} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><span>{request.destination?.name ?? "Destino solicitado"}</span><button type="button" disabled={anyMovement} onClick={() => void startFastTravel(request.destination_id, request.id)} style={toolbarButton(false)}>APROVAR E INICIAR</button><button type="button" onClick={() => void rejectFastTravelRequest(request.id)} style={toolbarButton(false)}>REJEITAR</button></div>)}
</div>}
{/* PAINEL ADMINISTRATIVO DE COMBUSTÍVEL */}
  {isAdmin && mapRegion === "usa" && (
    <div
      className="map-fuel-admin-panel"
      role="status"
      aria-label="Controle de combustível da Van"
      style={{
        margin: "10px 0 14px",
        padding: 14,
        background: "#17191a",
        border: "1px solid #655b45",
        color: "#e7d7ad",
        display: "flex",
        flexDirection: "column",
        gap: 12
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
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
          RESERVA DE COMBUSTÍVEL
        </span>

        <span
          style={{
            color:
              fuelStatus.fuel_dice <= 2
                ? "#e05b50"
                : "#b8a77e",
            fontSize: 10,
            letterSpacing: 1,
            fontWeight: "bold"
          }}
        >
          {fuelLoading
            ? "ATUALIZANDO..."
            : "SISTEMA OPERACIONAL"}
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 6
        }}
      >
        <strong
          style={{
            fontSize: 34,
            lineHeight: 1,
            fontVariantNumeric: "tabular-nums",
            color:
              fuelStatus.fuel_dice <= 2
                ? "#e05b50"
                : "#e8d6aa"
          }}
        >
          {fuelStatus.fuel_dice}d6
        </strong>

        <span style={{ color: "#92918a", fontSize: 13 }}>
          / {fuelStatus.fuel_dice_max}d6 disponíveis
        </span>
      </div>

      <div
        style={{
          display: "flex",
          gap: 4,
          flexWrap: "wrap"
        }}
      >
        {Array.from(
          { length: fuelStatus.fuel_dice_max },
          (_, index) => (
            <div
              key={index}
              title={
                index < fuelStatus.fuel_dice
                  ? "Dado disponível"
                  : "Dado perdido"
              }
              style={{
                width: 25,
                height: 25,
                borderRadius: 4,
                border: "1px solid #76694d",
                background:
                  index < fuelStatus.fuel_dice
                    ? "#9b8249"
                    : "#292b2b",
                opacity:
                  index < fuelStatus.fuel_dice
                    ? 1
                    : 0.45,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                color:
                  index < fuelStatus.fuel_dice
                    ? "#17191a"
                    : "#777",
                fontSize: 11,
                fontWeight: "bold"
              }}
            >
              {index + 1}
            </div>
          )
        )}
      </div>

      <div
        style={{
          borderTop: "1px solid #37393a",
          paddingTop: 10
        }}
      >
        <strong
          style={{
            display: "block",
            color: "#b8a77e",
            fontSize: 10,
            letterSpacing: 1.2,
            marginBottom: 8
          }}
        >
          ÚLTIMA ROLAGEM REGISTRADA
        </strong>

        {!fuelLastRoll ? (
          <span
            style={{
              color: "#92918a",
              fontSize: 12
            }}
          >
            Nenhuma rolagem nova registrada.
          </span>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 9
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6
              }}
            >
              {fuelLastRoll.roll_results.map(
                (result, index) => (
                  <div
                    key={`${fuelLastRoll.trip_id}-${index}`}
                    style={{
                      width: 29,
                      height: 29,
                      borderRadius: 5,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: "bold",
                      fontSize: 13,
                      background:
                        result === 1
                          ? "#762c29"
                          : "#343a31",
                      color:
                        result === 1
                          ? "#ffd1c8"
                          : "#c8e0ae",
                      border: `1px solid ${
                        result === 1
                          ? "#b94c45"
                          : "#667b50"
                      }`
                    }}
                    title={
                      result === 1
                        ? "Dado perdido"
                        : "Dado mantido"
                    }
                  >
                    {result}
                  </div>
                )
              )}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(110px, 1fr))",
                gap: 8
              }}
            >
              <div>
                <span
                  style={{
                    color: "#92918a",
                    fontSize: 10
                  }}
                >
                  COMBUSTÍVEL ANTES
                </span>

                <strong
                  style={{
                    display: "block",
                    fontSize: 15
                  }}
                >
                  {fuelLastRoll.fuel_before}d6
                </strong>
              </div>

              <div>
                <span
                  style={{
                    color: "#e05b50",
                    fontSize: 10
                  }}
                >
                  DADOS PERDIDOS
                </span>

                <strong
                  style={{
                    display: "block",
                    fontSize: 15,
                    color: "#e05b50"
                  }}
                >
                  {fuelLastRoll.dice_lost}
                </strong>
              </div>

              <div>
                <span
                  style={{
                    color: "#a8c58c",
                    fontSize: 10
                  }}
                >
                  DADOS MANTIDOS
                </span>

                <strong
                  style={{
                    display: "block",
                    fontSize: 15,
                    color: "#a8c58c"
                  }}
                >
                  {fuelLastRoll.dice_kept}
                </strong>
              </div>

              <div>
                <span
                  style={{
                    color: "#92918a",
                    fontSize: 10
                  }}
                >
                  COMBUSTÍVEL DEPOIS
                </span>

                <strong
                  style={{
                    display: "block",
                    fontSize: 15
                  }}
                >
                  {fuelLastRoll.fuel_after}d6
                </strong>
              </div>
            </div>

            <span
              style={{
                color: "#777",
                fontSize: 10
              }}
            >
              Registro:{" "}
              {new Date(
                fuelLastRoll.rolled_at
              ).toLocaleString("pt-BR")}
            </span>
          </div>
        )}
      </div>
    </div>
  )}

  {/* CONTADOR GLOBAL DE VÍTIMAS */}
  <div
    style={{
      margin: "10px 0 14px",
      padding: "13px 16px",
      background: "#17191a",
      border: `1px solid ${
        victimsLimitReached ? "#a71919" : "#514a3c"
      }`,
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
          color: victimsLimitReached
            ? "#e05b50"
            : "#b8a77e",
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
          color: victimsLimitReached
            ? "#e04438"
            : "#e8d6aa",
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
          background: victimsLimitReached
            ? "#e04438"
            : "#a71919",
          transition: "width .3s ease"
        }}
      />
    </div>

    <span
      style={{
        color: victimsLimitReached
          ? "#e05b50"
          : "#92918a",
        fontSize: 10,
        letterSpacing: 0.5
      }}
    >
      {victimsLimitReached
        ? `${(
            totalVictims - 100
          ).toLocaleString("pt-BR")} vítima(s) acima do limite estabelecido pela AUSC.`
        : `${(
            100 - totalVictims
          ).toLocaleString("pt-BR")} vítima(s) até o limite operacional.`}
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
          vanPreview={vanPreview}
          incidentPreview={incidentPreview}
          vanTimeRemaining={
            trip
              ? formatRemainingNarrativeEta(
                  trip.fastTravel
                    ? getFastTravelEtaHours(
                        [
                          trip.origin[0] +
                            (trip.destination[0] - trip.origin[0]) *
                              (trip.paused ? 0 : progress),
                          trip.origin[1] +
                            (trip.destination[1] - trip.origin[1]) *
                              (trip.paused ? 0 : progress)
                        ],
                        trip.destination,
                        turboInstalled
                      )
                    : getVanNarrativeEtaHours(
                        [
                          trip.origin[0] +
                            (trip.destination[0] - trip.origin[0]) *
                              (trip.paused ? 0 : progress),
                          trip.origin[1] +
                            (trip.destination[1] - trip.origin[1]) *
                              (trip.paused ? 0 : progress)
                        ],
                        trip.destination,
                        turboInstalled
                      )
                )
              : "—"
          }
          onPauseResumeVan={() => void pauseOrResume()}
          onCancelVan={() => void cancelTravel()}
destinations={fastTravelDestinations}
selectedFastDestinationId={selectedFastDestinationId}
onSelectFastDestination={selectFastDestination}
/>
      </ComposableMap>
    </div>
  )}

  {mapRegion === "usa" && vanPreview && !trip && (
    <div
      style={{
        marginTop: 10,
        padding: 12,
        background: "#1c1d1c",
        border: "1px dashed #b69b55",
        color: "#e7d7ad",
        fontSize: 12
      }}
    >
      <strong>TRAJETO SIMULADO DA VAN</strong>
      

      Tempo estimado:{" "}
      {formatNarrativeEta(vanPreview.etaHours)}.
      A van ainda não iniciou o deslocamento.
    </div>
  )}

  {isAdmin &&
    mapRegion === "usa" &&
    movingIncident && (
      <div
        style={{
          marginTop: 8,
          padding: 12,
          background: "#1c1d1c",
          border: "1px solid #8b3934",
          color: "#e7d7ad",
          fontSize: 12
        }}
      >
        <strong>INCIDENTE EM DESLOCAMENTO</strong>
        

        Tempo narrativo estimado (somente administração):{" "}
        {formatNarrativeEta(
          getNarrativeEtaHours(
            [
              movingIncident.trip_origin_longitude!,
              movingIncident.trip_origin_latitude!
            ],
            [
              movingIncident.trip_destination_longitude!,
              movingIncident.trip_destination_latitude!
            ]
          )
        )}
        .
        {!movingIncident.trip_started_at
          ? " Deslocamento pausado."
          : ""}
      </div>
    )}

  {isAdmin &&
    mapRegion === "usa" &&
    incidentPreview &&
    !movingIncident && (
      <div
        style={{
          marginTop: 8,
          padding: 12,
          background: "#1c1d1c",
          border: "1px dashed #a71919",
          color: "#e7d7ad",
          fontSize: 12
        }}
      >
        <strong>TRAJETO SIMULADO DO INCIDENTE</strong>
        

        Tempo estimado (visível somente à administração):{" "}
        {formatNarrativeEta(incidentPreview.etaHours)}.
      </div>
    )}

  {isAdmin &&
    mapRegion === "usa" &&
    movingIncident && (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginTop: 10
        }}
      >
        <button
          type="button"
          onClick={() => void pauseOrResumeIncident()}
          style={toolbarButton(false)}
        >
          {movingIncident.trip_started_at
            ? "PAUSAR INCIDENTE"
            : "RETOMAR INCIDENTE"}
        </button>

        <button
          type="button"
          onClick={() => void cancelTravel()}
          style={toolbarButton(false)}
        >
          CANCELAR DESLOCAMENTO DO INCIDENTE
        </button>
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
          ? incidentPreview
            ? "PRÉVIA DO INCIDENTE — clique novamente no mesmo estado para confirmar."
            : "INCIDENTE SELECIONADO — toque em um estado para simular o destino."
          : selected
            ? vanPreview
              ? "PRÉVIA DA VAN — clique novamente no mesmo estado para confirmar."
              : "VAN SELECIONADA — toque em um estado para simular o destino."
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
