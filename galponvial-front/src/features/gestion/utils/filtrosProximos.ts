// src/features/gestion/utils/filtrosProximos.ts
// Filtros del Historial de Próximos Trabajos (se aplican sobre la lista ya cargada,
// que solo trae los próximos abiertos: pendientes y en curso).
import type { EstadoProximo, Prioridad, ProximoGestion } from "../services/gestionService";
import type { Punto } from "./ubicacion";
import { distanciaMetros, sinAcentos } from "./filtros";

export interface FiltrosProximos {
  texto: string;
  prioridad: Prioridad | ""; // "" = todas
  estado: EstadoProximo | ""; // "" = todos
  desde: string; // fecha prevista, YYYY-MM-DD o ""
  hasta: string; // fecha prevista, YYYY-MM-DD o ""
  vencidos: boolean; // fecha prevista anterior a hoy
  sinFecha: boolean; // sin fecha prevista
  cargadoPor: string; // "" = todos
  conFoto: boolean;
  conPdf: boolean;
  conUbicacion: boolean;
  enlace: string; // enlace de Google Maps para "cerca de"
  radio: number; // metros
}

export const FILTROS_PROXIMOS_VACIOS: FiltrosProximos = {
  texto: "",
  prioridad: "",
  estado: "",
  desde: "",
  hasta: "",
  vencidos: false,
  sinFecha: false,
  cargadoPor: "",
  conFoto: false,
  conPdf: false,
  conUbicacion: false,
  enlace: "",
  radio: 500,
};

function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

export function hoyIso(hoy = new Date()): string {
  return iso(hoy);
}

// De lunes a domingo de la semana actual: [desde, hasta]
export function rangoEstaSemana(hoy = new Date()): [string, string] {
  const desdeLunes = (hoy.getDay() + 6) % 7;
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - desdeLunes);
  const domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);
  return [iso(lunes), iso(domingo)];
}

export function estaVencido(p: ProximoGestion, hoy = hoyIso()): boolean {
  return p.fechaPrevista !== null && p.fechaPrevista.slice(0, 10) < hoy;
}

export function hayFiltrosProximos(f: FiltrosProximos): boolean {
  return Boolean(
    f.texto.trim() ||
      f.prioridad ||
      f.estado ||
      f.desde ||
      f.hasta ||
      f.vencidos ||
      f.sinFecha ||
      f.cargadoPor ||
      f.conFoto ||
      f.conPdf ||
      f.conUbicacion ||
      f.enlace.trim(),
  );
}

// Aplica los filtros. "centro" es el punto ya leído del enlace (null = sin filtro de lugar).
export function filtrarProximos(
  proximos: ProximoGestion[],
  f: FiltrosProximos,
  centro: Punto | null,
  hoy = hoyIso(),
): ProximoGestion[] {
  const palabras = sinAcentos(f.texto).split(/\s+/).filter(Boolean);
  return proximos.filter((p) => {
    if (palabras.length > 0) {
      const donde = sinAcentos(`${p.titulo} ${p.descripcion ?? ""}`);
      if (!palabras.every((x) => donde.includes(x))) return false;
    }
    if (f.prioridad && p.prioridad !== f.prioridad) return false;
    if (f.estado && p.estado !== f.estado) return false;
    const fecha = p.fechaPrevista ? p.fechaPrevista.slice(0, 10) : null;
    if (f.sinFecha && fecha !== null) return false;
    if (f.vencidos && !(fecha !== null && fecha < hoy)) return false;
    if (f.desde && (fecha === null || fecha < f.desde)) return false;
    if (f.hasta && (fecha === null || fecha > f.hasta)) return false;
    if (f.cargadoPor && p.creadoPorNombre !== f.cargadoPor) return false;
    if (f.conFoto && !p.archivos.some((a) => a.tipo === "foto")) return false;
    if (f.conPdf && !p.archivos.some((a) => a.tipo === "pdf")) return false;
    const tieneLugar = p.lat !== null && p.lng !== null;
    if (f.conUbicacion && !tieneLugar) return false;
    if (centro) {
      if (p.lat === null || p.lng === null) return false;
      if (distanciaMetros(centro, { lat: p.lat, lng: p.lng }) > f.radio) return false;
    }
    return true;
  });
}
