import { calcularAntiguedad } from '../utils/antiguedad';
import { useState } from 'react';
import { useJurisdicciones, dependenciasPorNombre } from '@/shared/hooks/useJurisdicciones';
import { TIPO_CARGO_OPTIONS, type RegistroAdministrativoFormData } from './RegistroAdministrativoForm';
import type { ArchivoRegistroDto, TipoArchivoRegistro } from '../services/personalService';
import { useAdminPermissions } from '../../usuarios/hooks/useAdminPermissions';

interface ListadoRegistroAdministrativoProps {
  registros: RegistroAdministrativoFormData[];
  onEliminar: (index: number) => void;
  onEditar: (index: number, data: RegistroAdministrativoFormData) => void;
  archivosPorFila?: ArchivoRegistroDto[][];
  onAbrirArchivo?: (archivoId: number) => void;
  onSubirArchivo?: (index: number, tipo: TipoArchivoRegistro, file: File) => void;
  onEliminarArchivo?: (archivoId: number) => void;
}

function ArchivosTipoCelda({
  archivos,
  etiqueta,
  editando,
  onAbrir,
  onSubir,
  onEliminar,
}: {
  archivos: ArchivoRegistroDto[];
  etiqueta: string;
  editando: boolean;
  onAbrir?: (archivoId: number) => void;
  onSubir?: (file: File) => void;
  onEliminar?: (archivoId: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1 min-w-[130px]">
      {archivos.length === 0 && !editando && <span className="text-gray-400">—</span>}
      {archivos.map((a, i) => (
        <div key={a.id} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAbrir?.(a.id)}
            title={a.nombreOriginal}
            className="text-blue-600 hover:text-blue-800 hover:underline text-sm text-left whitespace-nowrap"
          >
            {archivos.length > 1 ? `${etiqueta} ${i + 1}` : etiqueta}
          </button>
          {editando && onEliminar && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Quitar el archivo "${a.nombreOriginal}"?`)) onEliminar(a.id);
              }}
              className="text-gray-400 hover:text-red-600 text-sm"
              aria-label={`Quitar ${a.nombreOriginal}`}
            >
              ×
            </button>
          )}
        </div>
      ))}
      {editando && onSubir && (
        <label className="text-xs text-blue-600 border border-blue-200 rounded px-2 py-1 cursor-pointer hover:bg-blue-50 whitespace-nowrap w-fit">
          Adjuntar
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onSubir(f);
              e.target.value = '';
            }}
          />
        </label>
      )}
    </div>
  );
}

type SituacionRevista = RegistroAdministrativoFormData['situacionRevista'];
type SituacionRevistaKey = keyof SituacionRevista;

const SITUACION_OPTIONS: { key: SituacionRevistaKey; label: string; hasHasta?: boolean }[] = [
  { key: 'plantaPermanenteDesde', label: 'Planta permanente' },
  { key: 'temporarioMensualizadoDesde', label: 'Temporario (mensualizado)' },
  { key: 'destajistaDesde', label: 'Destajista' },
  { key: 'planesEmpleoDesde', label: 'Planes de empleo' },
  { key: 'cooperativaDesde', label: 'Cooperativa' },
  { key: 'cargoTemporarioDesde', label: 'Cargo temporario', hasHasta: true },
];

function fmtFecha(f: string) {
  if (!f) return '';
  const [a, m, d] = f.slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : f;
}

function SituacionRevistaLista({ r }: { r: RegistroAdministrativoFormData }) {
  const s = r.situacionRevista;
  const items = SITUACION_OPTIONS.filter((opt) => s[opt.key]).map((opt) =>
    opt.hasHasta
      ? `${opt.label}: ${fmtFecha(s[opt.key])} a ${fmtFecha(s.cargoTemporarioHasta) || '—'}`
      : `${opt.label}: desde ${fmtFecha(s[opt.key])}`
  );
  if (items.length === 0) return <span>—</span>;
  return (
    <div className="flex flex-col gap-0.5 whitespace-nowrap">
      {items.map((txt) => (
        <span key={txt}>{txt}</span>
      ))}
    </div>
  );
}

function getSituacionKeyActual(s: SituacionRevista): SituacionRevistaKey {
  return SITUACION_OPTIONS.find((opt) => s[opt.key])?.key ?? SITUACION_OPTIONS[0].key;
}

function formatPeriodo(desde: string, hasta: string): string {
  if (!desde && !hasta) return '—';
  return `${fmtFecha(desde) || '—'} a ${fmtFecha(hasta) || '—'}`;
}

const ESTUDIOS_OPTIONS = ['Primario', 'Secundario', 'Terciario', 'Universitario'];
const TIPO_DNI_OPTIONS = ['DNI', 'LC', 'LE'];

/** Opciones de la lista; si el registro tiene un valor viejo que no está en la lista, se agrega para no perderlo. */
const conValorActual = (opciones: string[], actual: string): string[] =>
  actual && opciones.includes(actual) === false ? [actual, ...opciones] : opciones;

export default function ListadoRegistroAdministrativo({
  registros,
  onEliminar,
  onEditar,
  archivosPorFila = [],
  onAbrirArchivo,
  onSubirArchivo,
  onEliminarArchivo,
}: ListadoRegistroAdministrativoProps) {
  const { canWritePersonal, isSuperAdmin } = useAdminPermissions();
  const [filaEditando, setFilaEditando] = useState<number | null>(null);
  const [borrador, setBorrador] = useState<RegistroAdministrativoFormData | null>(null);

  if (registros.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow border border-gray-200 p-6 text-gray-400 text-sm">
        Todavía no hay registros administrativos cargados.
      </div>
    );
  }

  const handleEliminar = (index: number, nombre: string, apellido: string) => {
    const confirmado = window.confirm(
      `¿Seguro que querés eliminar el registro de ${nombre} ${apellido}?`
    );
    if (confirmado) {
      onEliminar(index);
    }
  };

  const iniciarEdicion = (index: number) => {
    setFilaEditando(index);
    setBorrador({ ...registros[index] });
  };

  const cancelarEdicion = () => {
    setFilaEditando(null);
    setBorrador(null);
  };

  const guardarEdicion = () => {
    if (filaEditando !== null && borrador) {
      onEditar(filaEditando, borrador);
      setFilaEditando(null);
      setBorrador(null);
    }
  };

  const updateBorrador = <K extends keyof RegistroAdministrativoFormData>(
    field: K,
    value: RegistroAdministrativoFormData[K]
  ) => {
    setBorrador((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const { jurisdicciones } = useJurisdicciones();

  const updateBorradorAcademicoSalud = <K extends keyof RegistroAdministrativoFormData['historialAcademicoSalud']>(
    field: K,
    value: RegistroAdministrativoFormData['historialAcademicoSalud'][K]
  ) => {
    setBorrador((prev) =>
      prev
        ? { ...prev, historialAcademicoSalud: { ...prev.historialAcademicoSalud, [field]: value } }
        : prev
    );
  };

  const updateBorradorLicenciaAnual = <K extends keyof RegistroAdministrativoFormData['licenciaAnual']>(
    field: K,
    value: RegistroAdministrativoFormData['licenciaAnual'][K]
  ) => {
    setBorrador((prev) =>
      prev ? { ...prev, licenciaAnual: { ...prev.licenciaAnual, [field]: value } } : prev
    );
  };

  const updateBorradorLicenciaConducir = <K extends keyof RegistroAdministrativoFormData['licenciaConducir']>(
    field: K,
    value: RegistroAdministrativoFormData['licenciaConducir'][K]
  ) => {
    setBorrador((prev) =>
      prev ? { ...prev, licenciaConducir: { ...prev.licenciaConducir, [field]: value } } : prev
    );
  };

  const updateBorradorSituacionTipo = (nuevaKey: SituacionRevistaKey) => {
    setBorrador((prev) => {
      if (!prev) return prev;
      const limpia: SituacionRevista = {
        plantaPermanenteDesde: '',
        temporarioMensualizadoDesde: '',
        destajistaDesde: '',
        planesEmpleoDesde: '',
        cooperativaDesde: '',
        cargoTemporarioDesde: '',
        cargoTemporarioHasta: '',
      };
      return {
        ...prev,
        situacionRevista: { ...limpia, [nuevaKey]: prev.situacionRevista[nuevaKey] || '' },
      };
    });
  };

  const updateBorradorSituacionFecha = <K extends SituacionRevistaKey>(field: K, value: string) => {
    setBorrador((prev) =>
      prev ? { ...prev, situacionRevista: { ...prev.situacionRevista, [field]: value } } : prev
    );
  };

  const inputClass =
    'border border-blue-300 rounded px-2 py-1 text-sm w-full min-w-[100px] bg-white';

  return (
    <div className="bg-white rounded-xl shadow border border-gray-200 overflow-x-auto">
      <table className="min-w-[3100px] w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Nombre</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Apellido</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Legajo</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Categoría actual</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Tipo DNI</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Número DNI</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Número CUIL</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Jurisdicción</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Dependencia</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Tipo de cargo</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Antigüedad</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Fecha de ingreso</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Estudios alcanzados</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Título</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Certificaciones</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Aptitud física</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Acto administrativo</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. anual — fecha presentada</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. anual — año</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. anual — período</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. anual — días</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. anual — asunto</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Observaciones</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Comprobante licencia</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. conducir — categoría</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Lic. conducir — período</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Comprobante conducir</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Unidad a cargo — desde</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Unidad a cargo — hasta</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Situación de revista</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {registros.map((r, index) => {
            const editando = filaEditando === index && borrador !== null;
            const fila = editando ? borrador : r;
            const situacionKeyActual = editando ? getSituacionKeyActual(fila.situacionRevista) : null;
            const situacionOptActual = situacionKeyActual
              ? SITUACION_OPTIONS.find((opt) => opt.key === situacionKeyActual)
              : null;

            return (
              <tr
                key={index}
                className={`border-b border-gray-100 last:border-0 ${
                  editando ? 'bg-blue-50' : ''
                }`}
              >
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.nombre}
                      onChange={(e) => updateBorrador('nombre', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.nombre
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.apellido}
                      onChange={(e) => updateBorrador('apellido', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.apellido
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.legajo}
                      onChange={(e) => updateBorrador('legajo', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.legajo || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.categoriaActual}
                      onChange={(e) => updateBorrador('categoriaActual', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.categoriaActual || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <select
                      value={fila.tipoDni}
                      onChange={(e) => updateBorrador('tipoDni', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Seleccionar...</option>
                      {TIPO_DNI_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    r.tipoDni || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.numeroDni}
                      onChange={(e) => updateBorrador('numeroDni', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.numeroDni || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.numeroCuil}
                      onChange={(e) => updateBorrador('numeroCuil', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.numeroCuil || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <select
                      value={fila.secretariaACargo}
                      onChange={(e) => { updateBorrador('secretariaACargo', e.target.value); updateBorrador('direccionACargo', ''); }}
                      className={inputClass}
                    >
                      <option value="">Seleccionar...</option>
                      {conValorActual(jurisdicciones.map((j) => j.nombre), fila.secretariaACargo).map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  ) : (
                    r.secretariaACargo || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <select
                      value={fila.direccionACargo}
                      onChange={(e) => updateBorrador('direccionACargo', e.target.value)}
                      disabled={fila.secretariaACargo === ''}
                      className={inputClass}
                    >
                      <option value="">Seleccionar...</option>
                      {conValorActual(dependenciasPorNombre(jurisdicciones, fila.secretariaACargo).map((d) => d.nombre), fila.direccionACargo).map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  ) : (
                    r.direccionACargo || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <select
                      value={fila.tipoCargo}
                      onChange={(e) => updateBorrador('tipoCargo', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Seleccionar...</option>
                      {TIPO_CARGO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    r.tipoCargo || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={calcularAntiguedad(fila.fechaIngreso, fila.antiguedad)}
                      readOnly={!!fila.fechaIngreso}
                      onChange={(e) => updateBorrador('antiguedad', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    calcularAntiguedad(r.fechaIngreso, r.antiguedad) || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="date"
                      value={fila.fechaIngreso}
                      onChange={(e) => updateBorrador('fechaIngreso', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    fmtFecha(r.fechaIngreso) || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <select
                      value={fila.historialAcademicoSalud.estudiosAlcanzados}
                      onChange={(e) => updateBorradorAcademicoSalud('estudiosAlcanzados', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Seleccionar...</option>
                      {ESTUDIOS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    r.historialAcademicoSalud.estudiosAlcanzados || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.historialAcademicoSalud.titulo}
                      onChange={(e) => updateBorradorAcademicoSalud('titulo', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.historialAcademicoSalud.titulo || '—'
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <ArchivosTipoCelda
                    archivos={(archivosPorFila[index] ?? []).filter((x) => x.tipo === 'certificacion')}
                    etiqueta="Certificación"
                    editando={editando}
                    onAbrir={onAbrirArchivo}
                    onSubir={onSubirArchivo ? (file) => onSubirArchivo(index, 'certificacion', file) : undefined}
                    onEliminar={onEliminarArchivo}
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <ArchivosTipoCelda
                    archivos={(archivosPorFila[index] ?? []).filter((x) => x.tipo === 'aptitud')}
                    etiqueta="Aptitud"
                    editando={editando}
                    onAbrir={onAbrirArchivo}
                    onSubir={onSubirArchivo ? (file) => onSubirArchivo(index, 'aptitud', file) : undefined}
                    onEliminar={onEliminarArchivo}
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <ArchivosTipoCelda
                    archivos={(archivosPorFila[index] ?? []).filter((x) => x.tipo === 'acto')}
                    etiqueta="Acto"
                    editando={editando}
                    onAbrir={onAbrirArchivo}
                    onSubir={onSubirArchivo ? (file) => onSubirArchivo(index, 'acto', file) : undefined}
                    onEliminar={onEliminarArchivo}
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="date"
                      value={fila.licenciaAnual.fechaPresentada}
                      onChange={(e) => updateBorradorLicenciaAnual('fechaPresentada', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    fmtFecha(r.licenciaAnual.fechaPresentada) || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.licenciaAnual.anio}
                      onChange={(e) => updateBorradorLicenciaAnual('anio', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.licenciaAnual.anio || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <div className="flex gap-1">
                      <input
                        type="date"
                        value={fila.licenciaAnual.periodoDesde}
                        onChange={(e) => updateBorradorLicenciaAnual('periodoDesde', e.target.value)}
                        className={inputClass}
                      />
                      <input
                        type="date"
                        value={fila.licenciaAnual.periodoHasta}
                        onChange={(e) => updateBorradorLicenciaAnual('periodoHasta', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  ) : (
                    formatPeriodo(r.licenciaAnual.periodoDesde, r.licenciaAnual.periodoHasta)
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.licenciaAnual.dias}
                      onChange={(e) => updateBorradorLicenciaAnual('dias', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.licenciaAnual.dias || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.licenciaAnual.asunto}
                      onChange={(e) => updateBorradorLicenciaAnual('asunto', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.licenciaAnual.asunto || '—'
                  )}
                </td>
                <td
                  className={editando ? 'px-3 py-2' : 'px-3 py-2 whitespace-nowrap max-w-[240px] truncate'}
                  title={editando ? undefined : r.licenciaAnual.observaciones}
                >
                  {editando ? (
                    <input
                      type="text"
                      value={fila.licenciaAnual.observaciones}
                      onChange={(e) => updateBorradorLicenciaAnual('observaciones', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.licenciaAnual.observaciones || '—'
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <ArchivosTipoCelda
                    archivos={(archivosPorFila[index] ?? []).filter((x) => x.tipo === 'licencia_anual')}
                    etiqueta="Comprobante"
                    editando={editando}
                    onAbrir={onAbrirArchivo}
                    onSubir={onSubirArchivo ? (file) => onSubirArchivo(index, 'licencia_anual', file) : undefined}
                    onEliminar={onEliminarArchivo}
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="text"
                      value={fila.licenciaConducir.categoria}
                      onChange={(e) => updateBorradorLicenciaConducir('categoria', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    r.licenciaConducir.categoria || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <div className="flex gap-1">
                      <input
                        type="date"
                        value={fila.licenciaConducir.periodoDesde}
                        onChange={(e) => updateBorradorLicenciaConducir('periodoDesde', e.target.value)}
                        className={inputClass}
                      />
                      <input
                        type="date"
                        value={fila.licenciaConducir.periodoHasta}
                        onChange={(e) => updateBorradorLicenciaConducir('periodoHasta', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  ) : (
                    formatPeriodo(r.licenciaConducir.periodoDesde, r.licenciaConducir.periodoHasta)
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <ArchivosTipoCelda
                    archivos={(archivosPorFila[index] ?? []).filter((x) => x.tipo === 'licencia_conducir')}
                    etiqueta="Comprobante"
                    editando={editando}
                    onAbrir={onAbrirArchivo}
                    onSubir={onSubirArchivo ? (file) => onSubirArchivo(index, 'licencia_conducir', file) : undefined}
                    onEliminar={onEliminarArchivo}
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="date"
                      value={fila.unidadACargoDesde}
                      onChange={(e) => updateBorrador('unidadACargoDesde', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    fmtFecha(r.unidadACargoDesde) || '—'
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {editando ? (
                    <input
                      type="date"
                      value={fila.unidadACargoHasta}
                      onChange={(e) => updateBorrador('unidadACargoHasta', e.target.value)}
                      className={inputClass}
                    />
                  ) : (
                    fmtFecha(r.unidadACargoHasta) || '—'
                  )}
                </td>
                <td className="px-3 py-2 align-top" style={editando ? { minWidth: 170 } : undefined}>
                  {editando && situacionKeyActual ? (
                    <div className="flex flex-col gap-1">
                      <select
                        value={situacionKeyActual}
                        onChange={(e) =>
                          updateBorradorSituacionTipo(e.target.value as SituacionRevistaKey)
                        }
                        className={inputClass}
                      >
                        {SITUACION_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={fila.situacionRevista[situacionKeyActual]}
                        onChange={(e) => updateBorradorSituacionFecha(situacionKeyActual, e.target.value)}
                        className={inputClass}
                        placeholder="Desde"
                      />
                      {situacionOptActual?.hasHasta && (
                        <input
                          type="date"
                          value={fila.situacionRevista.cargoTemporarioHasta}
                          onChange={(e) =>
                            updateBorradorSituacionFecha('cargoTemporarioHasta', e.target.value)
                          }
                          className={inputClass}
                          placeholder="Hasta"
                        />
                      )}
                    </div>
                  ) : (
                    <SituacionRevistaLista r={r} />
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-right align-top">
                  <div className="flex justify-end gap-2">
                    {editando ? (
                      <>
                        <button
                          type="button"
                          onClick={guardarEdicion}
                          className="text-white bg-blue-600 hover:bg-blue-700 text-sm font-medium rounded px-3 py-1 transition-colors"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={cancelarEdicion}
                          className="text-gray-600 hover:text-gray-800 text-sm font-medium border border-gray-300 rounded px-3 py-1 hover:bg-gray-50 transition-colors"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        {canWritePersonal() && (
                        <button
                          type="button"
                          onClick={() => iniciarEdicion(index)}
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium border border-blue-200 rounded px-3 py-1 hover:bg-blue-50 transition-colors"
                        >
                          Editar
                        </button>
                        )}
                        {isSuperAdmin() && (
                        <button
                          type="button"
                          onClick={() => handleEliminar(index, r.nombre, r.apellido)}
                          className="text-red-600 hover:text-red-800 text-sm font-medium border border-red-200 rounded px-3 py-1 hover:bg-red-50 transition-colors"
                        >
                          Eliminar
                        </button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
