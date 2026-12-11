import { leafletCss, leafletJs } from '../../generated/leaflet-assets.ts';
import { reportColors, reportLabels } from '../../domain/reports.ts';
import type { CitizenReport, ReportTerritory } from '../../domain/reports.ts';

export type CompactReportMarker = {
  id: string;
  cell_id: string;
  hazard: CitizenReport['hazard'];
  data_mode: CitizenReport['data_mode'];
  reported_at: string;
};

export function compactReportMarkers(reports: CitizenReport[]): CompactReportMarker[] {
  return reports.map(r => ({
    id: r.report_id,
    cell_id: r.cell_id,
    hazard: r.hazard,
    data_mode: r.data_mode,
    reported_at: r.reported_at,
  }));
}

/** Legacy full payload helper retained for compatibility; bridge uses incremental init/update below. */
export function reportMapPayload(territory: ReportTerritory, reports: CitizenReport[], selectedId: string | null) {
  return { type: 'vigia:reports', territory, reports, selectedId, colors: reportColors, labels: reportLabels };
}

export function reportMapInitPayload(
  territory: ReportTerritory,
  reports: CitizenReport[],
  selectedId: string | null,
  showTiles: boolean,
) {
  return {
    type: 'vigia:report-init' as const,
    territory,
    reports: compactReportMarkers(reports),
    selectedId,
    showTiles,
    colors: reportColors,
    labels: reportLabels,
  };
}

export function reportMapUpdatePayload(options: {
  reports?: CitizenReport[];
  selectedId: string | null;
  showTiles: boolean;
}) {
  return {
    type: 'vigia:report-update' as const,
    reports: options.reports ? compactReportMarkers(options.reports) : undefined,
    selectedId: options.selectedId,
    showTiles: options.showTiles,
    colors: reportColors,
    labels: reportLabels,
  };
}

export function reportMapDocument(reducedMotion = false): string {
  const anim = !reducedMotion;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="origin">
<style>${leafletCss}
html,body,#map{height:100%;width:100%;margin:0}
#map{background:#EAF0E5}
.leaflet-tooltip{font:12px system-ui}.leaflet-control-attribution{font-size:10px!important}
.leaflet-control-zoom a{width:44px!important;height:44px!important;line-height:44px!important;font-size:20px!important}
</style></head>
<body><div id="map" aria-label="Mapa provincial de reportes ciudadanos"></div>
<script>${leafletJs.replace(/<\/script/gi, '<\\/script')}</script><script>
(function(){
  var anim=${anim ? 'true' : 'false'};
  var map=L.map('map',{
    scrollWheelZoom:false,zoomControl:false,preferCanvas:true,
    zoomAnimation:anim,fadeAnimation:anim,markerZoomAnimation:anim
  });
  L.control.zoom({zoomInTitle:'Acercar mapa',zoomOutTitle:'Alejar mapa'}).addTo(map);
  var canvas=L.canvas({padding:0.5});
  var zones=null,zoneLayersById={},centroidsById={},marks=L.layerGroup().addTo(map),
    base=null,selectedId=null,fitted=false,tileState='';
  var defaultStyle={color:'#486656',weight:0.6,fillOpacity:0.03};
  var selectedStyle={color:'#0F6E56',weight:4,fillColor:'#D6F175',fillOpacity:0.7};
  function send(message){
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(message));
    else window.parent.postMessage(message,'*');
  }
  function syncTiles(showTiles){
    if(showTiles&&!base){
      tileState='';
      base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      });
      base.on('tileerror',function(){if(tileState!=='error'){tileState='error';map.removeLayer(base);send({type:'vigia:tiles',status:'error'});}});
      base.on('tileload',function(){if(tileState!=='error'&&tileState!=='ok'){tileState='ok';send({type:'vigia:tiles',status:'ok'});}});
      base.addTo(map);
    }else if(!showTiles&&base){
      map.removeLayer(base);base=null;tileState='';
    }
  }
  map.on('click',function(e){send({type:'vigia:report-point',longitude:e.latlng.lng,latitude:e.latlng.lat});});
  window.vigiaReportRender=function(p){
    if(!p)return;
    var isLegacy=p.type==='vigia:reports';
    var isInit=p.type==='vigia:report-init';
    var isUpdate=p.type==='vigia:report-update';
    if(!isLegacy&&!isInit&&!isUpdate)return;
    syncTiles(p.showTiles!==false);
    if((isLegacy||isInit)&&p.territory&&!zones){
      zoneLayersById={};centroidsById={};
      p.territory.features.forEach(function(z){
        if(z&&z.properties&&Array.isArray(z.properties.display_point)){
          centroidsById[z.id]=z.properties.display_point;
        }
      });
      zones=L.geoJSON(p.territory,{
        style:function(feature){return feature.id===p.selectedId?selectedStyle:defaultStyle;},
        onEachFeature:function(feature,layer){
          zoneLayersById[feature.id]=layer;
        }
      }).addTo(map);
      if(!fitted&&zones.getBounds().isValid()){map.fitBounds(zones.getBounds(),{padding:[12,12],animate:anim});fitted=true;}
      map.invalidateSize();
    }
    if(p.selectedId!==selectedId){
      if(selectedId&&zoneLayersById[selectedId])zoneLayersById[selectedId].setStyle(defaultStyle);
      if(p.selectedId&&zoneLayersById[p.selectedId]){
        zoneLayersById[p.selectedId].setStyle(selectedStyle);
        zoneLayersById[p.selectedId].bringToFront();
        map.fitBounds(zoneLayersById[p.selectedId].getBounds(),{padding:[40,40],maxZoom:12,animate:anim});
      }
      selectedId=p.selectedId||null;
    }
    if(Array.isArray(p.reports)){
      marks.clearLayers();
      var colors=p.colors||{};var labels=p.labels||{};
      p.reports.forEach(function(r){
        var pt=centroidsById[r.cell_id];if(!pt)return;
        var center=L.latLng(pt[1],pt[0]);
        var marker=L.circleMarker(center,{
          renderer:canvas,radius:9,color:'#fff',weight:2,fillOpacity:0.9,
          bubblingMouseEvents:false,fillColor:colors[r.hazard]||'#246BA0'
        }).addTo(marks);
        var text=document.createElement('span');
        text.textContent=(labels[r.hazard]||r.hazard)+' · hecho sin verificar · '+(r.data_mode==='demonstration'?'Demostración · ':'Contenido aprobado · ')+r.reported_at;
        marker.bindTooltip(text);
        marker.on('click',function(){send({type:'vigia:report-zone',cellId:r.cell_id});});
      });
    }
  };
  window.addEventListener('message',function(e){if(e.source===window.parent)window.vigiaReportRender(e.data);});
  send({type:'vigia:ready'});
})();</script></body></html>`;
}
