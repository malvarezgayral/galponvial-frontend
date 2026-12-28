import { apiClient } from "@/services/api";

export interface FotoGaleria {
  id: number;
  nombreOriginal: string;
  url: string; // relativa al back, con firma que vence a las 2 horas
}

export interface AlbumGaleria {
  id: number;
  titulo: string;
  fecha: string; // YYYY-MM-DD
  creadoPorNombre: string;
  fotos: FotoGaleria[];
}

export async function listarAlbumes(): Promise<AlbumGaleria[]> {
  const { data } = await apiClient.get<AlbumGaleria[]>("/galeria/albumes");
  return data;
}

export async function crearAlbum(titulo: string, fecha: string): Promise<{ id: number }> {
  const { data } = await apiClient.post<{ id: number }>("/galeria/albumes", { titulo, fecha });
  return data;
}

// De a una foto por envío, para no chocar con el límite de tamaño del servidor
export async function subirFoto(albumId: number, foto: File): Promise<void> {
  const fd = new FormData();
  fd.append("fotos", foto, foto.name);
  await apiClient.post(`/galeria/albumes/${albumId}/fotos`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function eliminarFoto(id: number): Promise<void> {
  await apiClient.delete(`/galeria/fotos/${id}`);
}

export async function eliminarAlbum(id: number): Promise<void> {
  await apiClient.delete(`/galeria/albumes/${id}`);
}
