
"use client";

import {
  ComposableMap,
  Geographies,
  Geography,
  Marker
} from "react-simple-maps";

const GEO_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

export function MapCanvas() {
  return (
    <section style={{
      background: "#101112",
      padding: "20px",
      minHeight: "600px",
      color: "white"
    }}>
      <h1>MAPA OPERACIONAL</h1>

      <ComposableMap
        projection="geoAlbersUsa"
        width={900}
        height={600}
        style={{ width: "100%", height: "auto" }}
      >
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

        <Marker coordinates={[-98.35, 39.5]}>
          <image
            href="/file_000000007118820e9eb1912e2402efc3.png"
            x="-35"
            y="-20"
            width="70"
            height="40"
            preserveAspectRatio="xMidYMid meet"
          />
        </Marker>

      </ComposableMap>
    </section>
  );
}
