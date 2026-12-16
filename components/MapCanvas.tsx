"use client";
import { useEffect, useMemo, useState } from "react";
import { ComposableMap, Geographies, Geography, Marker, ZoomableGroup } from "react-simple-maps";
import { supabase } from "@/lib/supabase";
import { geoCentroid } from "d3-geo";

const GEO_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json?test=1";
type Incident = { id: string; code: string; name: string; latitude: number; longitude: number; photo_url: string | null; status: string };
const stateLabels: Record<string,string> = {
  "Alabama":"ALABAMA","Alaska":"ALASKA","Arizona":"ARIZONA","Arkansas":"ARKANSAS","California":"CALIFÓRNIA",
  "Colorado":"COLORADO","Connecticut":"CONNECTICUT","Delaware":"DELAWARE","Florida":"FLÓRIDA","Georgia":"GEÓRGIA",
  "Hawaii":"HAWAÍ","Idaho":"IDAHO","Illinois":"ILLINOIS","Indiana":"INDIANA","Iowa":"IOWA","Kansas":"KANSAS",
  "Kentucky":"KENTUCKY","Louisiana":"LUISIANA","Maine":"MAINE","Maryland":"MARYLAND","Massachusetts":"MASSACHUSETTS",
  "Michigan":"MICHIGAN","Minnesota":"MINNESOTA","Mississippi":"MISSISSIPPI","Missouri":"MISSOURI","Montana":"MONTANA",
  "Nebraska":"NEBRASKA","Nevada":"NEVADA","New Hampshire":"NEW HAMPSHIRE","New Jersey":"NEW JERSEY",
  "New Mexico":"MÉXICO","New York":"NEW YORK","North Carolina":"NORTH CAROLINA","North Dakota":"NORTH DAKOTA",
  "Ohio":"OHIO","Oklahoma":"OKLAHOMA","Oregon":"OREGON","Pennsylvania":"PENNSYLVANIA","Rhode Island":"RHODE ISLAND",
  "South Carolina":"SOUTH CAROLINA","South Dakota":"SOUTH DAKOTA","Tennessee":"TENNESSEE","Texas":"TEXAS",
  "Utah":"UTAH","Vermont":"VERMONT","Virginia":"VIRGÍNIA","Washington":"WASHINGTON","West Virginia":"WEST VIRGINIA",
  "Wisconsin":"WISCONSIN","Wyoming":"WYOMING"
};
const initialIncidents: Incident[] = [
  {id:"incident-01",code:"INC-01",name:"INCIDENTE 01",latitude:39.5,longitude:-98.35,photo_url:null,status:"RASTREAMENTO"},
  {id:"incident-02",code:"INC-02",name:"INCIDENTE 02",latitude:39.5,longitude:-98.35,photo_url:null,status:"RASTREAMENTO"},
  {id:"incident-03",code:"INC-03",name:"INCIDENTE 03",latitude:39.5,longitude:-98.35,photo_url:null,status:"RASTREAMENTO"}
];

