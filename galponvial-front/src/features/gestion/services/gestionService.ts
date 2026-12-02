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
  editadoPorNombre?: string | null;
  editadoAt?: string | null;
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
export function urlArchivo(a: { url: string }): string {
  const base = String(apiClient.defaults.baseURL ?? "").replace(/\/+$/, "");
  return `${base}/${a.url.replace(/^\/+/, "")}`;
}

export async function listarTrabajos(): Promise<TrabajoGestion[]> {
  const { data } = await apiClient.get<TrabajoGestion[]>("/gestion/trabajos");
  return data;
}

function armarFormulario(t: NuevoTrabajo): FormData {
  const fd = new FormData();
  fd.append("titulo", t.titulo);
  fd.append("descripcion", t.descripcion);
  fd.append("fechaTrabajo", t.fechaTrabajo);
  fd.append("lat", String(t.lat));
  fd.append("lng", String(t.lng));
  t.fotos.forEach((f) => fd.append("fotos", f, f.name));
  t.videos.forEach((f) => fd.append("videos", f, f.name));
  t.pdfs.forEach((f) => fd.append("pdfs", f, f.name));
  return fd;
}

// El cliente manda JSON por defecto: con ese encabezado axios convertiría el
// formulario en texto. Con multipart/form-data el navegador arma el envío.
function opcionesSubida(onProgreso?: (porcentaje: number) => void) {
  return {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e: { loaded: number; total?: number }) => {
      if (onProgreso && e.total) onProgreso(Math.round((e.loaded * 100) / e.total));
    },
  };
}

// proximoId: al pasar un próximo trabajo a realizado (el back lo quita de Próximos
// y le suma sus fotos y PDF)
export async function crearTrabajo(
  t: NuevoTrabajo,
  onProgreso?: (porcentaje: number) => void,
  proximoId?: number,
): Promise<{ id: number }> {
  const fd = armarFormulario(t);
  if (proximoId) fd.append("proximoId", String(proximoId));
  const { data } = await apiClient.post<{ id: number }>("/gestion/trabajos", fd, opcionesSubida(onProgreso));
  return data;
}

// Editar: los archivos de t son los nuevos; quitar son ids de archivos ya
// guardados (solo el super admin; el back lo controla).
export async function editarTrabajo(
  id: number,
  t: NuevoTrabajo,
  quitar: number[],
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const fd = armarFormulario(t);
  if (quitar.length > 0) fd.append("quitar", quitar.join(","));
  const { data } = await apiClient.patch<{ id: number }>(
    `/gestion/trabajos/${id}`,
    fd,
    opcionesSubida(onProgreso),
  );
  return data;
}

// Eliminar: solo el super admin (el back lo controla)
export async function eliminarTrabajo(id: number): Promise<void> {
  await apiClient.delete(`/gestion/trabajos/${id}`);
}

// ---- Próximos Trabajos ----

export type Prioridad = "alta" | "media" | "baja";
export type EstadoProximo = "pendiente" | "en_curso";

export interface ProximoGestion {
  id: number;
  titulo: string;
  descripcion: string | null;
  prioridad: Prioridad;
  fechaPrevista: string | null; // YYYY-MM-DD
  estado: EstadoProximo;
  lat: number | null;
  lng: number | null;
  creadoPorNombre: string;
  created_at: string;
  editadoPorNombre?: string | null;
  editadoAt?: string | null;
  archivos: ArchivoGestion[]; // solo fotos y PDF
}

export interface NuevoProximo {
  titulo: string;
  descripcion: string;
  prioridad: Prioridad;
  fechaPrevista: string; // "" = sin fecha
  estado: EstadoProximo;
  lat: number | null;
  lng: number | null;
  fotos: File[];
  pdfs: File[];
}

function formularioProximo(p: NuevoProximo): FormData {
  const fd = new FormData();
  fd.append("titulo", p.titulo);
  fd.append("descripcion", p.descripcion);
  fd.append("prioridad", p.prioridad);
  fd.append("fechaPrevista", p.fechaPrevista);
  fd.append("estado", p.estado);
  if (p.lat !== null && p.lng !== null) {
    fd.append("lat", String(p.lat));
    fd.append("lng", String(p.lng));
  }
  p.fotos.forEach((f) => fd.append("fotos", f, f.name));
  p.pdfs.forEach((f) => fd.append("pdfs", f, f.name));
  return fd;
}

export async function listarProximos(): Promise<ProximoGestion[]> {
  const { data } = await apiClient.get<ProximoGestion[]>("/gestion/proximos");
  return data;
}

export async function crearProximo(
  p: NuevoProximo,
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const { data } = await apiClient.post<{ id: number }>("/gestion/proximos", formularioProximo(p), opcionesSubida(onProgreso));
  return data;
}

export async function editarProximo(
  id: number,
  p: NuevoProximo,
  quitar: number[],
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const fd = formularioProximo(p);
  if (quitar.length > 0) fd.append("quitar", quitar.join(","));
  const { data } = await apiClient.patch<{ id: number }>(`/gestion/proximos/${id}`, fd, opcionesSubida(onProgreso));
  return data;
}

