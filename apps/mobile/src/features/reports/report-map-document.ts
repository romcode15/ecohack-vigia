import { leafletCss, leafletJs } from '../../generated/leaflet-assets';
import { reportColors, reportLabels } from '../../domain/reports.ts';
import type { CitizenReport, ReportTerritory } from '../../domain/reports.ts';

export function reportMapPayload(territory: ReportTerritory, reports: CitizenReport[], selectedId: string | null) {
  return { type: 'vigia:reports', territory, reports, selectedId, colors: reportColors, labels: reportLabels };
}
export function reportMapDocument(): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${leafletCss} html,body,#map{height:100%;width:100%;margin:0}#map{background:#EAF0E5}
.leaflet-tooltip{font:12px system-ui}.leaflet-control-attribution{font-size:9px!important}</style></head>
<body><div id="map" aria-label="Reportes ciudadanos de la provincia"></div>
<script>${leafletJs.replace(/<\/script/gi, '<\\/script')}</script><script>
(function(){
  var map=L.map('map',{scrollWheelZoom:false}),zones=null,marks=L.layerGroup().addTo(map),
    selection=null,selectedId=null,fitted=false;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
  }).addTo(map);
  function send(message){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(message));
    else window.parent.postMessage(message,'*');}
  map.on('click',function(e){send({type:'vigia:report-point',longitude:e.latlng.lng,latitude:e.latlng.lat});});
  window.vigiaReportRender=function(p){
    if(!p||p.type!=='vigia:reports'||!p.territory)return;
    if(!zones){zones=L.geoJSON(p.territory,{style:{color:'#486656',weight:0.5,fillOpacity:0.02}}).addTo(map);}
    if(!fitted){map.fitBounds(zones.getBounds(),{padding:[12,12]});fitted=true;}
    if(selection){map.removeLayer(selection);selection=null;}
    var byId={};p.territory.features.forEach(function(z){byId[z.id]=z;});
    if(byId[p.selectedId]){
      selection=L.geoJSON(byId[p.selectedId],{style:{color:'#173D32',weight:3,fillOpacity:0.2}}).addTo(map);
      if(p.selectedId!==selectedId)map.fitBounds(selection.getBounds(),{padding:[40,40],maxZoom:12});
    }
    selectedId=p.selectedId;marks.clearLayers();
    p.reports.forEach(function(r){
      var z=byId[r.cell_id];if(!z)return;
      var center=L.latLng(z.properties.display_point[1],z.properties.display_point[0]);
      var marker=L.circleMarker(center,{radius:9,color:'#fff',weight:2,fillOpacity:0.9,bubblingMouseEvents:false,fillColor:p.colors[r.hazard]}).addTo(marks);
      var text=document.createElement('span');
      text.textContent=p.labels[r.hazard]+' · sin revisar · '+(r.data_mode==='demonstration'?'Demostración · ':'')+r.reported_at;
      marker.bindTooltip(text);marker.on('click',function(){send({type:'vigia:report-zone',cellId:r.cell_id});});
    });
    map.invalidateSize();
  };
  window.addEventListener('message',function(e){if(e.source===window.parent)window.vigiaReportRender(e.data);});
  send({type:'vigia:ready'});
})();</script></body></html>`;
}
