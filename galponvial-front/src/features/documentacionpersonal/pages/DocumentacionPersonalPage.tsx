import { useCallback, useEffect, useState } from 'react';
import PersonalDocumentacionForm, {
  type PersonalDocumentacionFormData,
} from '../components/PersonalDocumentacionForm';
import ListadoDocumentacionPersonal from '../components/ListadoDocumentacionPersonal';
import HistorialDocumentacionPersonal from '../components/HistorialDocumentacionPersonal';
import RegistroAdministrativoForm, {
  type RegistroAdministrativoFormData,
} from '../components/RegistroAdministrativoForm';
import ListadoRegistroAdministrativo from '../components/ListadoRegistroAdministrativo';
import HistorialRegistroAdministrativo from '../components/HistorialRegistroAdministrativo';
import { useAdminPermissions } from '../../usuarios/hooks/useAdminPermissions';
import {
  documentacionService,
  registroService,
  documentacionToForm,
  registroToForm,
  type DocumentacionPersonalDto,
  type RegistroAdministrativoDto,
  archivosPersonalService,
  type ArchivoPersonalDto,
  type TipoArchivoPersonal,
  registroArchivosService,
  type ArchivoRegistroDto,
  type TipoArchivoRegistro,
} from '../services/personalService';

type Vista =
  | 'agregar-doc'
  | 'listado-doc'
  | 'historial-doc'
  | 'agregar-registro'
  | 'listado-registro'
  | 'historial-registro';

const mensajeError = (e: unknown): string => {
  const m = (e as { response?: { data?: { message?: string | string[] } } })
    ?.response?.data?.message;
  if (Array.isArray(m)) return m.join('. ');
  if (typeof m === 'string') return m;
  return 'No se pudo completar la operación. Intentá de nuevo.';
};

