import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { JABODETABEK_CENTER, JABODETABEK_DEFAULT_ZOOM } from '../data/jabodetabekDemo';
import type {
  CustomerStop,
  LatLng,
  MapStyleId,
  RouteResult,
  Warehouse,
} from '../types/logistics';

interface RouteMapProps {
  warehouse: Warehouse;
  customers: CustomerStop[];
  routeResult: RouteResult | null;
  mapStyle: MapStyleId;
  pickMode: 'none' | 'warehouse' | 'customer';
  focusedPoint: LatLng | null;
  fitTrigger: number;
  simPosition: [number, number] | null;
  onMapClickPick: (coords: LatLng) => void;
  onSelectStop?: (stopId: string) => void;
}

const TILE_LAYERS: Record<MapStyleId, { url: string; attribution: string; maxZoom: number }> = {
  voyager: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri &copy; OpenStreetMap',
    maxZoom: 18,
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri &copy; OpenStreetMap',
    maxZoom: 18,
  },
};

function createWarehouseIcon(): L.DivIcon {
  return L.divIcon({
    className: 'routely-pin',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `
      <div style="width:40px;height:40px;display:flex;align-items:center;justify-content:center;position:relative;">
        <div style="position:absolute;inset:2px;border-radius:14px;background:rgba(217,119,6,0.22);"></div>
        <div style="width:30px;height:30px;border-radius:10px;background:#D97706;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:800;font-size:12px;">
          WH
        </div>
      </div>
    `,
  });
}

function createCustomerIcon(label: string, enabled: boolean): L.DivIcon {
  const bg = enabled ? '#1D4ED8' : '#94A3B8';
  return L.divIcon({
    className: 'routely-pin',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `
      <div style="width:30px;height:30px;border-radius:9999px;background:${bg};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:700;font-size:11px;">
        ${label}
      </div>
    `,
  });
}

function createTruckIcon(): L.DivIcon {
  return L.divIcon({
    className: 'routely-pin',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `
      <div style="width:36px;height:36px;border-radius:9999px;background:#059669;border:3px solid #FFFFFF;box-shadow:0 4px 14px rgba(5,150,105,0.45);display:flex;align-items:center;justify-content:center;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
          <path d="M15 18H9"/>
          <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
          <circle cx="17" cy="18" r="2"/>
          <circle cx="7" cy="18" r="2"/>
        </svg>
      </div>
    `,
  });
}

