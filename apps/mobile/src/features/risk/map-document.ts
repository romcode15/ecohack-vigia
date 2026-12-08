import { leafletCss, leafletJs } from '../../generated/leaflet-assets';
import type { RiskCollection } from '../../domain/risk.ts';
import { viewLevel } from '../../domain/risk.ts';

export function mapPayload(data: RiskCollection, asOf: string, selectedId: string | null, showTiles: boolean) {
  return {
    type: 'vigia:render',
    collection: data,
    levels: Object.fromEntries(data.features.map(cell => [cell.id, viewLevel(cell, asOf)])),
    selectedId,
    showTiles,
  };
}
export type MapPayload = ReturnType<typeof mapPayload>;
export function selectedCellFromMessage(value: unknown, data: RiskCollection): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const message = value as Record<string, unknown>;
  return message.type === 'vigia:select' && typeof message.cellId === 'string'
    && data.features.some(cell => cell.id === message.cellId) ? message.cellId : null;
}
export function mapDocument(): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>${leafletCss}
html,body,#map{height:100%;width:100%;margin:0}
#map{background-color:#EAF0E5;background-image:linear-gradient(#dce6d8 1px,transparent 1px),linear-gradient(90deg,#dce6d8 1px,transparent 1px);background-size:30px 30px}
.leaflet-control-attribution{font-size:9px!important}.leaflet-tooltip{font-family:system-ui,sans-serif;font-size:11px}
.leaflet-interactive:focus{outline:3px solid #173d32}
</style></head><body><div id="map" aria-label="Mapa de celdas de demostración"></div>
<script>${leafletJs.replace(/<\/script/gi, '<\\/script')}</script><script>
(function(){
  var map=L.map('map',{zoomControl:true,scrollWheelZoom:false}).setView([-0.3235,-78.9977],13);
  var cells=null,base=null,signature='',selected=null;
  var colors={low:'#2C805B',moderate:'#D6A229',high:'#C95445',unknown:'#8A9690'};
  function send(data){
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(data));
    else window.parent.postMessage(data,'*');
  }
  function style(feature,levels){
    var partial=feature.properties.quality.status==='partial';
    return {color:selected===feature.id?'#173D32':'#ffffff',weight:selected===feature.id?4:2,
      fillColor:colors[levels[feature.id]]||colors.unknown,fillOpacity:partial?0.35:0.64,
      dashArray:partial?'6 4':null};
  }
  window.vigiaRender=function(payload){
    if(!payload||payload.type!=='vigia:render'||!payload.collection)return;
    selected=payload.selectedId;
    if(payload.showTiles&&!base){
      base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
        keepBuffer:1
      }).addTo(map);
    }else if(!payload.showTiles&&base){map.removeLayer(base);base=null;}
    if(cells)map.removeLayer(cells);
    cells=L.geoJSON(payload.collection,{
      style:function(feature){return style(feature,payload.levels);},
      onEachFeature:function(feature,layer){
        var label=document.createElement('span');label.textContent=feature.properties.label;
        layer.bindTooltip(label);
        layer.on('click',function(){send({type:'vigia:select',cellId:feature.id});});
      }
    }).addTo(map);
    var next=payload.collection.features.map(function(f){return f.id;}).join(',');
    if(next!==signature&&cells.getBounds().isValid()){
      map.fitBounds(cells.getBounds(),{padding:[28,28],maxZoom:14});signature=next;
    }
    map.invalidateSize();
  };
  window.addEventListener('message',function(event){
    if(event.source===window.parent)window.vigiaRender(event.data);
  });
  send({type:'vigia:ready'});
})();
</script></body></html>`;
}