// Solo el super admin (el back lo controla)
export async function eliminarProximo(id: number): Promise<void> {
  await apiClient.delete(`/gestion/proximos/${id}`);
}

// ---- Proyectos ----

export type EstadoProyecto = "elaboracion" | "ejecucion" | "terminado";
export type TipoEntrega = "parcial" | "final" | "render";
export type TipoArchivoProyecto = "foto" | "video" | "pdf" | "word" | "excel";

export interface ArchivoProyecto {
  id: number;
  tipo: TipoArchivoProyecto;
  nombreOriginal: string;
  mimetype: string;
  tamano: number;
  url: string; // relativa al back, con firma que vence a las 2 horas
}

export interface EntregaProyecto {
  id: number;
  tipo: TipoEntrega;
  titulo: string;
  nota: string | null;
  creadoPorNombre: string;
  created_at: string;
  editadoPorNombre?: string | null;
  editadoAt?: string | null;
  archivos: ArchivoProyecto[];
}

export interface ProyectoGestion {
  id: number;
  nombre: string;
  descripcion: string | null;
  estado: EstadoProyecto;
  fechaInicio: string | null; // YYYY-MM-DD
  fechaFin: string | null; // YYYY-MM-DD
  lat: number | null;
  lng: number | null;
  creadoPorNombre: string;
  created_at: string;
  editadoPorNombre?: string | null;
  editadoAt?: string | null;
  entregas: EntregaProyecto[]; // de la más nueva a la más vieja
}

export interface DatosProyecto {
  nombre: string;
  descripcion: string;
  estado: EstadoProyecto;
  fechaInicio: string; // "" = sin fecha
  fechaFin: string; // "" = sin fecha
  lat: number | null;
  lng: number | null;
}

export interface NuevaEntrega {
  tipo: TipoEntrega;
  titulo: string;
  nota: string;
  fotos: File[];
  videos: File[];
  pdfs: File[];
  docs: File[]; // Word y Excel
}

function formularioEntrega(e: NuevaEntrega): FormData {
  const fd = new FormData();
  fd.append("tipo", e.tipo);
  fd.append("titulo", e.titulo);
  fd.append("nota", e.nota);
  e.fotos.forEach((f) => fd.append("fotos", f, f.name));
  e.videos.forEach((f) => fd.append("videos", f, f.name));
  e.pdfs.forEach((f) => fd.append("pdfs", f, f.name));
  e.docs.forEach((f) => fd.append("docs", f, f.name));
  return fd;
}

export async function listarProyectos(): Promise<ProyectoGestion[]> {
  const { data } = await apiClient.get<ProyectoGestion[]>("/gestion/proyectos");
  return data;
}

export async function crearProyecto(p: DatosProyecto): Promise<{ id: number }> {
  const { data } = await apiClient.post<{ id: number }>("/gestion/proyectos", p);
  return data;
}

export async function editarProyecto(id: number, p: DatosProyecto): Promise<{ id: number }> {
  const { data } = await apiClient.patch<{ id: number }>(`/gestion/proyectos/${id}`, p);
  return data;
}

// Solo el super admin (el back lo controla)
export async function eliminarProyecto(id: number): Promise<void> {
  await apiClient.delete(`/gestion/proyectos/${id}`);
}

export async function crearEntrega(
  proyectoId: number,
  e: NuevaEntrega,
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const { data } = await apiClient.post<{ id: number }>(
    `/gestion/proyectos/${proyectoId}/entregas`,
    formularioEntrega(e),
    opcionesSubida(onProgreso),
  );
  return data;
}

// quitar: ids de archivos ya guardados (solo el super admin; el back lo controla)
export async function editarEntrega(
  id: number,
  e: NuevaEntrega,
  quitar: number[],
  onProgreso?: (porcentaje: number) => void,
): Promise<{ id: number }> {
  const fd = formularioEntrega(e);
  if (quitar.length > 0) fd.append("quitar", quitar.join(","));
  const { data } = await apiClient.patch<{ id: number }>(`/gestion/proyectos/entregas/${id}`, fd, opcionesSubida(onProgreso));
  return data;
}

// Solo el super admin (el back lo controla)
export async function eliminarEntrega(id: number): Promise<void> {
  await apiClient.delete(`/gestion/proyectos/entregas/${id}`);
}

// Mensaje claro a partir de un error del back
export function mensajeDeError(e: unknown, porDefecto: string): string {
  const err = e as AxiosError<{ message?: string | string[] }>;
  if (err?.response?.status === 413) return "Un archivo supera el tamaño permitido (videos hasta 100 MB; fotos hasta 10 MB; PDF hasta 10 MB, o 30 MB en Proyectos).";
  const m = err?.response?.data?.message;
  if (Array.isArray(m)) return m.join(" ");
  if (typeof m === "string" && m) return m;
  if (err?.code === "ERR_NETWORK") return "No se pudo conectar con el servidor. Revisá la conexión e intentá de nuevo.";
  return porDefecto;
}