export function MapCanvas() {
  const [incidents,setIncidents] = useState<Incident[]>(initialIncidents);
  const [selected,setSelected] = useState<string|null>(null);
  const [admin,setAdmin] = useState(false);
  const [dragId,setDragId] = useState<string|null>(null);
  const [zoom,setZoom] = useState(1);
  const [fatalities,setFatalities] = useState({current:0,maximum:100});

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.from("profiles").select("role").single().then(({data}) => setAdmin(data?.role === "admin"));
    client.from("incidents").select("*").eq("on_us_map",true).then(({data}) => { if(data?.length) setIncidents(data as Incident[]); });
    client.from("operation_state").select("current_deaths,maximum_deaths").eq("id",1).single().then(({data}) => {
      if(data) setFatalities({current:data.current_deaths,maximum:data.maximum_deaths});
    });
    const channel = client.channel("ausc-map-live")
      .on("postgres_changes",{event:"*",schema:"public",table:"incidents"},payload => {
        if(payload.eventType === "UPDATE") setIncidents(old => old.map(i => i.id === (payload.new as Incident).id ? payload.new as Incident : i));
      })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"operation_state"},payload => {
        const d = payload.new as {current_deaths:number;maximum_deaths:number};
        setFatalities({current:d.current_deaths,maximum:d.maximum_deaths});
      }).subscribe();
    return () => { client.removeChannel(channel); };
  }, []);

  const moveSelected = async (longitude:number, latitude:number) => {
    if (!selected || !admin || !supabase) return;
    const {error} = await supabase.from("incidents").update({longitude,latitude}).eq("id",selected);
    if(error) alert("Não foi possível salvar a posição: " + error.message);
    setSelected(null);
  };

  return <section className="map-page">
    <div className="map-heading">
      <div><div className="eyebrow">UNITED STATES FIELD DIVISION / 01</div><h1>MAPA OPERACIONAL</h1><p>Monitoramento geográfico de ocorrências e instalações estratégicas.</p></div>
      <div className="casualty-box"><span>CASUALTIES REPORTED</span><strong className={fatalities.current >= 100 ? "critical" : fatalities.current >= 80 ? "warning" : ""}>{String(fatalities.current).padStart(3,"0")} <small>/ {String(fatalities.maximum).padStart(3,"0")}</small></strong><div className="meter"><i style={{width:`${Math.min(100,100*fatalities.current/Math.max(1,fatalities.maximum))}%`}}/></div></div>
    </div>
    <div className="map-toolbar"><span><i className="live-dot"/> LIVE TRACKING</span><span>50 ESTADOS · ESTADOS UNIDOS</span><div className="map-tools"><button onClick={()=>setZoom(z=>Math.min(2.8,z+.2))}>＋</button><button onClick={()=>setZoom(z=>Math.max(.8,z-.2))}>－</button><button onClick={()=>setZoom(1)}>RESET</button></div></div>
    <div className="map-frame">
      <div className="map-stamp">AUSC CARTOGRAPHIC DIVISION<br/>UNITED STATES · RESTRICTED</div>
      <ComposableMap projection="geoAlbersUsa" projectionConfig={{scale:980}} width={1100} height={690} style={{width:"100%",height:"100%"}}>
        <ZoomableGroup zoom={zoom} minZoom={.8} maxZoom={2.8}>
          <Geographies geography={GEO_URL}>
            {({geographies}: {geographies: any[]}) => geographies.map((geo: any) => {
              const name = geo.properties.name as string;
              const center = geoCentroid(geo);
              return <g key={geo.rsmKey}>
                <Geography geography={geo} onClick={() => {
                  if(selected && admin) return;
                }} style={{default:{fill:"#e5d39f",stroke:"#927f57",strokeWidth:.8,outline:"none"},hover:{fill:"#eadcaf",outline:"none"},pressed:{fill:"#d9c28a",outline:"none"}}} />
                <Marker coordinates={center}>
                  <text textAnchor="middle" dominantBaseline="central" fill="#65583e"
                    fontSize={name.length > 12 ? 6 : 7} fontFamily="IBM Plex Mono, monospace"
                    fontWeight="600" style={{pointerEvents:"none",paintOrder:"stroke",stroke:"#e9dcb9",strokeWidth:2.4}}>
                    {stateLabels[name] || name.toUpperCase()}
                  </text>
                </Marker>
              </g>;
            })}
          </Geographies>
          {incidents.map((incident) => <Marker key={incident.id} coordinates={[incident.longitude,incident.latitude]}
            onClick={() => setSelected(incident.id)}>
            <circle r={24} fill="none" stroke="#a52b2b" strokeWidth={2} opacity={.65}/>
            <circle r={17} fill="#171819" stroke="#f1e6c9" strokeWidth={2}/>
            {incident.photo_url ? <image href={incident.photo_url} x={-15} y={-15} width={30} height={30} clipPath={`url(#clip-${incident.id})`} /> : <text textAnchor="middle" y={4} fill="#f1e6c9" fontSize={8}>{incident.code}</text>}
            <text y={36} textAnchor="middle" className="incident-label">{incident.code}</text>
          </Marker>)}
        </ZoomableGroup>
      </ComposableMap>
      {selected && <div className="map-selection"><b>{incidents.find(i=>i.id===selected)?.code}</b><span>{admin ? "Selecione um destino no mapa para mover." : "Incidente selecionado."}</span><button onClick={()=>setSelected(null)}>FECHAR</button></div>}
      <div className="map-legend"><span><i className="legend-incident"/> INCIDENTE</span><span><i className="legend-base"/> INSTALAÇÃO AUSC</span></div>
    </div>
    <p className="map-note">CARTOGRAFIA VETORIAL · FRONTEIRAS ESTADUAIS · POSIÇÕES DE INCIDENTES PROVISÓRIAS ATÉ CONFIGURAÇÃO PELO ADMINISTRADOR</p>
  </section>;
}
