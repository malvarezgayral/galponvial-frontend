// src/features/gestion/utils/filtros.ts
// Filtros del Historial de Trabajos (se aplican sobre la lista ya cargada).
import type { TrabajoGestion } from "../services/gestionService";
import type { Punto } from "./ubicacion";

export interface FiltrosHistorial {
  texto: string;
  desde: string; // YYYY-MM-DD o ""
  hasta: string; // YYYY-MM-DD o ""
  cargadoPor: string; // "" = todos
  conVideo: boolean;
  conPdf: boolean;
  enlace: string; // enlace de Google Maps para "cerca de"
  radio: number; // metros
}

export const FILTROS_VACIOS: FiltrosHistorial = {
  texto: "",
  desde: "",
  hasta: "",
  cargadoPor: "",
  conVideo: false,
  conPdf: false,
  enlace: "",
  radio: 500,
};

export const RADIOS = [200, 500, 1000, 5000];

// Minúsculas y sin acentos, para buscar "Cuneta" con "cuneta" o "Gestion" con "gestión"
export function sinAcentos(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Distancia en metros entre dos puntos (fórmula de haversine)
export function distanciaMetros(a: Punto, b: Punto): number {
  const R = 6371000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

// Atajos de fecha: [desde, hasta]
export function rangoEsteMes(hoy = new Date()): [string, string] {
  return [iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0))];
}

export function rangoMesPasado(hoy = new Date()): [string, string] {
  return [iso(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)), iso(new Date(hoy.getFullYear(), hoy.getMonth(), 0))];
}

export function rangoEsteAnio(hoy = new Date()): [string, string] {
  return [`${hoy.getFullYear()}-01-01`, `${hoy.getFullYear()}-12-31`];
}

export function hayFiltros(f: FiltrosHistorial): boolean {
  return Boolean(
    f.texto.trim() || f.desde || f.hasta || f.cargadoPor || f.conVideo || f.conPdf || f.enlace.trim(),
  );
}

// Aplica los filtros. "centro" es el punto ya leído del enlace (null = sin filtro de lugar).
export function filtrarTrabajos(
  trabajos: TrabajoGestion[],
  f: FiltrosHistorial,
  centro: Punto | null,
): TrabajoGestion[] {
  const palabras = sinAcentos(f.texto).split(/\s+/).filter(Boolean);
  return trabajos.filter((t) => {
    if (palabras.length > 0) {
      const donde = sinAcentos(`${t.titulo} ${t.descripcion ?? ""}`);
      if (!palabras.every((p) => donde.includes(p))) return false;
    }
    const fecha = t.fechaTrabajo.slice(0, 10);
    if (f.desde && fecha < f.desde) return false;
    if (f.hasta && fecha > f.hasta) return false;
    if (f.cargadoPor && t.creadoPorNombre !== f.cargadoPor) return false;
    if (f.conVideo && !t.archivos.some((a) => a.tipo === "video")) return false;
    if (f.conPdf && !t.archivos.some((a) => a.tipo === "pdf")) return false;
    if (centro && distanciaMetros(centro, { lat: t.lat, lng: t.lng }) > f.radio) return false;
    return true;
  });
}
