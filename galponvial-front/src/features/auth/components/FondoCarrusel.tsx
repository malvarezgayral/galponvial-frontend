import { useEffect, useState } from 'react';

// posicion: qué parte de la foto se prioriza cuando la pantalla la recorta
const FOTOS = [
  { src: '/fondo-1.jpg', posicion: 'center 60%' },
  { src: '/fondo-2.jpg', posicion: 'center 70%' },
  { src: '/fondo-3.jpg', posicion: 'center 55%' },
  { src: '/fondo-4.jpg', posicion: 'center 60%' },
];
const DURACION_MS = 6000;

export function FondoCarrusel() {
  const [actual, setActual] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setActual((i) => (i + 1) % FOTOS.length), DURACION_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div aria-hidden="true" className="absolute inset-0">
      {FOTOS.map((foto, i) => (
        <div
          key={foto.src}
          className={`absolute inset-0 bg-cover transition-opacity duration-1000 ${i === actual ? 'opacity-100' : 'opacity-0'}`}
          style={{ backgroundImage: `url('${foto.src}')`, backgroundPosition: foto.posicion }}
        />
      ))}
    </div>
  );
}
