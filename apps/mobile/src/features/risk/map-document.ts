import { leafletCss, leafletJs } from '../../generated/leaflet-assets.ts';
import type { RiskCollection } from '../../domain/risk.ts';
import { levelColors, viewLevel } from '../../domain/risk.ts';

export function mapLevels(data: RiskCollection, asOf: string) {
  return Object.fromEntries(data.features.map(cell => [cell.id, viewLevel(cell, asOf)]));
}

export function mapPayload(
  data: RiskCollection, asOf: string, selectedId: string | null, showTiles: boolean,
  options: { centerSelected?: boolean } = {},
) {
  return {
    type: 'vigia:render' as const,
    collection: data,
    levels: mapLevels(data, asOf),
    // Colores de nivel vigentes (estándar o para daltonismo).
    palette: { ...levelColors },
    selectedId,
    showTiles,
    centerSelected: Boolean(options.centerSelected),
  };
}

export function mapUpdatePayload(
  data: RiskCollection, asOf: string, selectedId: string | null, showTiles: boolean,
  options: { centerSelected?: boolean } = {},
) {
  return {
    type: 'vigia:update' as const,
    levels: mapLevels(data, asOf),
    palette: { ...levelColors },
    selectedId,
    showTiles,
    centerSelected: Boolean(options.centerSelected),
  };
}

export type MapPayload = ReturnType<typeof mapPayload>;
export type MapUpdatePayload = ReturnType<typeof mapUpdatePayload>;

export function selectedCellFromMessage(value: unknown, data: RiskCollection): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const message = value as Record<string, unknown>;
  return message.type === 'vigia:select' && typeof message.cellId === 'string'
    && data.features.some(cell => cell.id === message.cellId) ? message.cellId : null;
}

export function tileErrorFromMessage(value: unknown): boolean | null {
  if (typeof value !== 'object' || value === null) return null;
  const message = value as Record<string, unknown>;
  if (message.type !== 'vigia:tiles') return null;
  if (message.status === 'error') return true;
  if (message.status === 'ok') return false;
  return null;
}

export function mapDocument(reducedMotion = false): string {
  const anim = !reducedMotion;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta name="referrer" content="origin">
<style>${leafletCss}
html,body,#map{height:100%;width:100%;margin:0}
#map{background-color:#EAF0E5;background-image:linear-gradient(#dce6d8 1px,transparent 1px),linear-gradient(90deg,#dce6d8 1px,transparent 1px);background-size:30px 30px}
.leaflet-control-attribution{font-size:10px!important}
.leaflet-tooltip{font-family:system-ui,sans-serif;font-size:12px}
.leaflet-control-zoom a{width:44px!important;height:44px!important;line-height:44px!important;font-size:20px!important}
.leaflet-interactive:focus{outline:3px solid #173d32}
</style></head><body><div id="map" aria-label="Mapa preventivo por zonas"></div>
<script>${leafletJs.replace(/<\/script/gi, '<\\/script')}</script><script>
(function(){
  var anim=${anim ? 'true' : 'false'};
  var map=L.map('map',{
    zoomControl:false,scrollWheelZoom:false,
    zoomAnimation:anim,fadeAnimation:anim,markerZoomAnimation:anim
  }).setView([-0.3235,-78.9977],13);
  L.control.zoom({zoomInTitle:'Acercar mapa',zoomOutTitle:'Alejar mapa'}).addTo(map);
  var cells=null,layersById={},base=null,signature='',selected=null,tileState='';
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
  function syncTiles(showTiles){
    if(showTiles&&!base){
      tileState='';
      base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
        keepBuffer:1
      });
      base.on('tileerror',function(){if(tileState!=='error'){tileState='error';map.removeLayer(base);send({type:'vigia:tiles',status:'error'});}});
      base.on('tileload',function(){if(tileState!=='error'&&tileState!=='ok'){tileState='ok';send({type:'vigia:tiles',status:'ok'});}});
      base.addTo(map);
    }else if(!showTiles&&base){
      map.removeLayer(base);base=null;tileState='';
    }
  }
  function applyStyles(levels){
    Object.keys(layersById).forEach(function(id){
      var layer=layersById[id];
      if(layer&&layer.feature)layer.setStyle(style(layer.feature,levels));
    });
  }
  function refreshFeatures(collection,levels){
    collection.features.forEach(function(feature){
      var layer=layersById[feature.id];
      if(!layer)return;
      layer.feature=feature;
      var label=document.createElement('span');label.textContent=feature.properties.label;
      var tip=layer.getTooltip&&layer.getTooltip();
      if(tip&&tip.setContent)tip.setContent(label);
      layer.setStyle(style(feature,levels));
    });
  }
  window.vigiaRender=function(payload){
    if(!payload||(payload.type!=='vigia:render'&&payload.type!=='vigia:update'))return;
    selected=payload.selectedId;
    if(payload.palette)colors=payload.palette;
    syncTiles(Boolean(payload.showTiles));
    if(payload.type==='vigia:render'&&payload.collection){
      var next=payload.collection.features.map(function(f){return f.id;}).join(',');
      if(next===signature&&cells){
        refreshFeatures(payload.collection,payload.levels);
      }else{
        if(cells)map.removeLayer(cells);
        layersById={};
        cells=L.geoJSON(payload.collection,{
          style:function(feature){return style(feature,payload.levels);},
          onEachFeature:function(feature,layer){
            layersById[feature.id]=layer;
            var label=document.createElement('span');label.textContent=feature.properties.label;
            layer.bindTooltip(label);
            layer.on('click',function(){send({type:'vigia:select',cellId:feature.id});});
          }
        }).addTo(map);
        if(cells.getBounds().isValid()){
          map.fitBounds(cells.getBounds(),{padding:[28,28],maxZoom:14,animate:anim});
        }
        signature=next;
        map.invalidateSize();
      }
    }else if(payload.levels&&cells){
      applyStyles(payload.levels);
    }
    if(payload.centerSelected&&selected&&layersById[selected]){
      var center=layersById[selected].getBounds().getCenter();
      if(!map.getBounds().contains(center))map.panTo(center,{animate:anim});
    }
  };
  window.addEventListener('message',function(event){
    if(event.source===window.parent)window.vigiaRender(event.data);
  });
  send({type:'vigia:ready'});
})();
</script></body></html>`;
}
