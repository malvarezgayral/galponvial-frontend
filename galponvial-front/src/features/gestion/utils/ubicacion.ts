// src/features/gestion/utils/ubicacion.ts

export interface Punto {
  lat: number;
  lng: number;
}

function valido(lat: number, lng: number): Punto | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";

// Saca el punto de un enlace de Google Maps o de coordenadas pegadas.
// Devuelve "corto" si es un enlace acortado (maps.app.goo.gl / goo.gl), que no trae coordenadas.
export function puntoDesdeTexto(texto: string): Punto | "corto" | null {
  let t = texto.trim();
  if (!t) return null;
  try {
    t = decodeURIComponent(t);
  } catch {
    /* se usa tal cual */
  }
  // Prioridad: el marcador del lugar (!3d…!4d…), después q=/query=/ll=, después @lat,lng
  const patrones = [
    new RegExp(`!3d${NUM}!4d${NUM}`),
    new RegExp(`[?&](?:q|query|ll|destination|center)=${NUM}\\s*,\\s*${NUM}`),
    new RegExp(`@${NUM},${NUM}`),
    new RegExp(`^${NUM}\\s*[,;\\s]\\s*${NUM}$`),
  ];
  for (const re of patrones) {
    const m = t.match(re);
    if (m) {
      const p = valido(parseFloat(m[1]), parseFloat(m[2]));
      if (p) return p;
    }
  }
  if (/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(t)) return "corto";
  return null;
}

export function enlaceGoogleMaps(p: Punto): string {
  return `https://www.google.com/maps?q=${p.lat},${p.lng}`;
}

export function textoPunto(p: Punto): string {
  return `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
}
