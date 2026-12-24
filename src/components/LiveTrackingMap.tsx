/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  Pin,
  APILoadingStatus,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Order } from '../types';
import { parseJsonSafe } from '../utils/safeJson';
import { MapPin, Truck, Navigation, Clock, RefreshCw } from 'lucide-react';

export interface TrackingRoutePoint {
  lat: number;
  lng: number;
  label: string;
}

export interface OrderTrackingRoute {
  orderId: string;
  status: string;
  courierName: string;
  awbNumber: string;
  serviceType: string;
  progressPercent: number;
  totalDistanceKm: number;
  remainingKm: number;
  etaMinutes: number;
  origin: TrackingRoutePoint;
  destination: TrackingRoutePoint;
  waypoints: TrackingRoutePoint[];
  currentPosition: { lat: number; lng: number };
  estimatedDeliveryDate: string;
}

interface LiveTrackingMapProps {
  order: Order;
}

const WaypointMarkerWithInfo: React.FC<{
  position: { lat: number; lng: number };
  title: string;
  subtitle: string;
  background: string;
  borderColor: string;
  glyphText: string;
}> = ({ position, title, subtitle, background, borderColor, glyphText }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin
          background={background}
          borderColor={borderColor}
          glyphColor="#ffffff"
          glyph={glyphText}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-neutral-900 space-y-0.5 max-w-[200px]">
            <p className="font-bold text-xs">{title}</p>
            <p className="text-[11px] text-neutral-600">{subtitle}</p>
            <p className="text-[10px] font-mono text-neutral-400">
              {position.lat.toFixed(4)}, {position.lng.toFixed(4)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const RouteOverlayController: React.FC<{ route: OrderTrackingRoute }> = ({ route }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const lastOrderKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || !mapsLib) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const path = route.waypoints.map((wp) => ({ lat: wp.lat, lng: wp.lng }));
    const polyline = new mapsLib.Polyline({
      path,
      geodesic: true,
      strokeColor: '#0f172a',
      strokeOpacity: 0.85,
      strokeWeight: 3.5,
    });
    polyline.setMap(map);
    polylineRef.current = polyline;

    if (coreLib && lastOrderKeyRef.current !== route.orderId) {
      lastOrderKeyRef.current = route.orderId;
      const bounds = new coreLib.LatLngBounds();
      path.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, { top: 44, right: 44, bottom: 44, left: 44 });
    }

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, mapsLib, coreLib, route]);

  return null;
};

