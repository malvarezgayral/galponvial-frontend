export function calcularAntiguedad(fechaIngreso?: string | null, respaldo?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaIngreso ?? '');
  if (!m) return respaldo ?? '';
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const hoy = new Date();
  let anios = hoy.getFullYear() - anio;
  if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) anios--;
  if (anios < 0) return respaldo ?? '';
  if (anios === 0) return 'Menos de 1 año';
  return anios === 1 ? '1 año' : `${anios} años`;
}
