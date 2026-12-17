
"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";

import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
  useMapContext
} from "react-simple-maps";

import { supabase } from "@/lib/supabase";

const GEO_URL =
  "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

const INITIAL_POSITION: [number, number] = [-98.35, 39.5];

// Camada geográfica separada para evitar redesenhar os estados
// sempre que a van se movimentar.
const GeographyLayer = memo(function GeographyLayer() {
  return (
    <Geographies geography={GEO_URL}>
      {({ geographies }: { geographies: any[] }) =>
        geographies.map((geo: any) => (
          <Geography
            key={geo.rsmKey}
            geography={geo}
            style={{
              default: {
                fill: "#e5d39f",
                stroke: "#927f57",
                outline: "none"
              },
              hover: {
                fill: "#eadcaf",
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

type MapContentsProps = {
  position: [number, number];
  isAdmin: boolean;
  onPositionChange: (position: [number, number]) => void;
  onDragEnd: () => void;
};

function MapContents({
  position,
  isAdmin,
  onPositionChange,
  onDragEnd
}: MapContentsProps) {
  const { projection } = useMapContext();
  const dragging = useRef(false);

  function handlePointerMove(
    event: React.PointerEvent<SVGGElement>
  ) {
    if (!dragging.current) return;

    const svg = event.currentTarget.ownerSVGElement;

    if (!svg || !projection.invert) return;

    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;

    const matrix = svg.getScreenCTM();

    if (!matrix) return;

    const svgPoint = point.matrixTransform(matrix.inverse());

    const coordinates = projection.invert([
      svgPoint.x,
      svgPoint.y
    ]);

    if (!coordinates) return;

    const [longitude, latitude] = coordinates;

    if (
      longitude < -180 ||
      longitude > 180 ||
      latitude < -90 ||
      latitude > 90
    ) {
      return;
    }

    onPositionChange([longitude, latitude]);
  }

  function handlePointerUp() {
    if (!dragging.current) return;

    dragging.current = false;
    onDragEnd();
  }

  return (
    <g
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <GeographyLayer />

      <Marker
        coordinates={position}
        style={{
          cursor: isAdmin ? "grab" : "default",
          touchAction: "none"
        }}
        onPointerDown={(event: React.PointerEvent<SVGGElement>) => {
          if (!isAdmin) return;

          event.preventDefault();
          event.stopPropagation();

          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
      >
        <image
          href="/file_000000007118820e9eb1912e2402efc3.png"
          x="-35"
          y="-20"
          width="70"
          height="40"
          preserveAspectRatio="xMidYMid meet"
          style={{
            pointerEvents: "all",
            touchAction: "none",
            userSelect: "none",
            cursor: isAdmin ? "grab" : "default"
          }}
          onPointerDown={(event) => {
            if (!isAdmin) return;

            event.preventDefault();
            event.stopPropagation();

            dragging.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onTouchStart={(event) => {
            if (!isAdmin) return;

            event.preventDefault();
            dragging.current = true;
          }}
        />
      </Marker>
    </g>
  );
}

export function MapCanvas() {
  const [position, setPosition] =
    useState<[number, number]>(INITIAL_POSITION);

  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const positionRef = useRef<[number, number]>(INITIAL_POSITION);
  const frameRef = useRef<number | null>(null);

  const savePosition = useCallback(async () => {
    if (!supabase || !isAdmin) return;

    const [longitude, latitude] = positionRef.current;

    const { error } = await supabase
      .from("operation_state")
      .update({
        van_latitude: latitude,
        van_longitude: longitude
      })
      .eq("id", 1);

    if (error) {
      console.error("Erro ao salvar posição da van:", error);
    }
  }, [isAdmin]);

  // Atualiza a posição no máximo uma vez por quadro.
  const changePosition = useCallback(
    (newPosition: [number, number]) => {
      positionRef.current = newPosition;

      if (frameRef.current !== null) return;

      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        setPosition(positionRef.current);
      });
    },
    []
  );

  // Limpa uma atualização pendente ao desmontar o componente.
  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    async function initialize() {
      const { data: userData } = await supabase!.auth.getUser();
      const user = userData.user;

      if (!user || !active) {
        setLoading(false);
        return;
      }

      const { data: role, error: roleError } =
        await supabase!.rpc("current_user_role");

      console.log("FUNÇÃO NO MAPA:", role);
      console.log("ERRO DA FUNÇÃO:", roleError);

      if (!active) return;

      const admin = !roleError && role === "admin";
      setIsAdmin(admin);

      const { data: state, error } = await supabase!
        .from("operation_state")
        .select("van_latitude, van_longitude")
        .eq("id", 1)
        .single();

      if (active && !error && state) {
        if (
          state.van_longitude !== null &&
          state.van_latitude !== null
        ) {
          const savedPosition: [number, number] = [
            state.van_longitude,
            state.van_latitude
          ];

          positionRef.current = savedPosition;
          setPosition(savedPosition);
        }
      }

      if (active) {
        setLoading(false);
      }
    }

    initialize();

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
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase!.removeChannel(channel);
    };
  }, []);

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

      <p style={{ color: "#aaa", fontSize: "13px" }}>
        {loading
          ? "Carregando mapa..."
          : isAdmin
          ? "Você pode movimentar a van."
          : "Visualização operacional."}
      </p>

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
          isAdmin={isAdmin}
          onPositionChange={changePosition}
          onDragEnd={savePosition}
        />
      </ComposableMap>
    </section>
  );
}