const DocumentacionPersonalPage = () => {
  const { canWritePersonal } = useAdminPermissions();
  const puedeEscribir = canWritePersonal();

  const [vista, setVista] = useState<Vista>(
    puedeEscribir ? 'agregar-doc' : 'listado-doc'
  );
  const [docs, setDocs] = useState<DocumentacionPersonalDto[]>([]);
  const [regs, setRegs] = useState<RegistroAdministrativoDto[]>([]);
  const [archivos, setArchivos] = useState<ArchivoPersonalDto[]>([]);
  const [archivosReg, setArchivosReg] = useState<ArchivoRegistroDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [d, r, a, ar] = await Promise.all([
        documentacionService.getAll(),
        registroService.getAll(),
        archivosPersonalService.listar().catch(() => [] as ArchivoPersonalDto[]),
        registroArchivosService.listar().catch(() => [] as ArchivoRegistroDto[]),
      ]);
      setDocs(d);
      setRegs(r);
      setArchivos(a);
      setArchivosReg(ar);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const pendientesDeForm = (
    d: PersonalDocumentacionFormData
  ): { tipo: TipoArchivoPersonal; file: File }[] => [
    ...(d.fotoDni ? [{ tipo: 'dni' as const, file: d.fotoDni }] : []),
    ...(d.archivoCuil ? [{ tipo: 'cuil' as const, file: d.archivoCuil }] : []),
    ...d.historialAcademico.certificados.map((file) => ({ tipo: 'certificado' as const, file })),
  ];

  // Sube los archivos de a uno; devuelve los que fallaron (nombre y motivo)
  const subirArchivos = async (
    id: number | undefined,
    pendientes: { tipo: TipoArchivoPersonal; file: File }[]
  ): Promise<string[]> => {
    if (id === undefined) return pendientes.map((p) => p.file.name);
    const fallidos: string[] = [];
    for (const p of pendientes) {
      try {
        await archivosPersonalService.subir(id, p.tipo, p.file);
      } catch (e) {
        fallidos.push(`${p.file.name} (${mensajeError(e)})`);
      }
    }
    return fallidos;
  };

  const handleAbrirArchivo = async (archivoId: number) => {
    setError(null);
    try {
      await archivosPersonalService.abrir(archivoId);
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const handleSubirArchivo = async (index: number, tipo: TipoArchivoPersonal, file: File) => {
    setError(null);
    const fallidos = await subirArchivos(docs[index]?.id, [{ tipo, file }]);
    if (fallidos.length > 0) setError(`No se pudo subir: ${fallidos.join('; ')}`);
    await cargar();
  };

  const handleEliminarArchivo = async (archivoId: number) => {
    setError(null);
    try {
      await archivosPersonalService.eliminar(archivoId);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const handleGuardarDocumentacion = async (data: PersonalDocumentacionFormData) => {
    setError(null);
    try {
      const creado = await documentacionService.create(data);
      const fallidos = await subirArchivos(creado.id, pendientesDeForm(data));
      await cargar();
      setVista('listado-doc');
      if (fallidos.length > 0) {
        setError(
          `Se guardó la documentación, pero no se pudieron subir estos archivos: ${fallidos.join('; ')}`
        );
      }
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const handleEditarDocumentacion = async (
    index: number,
    data: PersonalDocumentacionFormData
  ) => {
    setError(null);
    const id = docs[index]?.id;
    if (id === undefined) return;
    try {
      await documentacionService.update(id, data);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const handleEliminarDocumentacion = async (index: number) => {
    setError(null);
    const id = docs[index]?.id;
    if (id === undefined) return;
    try {
      await documentacionService.remove(id);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const pendientesDeRegistro = (
    d: RegistroAdministrativoFormData
  ): { tipo: TipoArchivoRegistro; file: File }[] => [
    ...d.historialAcademicoSalud.certificaciones.map((file) => ({ tipo: 'certificacion' as const, file })),
    ...d.historialAcademicoSalud.aptitudFisicaExamenes.map((file) => ({ tipo: 'aptitud' as const, file })),
    ...d.historialAcademicoSalud.actoAdministrativo.map((file) => ({ tipo: 'acto' as const, file })),
    ...d.licenciaAnual.comprobante.map((file) => ({ tipo: 'licencia_anual' as const, file })),
    ...d.licenciaConducir.comprobante.map((file) => ({ tipo: 'licencia_conducir' as const, file })),
  ];

  const subirArchivosRegistro = async (
    id: number | undefined,
    pendientes: { tipo: TipoArchivoRegistro; file: File }[]
  ): Promise<string[]> => {
    if (id === undefined) return pendientes.map((p) => p.file.name);
    const fallidos: string[] = [];
    for (const p of pendientes) {
      try {
        await registroArchivosService.subir(id, p.tipo, p.file);
      } catch (e) {
        fallidos.push(`${p.file.name} (${mensajeError(e)})`);
      }
    }
    return fallidos;
  };

  const handleAbrirArchivoRegistro = async (archivoId: number) => {
    setError(null);
    try {
      await registroArchivosService.abrir(archivoId);
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const handleSubirArchivoRegistro = async (index: number, tipo: TipoArchivoRegistro, file: File) => {
    setError(null);
    const fallidos = await subirArchivosRegistro(regs[index]?.id, [{ tipo, file }]);
    if (fallidos.length > 0) setError(`No se pudo subir: ${fallidos.join('; ')}`);
    await cargar();
  };

  const handleEliminarArchivoRegistro = async (archivoId: number) => {
    setError(null);
    try {
      await registroArchivosService.eliminar(archivoId);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const handleGuardarRegistro = async (data: RegistroAdministrativoFormData) => {
    setError(null);
    try {
      const creado = await registroService.create(data);
      const fallidos = await subirArchivosRegistro(creado.id, pendientesDeRegistro(data));
      await cargar();
      setVista('listado-registro');
      if (fallidos.length > 0) {
        setError(
          `Se guardó el registro, pero no se pudieron subir estos archivos: ${fallidos.join('; ')}`
        );
      }
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const handleEditarRegistro = async (
    index: number,
    data: RegistroAdministrativoFormData
  ) => {
    setError(null);
    const id = regs[index]?.id;
    if (id === undefined) return;
    try {
      await registroService.update(id, data);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const handleEliminarRegistro = async (index: number) => {
    setError(null);
    const id = regs[index]?.id;
    if (id === undefined) return;
    try {
      await registroService.remove(id);
    } catch (e) {
      setError(mensajeError(e));
    }
    await cargar();
  };

  const todosLosBotones: { key: Vista; label: string; escritura?: boolean }[] = [
    { key: 'agregar-doc', label: 'Agregar Documentación Personal', escritura: true },
    { key: 'listado-doc', label: 'Listado Documentación Personal' },
    { key: 'historial-doc', label: 'Historial Documentación Personal' },
    { key: 'agregar-registro', label: 'Agregar Registro Administrativo', escritura: true },
    { key: 'listado-registro', label: 'Listado Registro Administrativo' },
    { key: 'historial-registro', label: 'Historial Registro Administrativo' },
  ];
  const botones = todosLosBotones.filter((b) => !b.escritura || puedeEscribir);

  const docsForm = docs.map(documentacionToForm);
  const regsForm = regs.map(registroToForm);

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Listado Personal de la Dirección Vial</h1>

        <div className="flex flex-nowrap gap-6 mt-4 overflow-x-auto pb-2">
          {[
            { titulo: 'Documentación Personal', grupo: botones.filter((b) => b.key.endsWith('-doc')) },
            { titulo: 'Registro Administrativo', grupo: botones.filter((b) => b.key.endsWith('-registro')) },
          ].map(({ titulo, grupo }, i) => (
            <div key={titulo} className={i > 0 ? 'border-l border-gray-300 pl-6' : ''}>
              <h2 className="text-lg font-bold text-gray-900 mb-2 whitespace-nowrap">{titulo}</h2>
              <div className="flex flex-nowrap gap-3">
                {grupo.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setVista(key)}
                    className={`px-5 py-2 rounded-lg text-white font-medium transition-colors whitespace-nowrap ${
                      vista === key ? 'bg-[#0062e3]' : 'bg-gray-400 hover:bg-gray-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {cargando && <p className="text-sm text-gray-500">Cargando...</p>}

      {vista === 'agregar-doc' && puedeEscribir && (
        <PersonalDocumentacionForm
          onCancel={() => setVista('listado-doc')}
          onSubmit={handleGuardarDocumentacion}
        />
      )}
      {vista === 'listado-doc' && (
        <ListadoDocumentacionPersonal
          registros={docsForm}
          archivosPorFila={docs.map((d) => archivos.filter((x) => x.documentacionId === d.id))}
          onAbrirArchivo={handleAbrirArchivo}
          onSubirArchivo={puedeEscribir ? handleSubirArchivo : undefined}
          onEliminarArchivo={puedeEscribir ? handleEliminarArchivo : undefined}
          onEliminar={handleEliminarDocumentacion}
          onEditar={handleEditarDocumentacion}
        />
      )}
      {vista === 'historial-doc' && (
        <HistorialDocumentacionPersonal registros={docsForm} />
      )}
      {vista === 'agregar-registro' && puedeEscribir && (
        <RegistroAdministrativoForm
          onCancel={() => setVista('listado-registro')}
          onSubmit={handleGuardarRegistro}
        />
      )}
      {vista === 'listado-registro' && (
        <ListadoRegistroAdministrativo
          registros={regsForm}
          archivosPorFila={regs.map((x) => archivosReg.filter((y) => y.registroId === x.id))}
          onAbrirArchivo={handleAbrirArchivoRegistro}
          onSubirArchivo={puedeEscribir ? handleSubirArchivoRegistro : undefined}
          onEliminarArchivo={puedeEscribir ? handleEliminarArchivoRegistro : undefined}
          onEliminar={handleEliminarRegistro}
          onEditar={handleEditarRegistro}
        />
      )}
      {vista === 'historial-registro' && (
        <HistorialRegistroAdministrativo registros={regsForm} />
      )}
    </div>
  );
};

export default DocumentacionPersonalPage;