export function RouteMap({
  warehouse,
  customers,
  routeResult,
  mapStyle,
  pickMode,
  focusedPoint,
  fitTrigger,
  simPosition,
  onMapClickPick,
  onSelectStop,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const simMarkerRef = useRef<L.Marker | null>(null);

  const pickModeRef = useRef(pickMode);
  const onPickRef = useRef(onMapClickPick);
  pickModeRef.current = pickMode;
  onPickRef.current = onMapClickPick;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: JABODETABEK_CENTER,
      zoom: JABODETABEK_DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
    });

    // Dedicated panes guarantee route tracks and pins always render above map tiles
    const routePane = map.createPane('routePane');
    routePane.style.zIndex = '450';
    routePane.style.pointerEvents = 'none';

    const pinPane = map.createPane('pinPane');
    pinPane.style.zIndex = '650';

    const markersLayer = L.layerGroup().addTo(map);
    const routeLayer = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current !== 'none') {
        onPickRef.current({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    markersLayerRef.current = markersLayer;
    routeLayerRef.current = routeLayer;

    // Ensure map renders cleanly when container finishes layout
    const timer = setTimeout(() => map.invalidateSize(), 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile layer when mapStyle changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const cfg = TILE_LAYERS[mapStyle] ?? TILE_LAYERS.voyager;
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
      pane: 'tilePane',
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapStyle]);

  // Draw route polylines
  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    if (!routeLayer) return;
    routeLayer.clearLayers();

    if (!routeResult) return;

    routeResult.legs.forEach((leg) => {
      if (leg.geometry.length < 2) return;
      const isReturn = leg.toType === 'warehouse';

      // White casing for high contrast
      const casing = L.polyline(leg.geometry, {
        color: '#FFFFFF',
        weight: isReturn ? 6 : 7,
        opacity: 0.92,
        pane: 'routePane',
      }).addTo(routeLayer);
      casing.bringToFront();

      // Primary colored route line
      const line = L.polyline(leg.geometry, {
        color: isReturn ? '#059669' : '#1D4ED8',
        weight: isReturn ? 3.5 : 4.5,
        opacity: 0.95,
        dashArray: isReturn ? '7, 7' : undefined,
        pane: 'routePane',
      }).addTo(routeLayer);
      line.bringToFront();
    });
  }, [routeResult]);

  // Draw Warehouse & Customer markers
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    if (!markersLayer) return;
    markersLayer.clearLayers();

    // Warehouse marker
    const whMarker = L.marker([warehouse.lat, warehouse.lng], {
      icon: createWarehouseIcon(),
      zIndexOffset: 500,
      pane: 'pinPane',
    });
    whMarker.bindTooltip(
      `<strong>${warehouse.name}</strong><br/>Berangkat ${warehouse.departureTime}`,
      { direction: 'top', offset: [0, -14] }
    );
    whMarker.addTo(markersLayer);

    // Order mapping from latest routeResult if available
    const orderMap = new Map<string, number>();
    if (routeResult) {
      routeResult.orderedStops.forEach((stop, idx) => {
        orderMap.set(stop.id, idx + 1);
      });
    }

    customers.forEach((cust, rawIdx) => {
      const seq = orderMap.get(cust.id);
      const label = seq ? String(seq) : cust.enabled ? String(rawIdx + 1) : '×';

      const marker = L.marker([cust.lat, cust.lng], {
        icon: createCustomerIcon(label, cust.enabled),
        zIndexOffset: cust.enabled ? 300 : 100,
        pane: 'pinPane',
      });

      const legInfo = routeResult?.legs.find((l) => l.stopId === cust.id);
      const etaLine = legInfo
        ? `<br/>Tiba ${legInfo.arriveTime} · Bongkar ${legInfo.serviceTimeMin} mnt`
        : `<br/>Bongkar ${cust.serviceTimeMin} mnt · ${cust.loadKg} kg`;

      marker.bindTooltip(`<strong>${cust.name}</strong>${etaLine}`, {
        direction: 'top',
        offset: [0, -12],
      });

      marker.on('click', () => {
        onSelectStop?.(cust.id);
      });

      marker.addTo(markersLayer);
    });
  }, [warehouse, customers, routeResult, onSelectStop]);

  // Animated truck marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!simPosition) {
      if (simMarkerRef.current) {
        map.removeLayer(simMarkerRef.current);
        simMarkerRef.current = null;
      }
      return;
    }

    if (!simMarkerRef.current) {
      simMarkerRef.current = L.marker(simPosition, {
        icon: createTruckIcon(),
        zIndexOffset: 900,
        pane: 'pinPane',
      }).addTo(map);
    } else {
      simMarkerRef.current.setLatLng(simPosition);
    }
  }, [simPosition]);

  // Pan to focused point
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedPoint) return;
    map.flyTo([focusedPoint.lat, focusedPoint.lng], Math.max(map.getZoom(), 14), {
      duration: 0.65,
    });
  }, [focusedPoint]);

  // Fit bounds when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitTrigger === 0) return;

    const points: [number, number][] = [[warehouse.lat, warehouse.lng]];
    customers
      .filter((c) => c.enabled)
      .forEach((c) => points.push([c.lat, c.lng]));

    if (points.length === 1) {
      map.flyTo(points[0], 13, { duration: 0.6 });
      return;
    }

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, {
      paddingTopLeft: [28, 96],
      paddingBottomRight: [56, 250],
      maxZoom: 15,
    });
  }, [fitTrigger, warehouse, customers]);

  return (
    <div
      ref={containerRef}
      className={`relative z-0 isolate w-full h-full ${pickMode !== 'none' ? 'cursor-crosshair' : ''}`}
    />
  );
}

