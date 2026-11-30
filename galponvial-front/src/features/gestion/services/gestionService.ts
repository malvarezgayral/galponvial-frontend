// src/features/gestion/services/gestionService.ts
import type { AxiosError } from "axios";
import { apiClient } from "@/services/api";

export type TipoArchivo = "foto" | "video" | "pdf";

export interface ArchivoGestion {
  id: number;
  tipo: TipoArchivo;
  nombreOriginal: string;
  mimetype: string;
  tamano: number;
  url: string; // relativa al back, con firma que vence a las 2 horas
}

export interface TrabajoGestion {
  id: number;
  titulo: string;
  descripcion: string | null;
  fechaTrabajo: string; // YYYY-MM-DD
  lat: number;
  lng: number;
  creadoPorNombre: string;
  created_at: string;
  archivos: ArchivoGestion[];
}

export interface NuevoTrabajo {
  titulo: string;
  descripcion: string;
  fechaTrabajo: string;
  lat: number;
  lng: number;
  fotos: File[];
  videos: File[];
  pdfs: File[];
}

// Dirección completa de un archivo (para <img>, <video> y enlaces)
export function urlArchivo(a: ArchivoGestion): string {
  const base = String(apiClient.defaults.baseURL ?? "").replace(/\/+$/, "");
  return `${base}/${a.url.replace(/^\/+/, "")}`;
}

export async function listarTrabajos(): Promise<TrabajoGestion[]> {
  const { data } = await apiClient.get<TrabajoGestion[]>("/gestion/trabajos");
  return data;
}

export async function crearTrabajo(
  t: NuevoTrabajo,
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const fd = new FormData();
  fd.append("titulo", t.titulo);
  fd.append("descripcion", t.descripcion);
  fd.append("fechaTrabajo", t.fechaTrabajo);
  fd.append("lat", String(t.lat));
  fd.append("lng", String(t.lng));
  t.fotos.forEach((f) => fd.append("fotos", f, f.name));
  t.videos.forEach((f) => fd.append("videos", f, f.name));
  t.pdfs.forEach((f) => fd.append("pdfs", f, f.name));
  // El cliente manda JSON por defecto: con ese encabezado axios convertiría el
  // formulario en texto. Con multipart/form-data el navegador arma el envío.
  const { data } = await apiClient.post<{ id: number }>("/gestion/trabajos", fd, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgreso && e.total) onProgreso(Math.round((e.loaded * 100) / e.total));
    },
  });
  return data;
}

// Mensaje claro a partir de un error del back
export function mensajeDeError(e: unknown, porDefecto: string): string {
  const err = e as AxiosError<{ message?: string | string[] }>;
  if (err?.response?.status === 413) return "Un archivo supera el tamaño permitido (videos hasta 100 MB; fotos y PDF hasta 10 MB).";
  const m = err?.response?.data?.message;
  if (Array.isArray(m)) return m.join(" ");
  if (typeof m === "string" && m) return m;
  if (err?.code === "ERR_NETWORK") return "No se pudo conectar con el servidor. Revisá la conexión e intentá de nuevo.";
  return porDefecto;
}
