
"use client";

import {
  ComposableMap,
  Geographies,
  Geography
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
      <h1>TESTE DO MAPA</h1>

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
      </ComposableMap>
    </section>
  );
}
