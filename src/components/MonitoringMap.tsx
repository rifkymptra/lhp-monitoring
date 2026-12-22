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
  accuracyMeters?: number | null;
  locationLabel?: string | null;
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

      // Bangun elemen DOM popup secara aman (textContent, bebas XSS)
      const popupEl = document.createElement("div");
      popupEl.style.width = "220px";
      popupEl.style.fontFamily = "sans-serif";
      popupEl.style.fontSize = "12px";

      const isSafeImg =
        pin.imageUrl.startsWith("/api/media/") ||
        pin.imageUrl.startsWith("/uploads/") ||
        pin.imageUrl.startsWith("https://");
      if (isSafeImg) {
        const imgEl = document.createElement("img");
        imgEl.src = pin.imageUrl;
        imgEl.alt = "Foto dokumentasi";
        imgEl.style.width = "100%";
        imgEl.style.height = "110px";
        imgEl.style.objectFit = "cover";
        imgEl.style.borderRadius = "8px";
        imgEl.style.marginBottom = "6px";
        popupEl.appendChild(imgEl);
      }

      const nameEl = document.createElement("div");
      nameEl.style.fontWeight = "700";
      nameEl.style.color = "#0f172a";
      nameEl.textContent = pin.userName;
      popupEl.appendChild(nameEl);

      const metaEl = document.createElement("div");
      metaEl.style.color = "#475569";
      metaEl.style.marginTop = "2px";
      const codeBold = document.createElement("b");
      codeBold.textContent = pin.teamCode;
      metaEl.appendChild(codeBold);
      metaEl.appendChild(document.createTextNode(` · ${pin.taskDate}`));
      popupEl.appendChild(metaEl);

      const destEl = document.createElement("div");
      destEl.style.color = "#334155";
      destEl.style.marginTop = "2px";
      destEl.textContent = `Tujuan: ${pin.destination}`;
      popupEl.appendChild(destEl);

      if (pin.locationLabel) {
        const locEl = document.createElement("div");
        locEl.style.color = "#0369a1";
        locEl.style.marginTop = "2px";
        locEl.style.fontSize = "11px";
        locEl.style.fontWeight = "600";
        locEl.textContent = `Lokasi GPS: ${pin.locationLabel}${
          pin.accuracyMeters ? ` (±${Math.round(pin.accuracyMeters)}m)` : ""
        }`;
        popupEl.appendChild(locEl);
      }

      const statusEl = document.createElement("div");
      statusEl.style.marginTop = "4px";
      statusEl.style.fontSize = "11px";
      statusEl.style.fontWeight = "600";
      statusEl.style.color = color;
      statusEl.textContent = statusLabel;
      popupEl.appendChild(statusEl);

      const linksEl = document.createElement("div");
      linksEl.style.marginTop = "6px";
      linksEl.style.display = "flex";
      linksEl.style.gap = "8px";

      const lhpLink = document.createElement("a");
      lhpLink.href = `/lhp/${encodeURIComponent(pin.lhpId)}`;
      lhpLink.style.color = "#0369a1";
      lhpLink.style.fontWeight = "700";
      lhpLink.style.textDecoration = "underline";
      lhpLink.textContent = "Detail LHP";
      linksEl.appendChild(lhpLink);

      const latNum = Number(pin.latitude);
      const lngNum = Number(pin.longitude);
      if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
        const mapsLink = document.createElement("a");
        mapsLink.href = `https://www.google.com/maps?q=${latNum},${lngNum}`;
        mapsLink.target = "_blank";
        mapsLink.rel = "noopener noreferrer";
        mapsLink.style.color = "#059669";
        mapsLink.style.fontWeight = "700";
        mapsLink.style.textDecoration = "underline";
        mapsLink.textContent = "Google Maps";
        linksEl.appendChild(mapsLink);
      }

      popupEl.appendChild(linksEl);
      marker.bindPopup(popupEl);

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
