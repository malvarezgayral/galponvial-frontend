import { useEffect, useMemo, useState } from 'react';
import type { ImagenVehiculo } from '../types';
import { urlArchivo } from '@/features/gestion/services/gestionService';

export const MAX_IMAGENES_VEHICULO = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const TIPOS_OK = ['image/jpeg', 'image/png', 'image/webp'];

interface SelectorImagenesProps {
  // Imágenes nuevas, todavía sin subir
  archivos: File[];
  onChange: (archivos: File[]) => void;
  // Imágenes que el vehículo ya tiene guardadas
  existentes?: ImagenVehiculo[];
  // Si no se pasa, las ya guardadas se ven pero no se pueden quitar
  onQuitarExistente?: (id: number) => void;
  disabled?: boolean;
}

export const SelectorImagenes: React.FC<SelectorImagenesProps> = ({
  archivos,
  onChange,
  existentes = [],
  onQuitarExistente,
  disabled = false,
}) => {
  const [aviso, setAviso] = useState<string | null>(null);

  const previas = useMemo(
    () => archivos.map((f) => URL.createObjectURL(f)),
    [archivos],
  );
  useEffect(
    () => () => {
      previas.forEach((u) => URL.revokeObjectURL(u));
    },
    [previas],
  );

  const lugares = MAX_IMAGENES_VEHICULO - existentes.length - archivos.length;

  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const elegidos = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (elegidos.length === 0) return;
    const avisos: string[] = [];
    const validos = elegidos.filter((f) => {
      if (!TIPOS_OK.includes(f.type)) {
        avisos.push('"' + f.name + '" no es JPG, PNG ni WebP.');
        return false;
      }
      if (f.size > MAX_BYTES) {
        avisos.push('"' + f.name + '" supera los 10 MB.');
        return false;
      }
      return true;
    });
    const admitidos = validos.slice(0, Math.max(lugares, 0));
    if (validos.length > admitidos.length) {
      avisos.push('Solo se admiten ' + MAX_IMAGENES_VEHICULO + ' imágenes por vehículo.');
    }
    setAviso(avisos.length > 0 ? avisos.join(' ') : null);
    if (admitidos.length > 0) onChange([...archivos, ...admitidos]);
  };

  return (
    <div className="col-span-full">
      <label className="block text-sm font-medium text-gray-700 mb-1">
        Imágenes del vehículo (máximo 3)
      </label>
      {(existentes.length > 0 || archivos.length > 0) && (
        <div className="grid grid-cols-3 gap-3 mb-2">
          {existentes.map((img) => (
            <div key={'e' + img.id} className="relative">
              <img
                src={urlArchivo(img)}
                alt="Imagen del vehículo"
                className="h-24 w-full rounded-lg object-cover border border-gray-300"
              />
              {onQuitarExistente && (
                <button
                  type="button"
                  onClick={() => onQuitarExistente(img.id)}
                  disabled={disabled}
                  title="Quitar imagen"
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs leading-none"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {archivos.map((f, i) => (
            <div key={'n' + i + f.name} className="relative">
              <img
                src={previas[i]}
                alt={f.name}
                className="h-24 w-full rounded-lg object-cover border border-blue-400"
              />
              <button
                type="button"
                onClick={() => onChange(archivos.filter((_, j) => j !== i))}
                disabled={disabled}
                title="Sacar imagen"
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-gray-700 hover:bg-gray-900 text-white text-xs leading-none"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {lugares > 0 ? (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={disabled}
          onChange={elegir}
          className="block w-full text-sm text-gray-700 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-500 file:text-white hover:file:bg-blue-600"
        />
      ) : (
        <p className="text-sm text-gray-500">Ya están las 3 imágenes.</p>
      )}
      {aviso && <p className="text-red-500 text-sm mt-1">{aviso}</p>}
      <p className="text-xs text-gray-500 mt-1">
        JPG, PNG o WebP, hasta 10 MB cada una.
      </p>
    </div>
  );
};
