"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

export interface MapPinItem {
  photoId: string;
  lhpId: string;
  userName: string;
  teamCode: string;
  teamColor: string;
  taskDate: string;
  destination: string;
  imageUrl: string;
  source: "LIVE_CAMERA" | "UPLOAD";
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
  latitude: number;
  longitude: number;
  capturedAt: string | null;
  exifDevice: string | null;
}

export function MonitoringMap({ pins }: { pins: MapPinItem[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Default center: Kabupaten Garut (-7.2279, 107.9087)
    const map = L.map(containerRef.current, {
      center: [-7.2279, 107.9087],
      zoom: 10,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (pins.length === 0) return;

    const bounds: L.LatLngTuple[] = [];

    for (const pin of pins) {
      const color =
        pin.gpsStatus === "VERIFIED"
          ? "#059669"
          : pin.gpsStatus === "DATE_MISMATCH"
            ? "#d97706"
            : "#64748b";

      const marker = L.circleMarker([pin.latitude, pin.longitude], {
        radius: 9,
        fillColor: color,
        color: "#ffffff",
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const statusLabel =
        pin.gpsStatus === "VERIFIED"
          ? "GPS Terverifikasi"
          : "Tanggal Foto Berbeda";

      const escapedName = pin.userName.replace(/</g, "&lt;");
      const escapedDest = pin.destination.replace(/</g, "&lt;");

      marker.bindPopup(`
        <div style="width:220px;font-family:sans-serif;font-size:12px;">
          <img src="${pin.imageUrl}" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:6px;" />
          <div style="font-weight:700;color:#0f172a;">${escapedName}</div>
          <div style="color:#475569;margin-top:2px;"><b>${pin.teamCode}</b> · ${pin.taskDate}</div>
          <div style="color:#334155;margin-top:2px;">Tujuan: ${escapedDest}</div>
          <div style="margin-top:4px;font-size:11px;font-weight:600;color:${color};">${statusLabel}</div>
          <div style="margin-top:6px;display:flex;gap:8px;">
            <a href="/lhp/${pin.lhpId}" style="color:#0369a1;font-weight:700;text-decoration:underline;">Detail LHP</a>
            <a href="https://www.google.com/maps?q=${pin.latitude},${pin.longitude}" target="_blank" rel="noreferrer" style="color:#059669;font-weight:700;text-decoration:underline;">Google Maps</a>
          </div>
        </div>
      `);

      marker.addTo(layer);
      bounds.push([pin.latitude, pin.longitude]);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [pins]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[380px] sm:h-[440px] rounded-2xl border border-slate-200 overflow-hidden bg-slate-100"
    />
  );
}