const InteractiveGoogleMapInner: React.FC<{ route: OrderTrackingRoute }> = ({ route }) => {
  const status = useApiLoadingStatus();
  const [courierMarkerRef, courierMarker] = useAdvancedMarkerRef();
  const [courierInfoOpen, setCourierInfoOpen] = useState(false);

  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
    return <FallbackRouteCard route={route} reason="Google Maps API failed authentication or quota check." />;
  }

  return (
    <div className="h-[340px] w-full rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 relative">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={route.currentPosition}
        defaultZoom={5}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteOverlayController route={route} />

        {/* Origin Warehouse */}
        <WaypointMarkerWithInfo
          position={route.origin}
          title="Origin Dispatch Hub"
          subtitle={route.origin.label}
          background="#0f172a"
          borderColor="#334155"
          glyphText="W"
        />

        {/* Intermediate Hubs */}
        {route.waypoints.slice(1, -1).map((wp, idx) => (
          <WaypointMarkerWithInfo
            key={`hub-${idx}`}
            position={{ lat: wp.lat, lng: wp.lng }}
            title={`Transit Hub #${idx + 1}`}
            subtitle={wp.label}
            background="#4f46e5"
            borderColor="#312e81"
            glyphText={String(idx + 1)}
          />
        ))}

        {/* Destination PIN */}
        <WaypointMarkerWithInfo
          position={route.destination}
          title="Delivery Destination"
          subtitle={route.destination.label}
          background="#059669"
          borderColor="#065f46"
          glyphText="D"
        />

        {/* Live Courier Position */}
        <AdvancedMarker
          ref={courierMarkerRef}
          position={route.currentPosition}
          title={`Live Courier: ${route.courierName}`}
          onClick={() => setCourierInfoOpen((p) => !p)}
        >
          <div className="px-2 py-1 rounded-lg bg-amber-500 text-neutral-950 border-2 border-white shadow-lg flex items-center gap-1 text-[10px] font-bold">
            <Truck className="h-3.5 w-3.5" />
            <span className="font-mono">{route.progressPercent}%</span>
          </div>
        </AdvancedMarker>

        {courierInfoOpen && courierMarker && (
          <InfoWindow anchor={courierMarker} onCloseClick={() => setCourierInfoOpen(false)}>
            <div className="p-1 text-neutral-900 space-y-0.5 max-w-[210px]">
              <p className="font-bold text-xs">{route.courierName} · AWB {route.awbNumber}</p>
              <p className="text-[11px] text-neutral-600">
                Status: {route.status.toUpperCase()} ({route.progressPercent}% complete)
              </p>
              <p className="text-[11px] font-mono text-neutral-500">
                {route.remainingKm} km remaining · ETA ~{route.etaMinutes} mins
              </p>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

const FallbackRouteCard: React.FC<{ route: OrderTrackingRoute; reason?: string }> = ({ route, reason }) => (
  <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-3 text-xs">
    <div className="flex items-center justify-between gap-2 text-neutral-600 dark:text-neutral-300">
      <span className="font-bold flex items-center gap-1.5">
        <Navigation className="h-4 w-4 text-neutral-500" />
        Live Route Coordinates ({route.origin.label} → {route.destination.label})
      </span>
      <span className="font-mono text-[11px] tabular-nums">{route.progressPercent}% Route Completed</span>
    </div>
    {reason && <p className="text-[11px] text-amber-700 dark:text-amber-400">{reason}</p>}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
      {route.waypoints.map((wp, idx) => (
        <div key={idx} className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <span className="text-[10px] font-mono uppercase text-neutral-400 block">
            {idx === 0 ? 'Origin Hub' : idx === route.waypoints.length - 1 ? 'Destination' : `Transit Hub ${idx}`}
          </span>
          <p className="font-bold text-neutral-900 dark:text-neutral-100 mt-0.5 line-clamp-1">{wp.label}</p>
          <p className="text-[10px] font-mono text-neutral-500 tabular-nums">
            {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
          </p>
        </div>
      ))}
    </div>
  </div>
);

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({ order }) => {
  const [route, setRoute] = useState<OrderTrackingRoute | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const apiKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY || '';

  const fetchRouteTelemetry = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/tracking-map`, { cache: 'no-store' });
      const data = await parseJsonSafe<any>(res, null);
      if (res.ok && data?.success && data.route) {
        setRoute(data.route);
      } else {
        setError(data?.message || 'Unable to load route telemetry for this order.');
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to fetch live route telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRouteTelemetry();
  }, [order.id, order.orderStatus]);

  if (loading && !route) {
    return (
      <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 animate-spin" />
        Loading live GPS corridor & hub route...
      </div>
    );
  }

  if (error || !route) {
    return (
      <div className="p-4 rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/20 text-xs text-red-700 dark:text-red-300">
        {error || 'Live map telemetry unavailable.'}
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/60 space-y-3">
      {/* Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span className="font-bold text-neutral-900 dark:text-white">{route.courierName} Live Route</span>
          <span className="text-neutral-400">·</span>
          <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300">AWB {route.awbNumber}</span>
          <span className="text-neutral-400">·</span>
          <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 tabular-nums">
            {route.remainingKm} km remaining
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-neutral-400" />
            {route.etaMinutes === 0 ? 'Arrived' : `ETA ~${Math.max(1, Math.round(route.etaMinutes / 60))}h (${route.etaMinutes}m)`}
          </span>
          <button
            type="button"
            onClick={fetchRouteTelemetry}
            className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-white dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 cursor-pointer flex items-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Google Map Canvas (with explicit API key check) */}
      {apiKey ? (
        <APIProvider apiKey={apiKey} region="IN" language="en">
          <InteractiveGoogleMapInner route={route} />
        </APIProvider>
      ) : (
        <FallbackRouteCard route={route} reason="Set VITE_GOOGLE_MAPS_API_KEY in .env to render interactive Google Maps tiles." />
      )}
    </div>
  );
};
