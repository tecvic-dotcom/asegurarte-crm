import "../tema-grafito.css";

/** Envuelve /libro y sus páginas legales para encender la paleta Grafito (ver app/tema-grafito.css). */
export default function LibroLayout({ children }: { children: React.ReactNode }) {
  return <div className="tema-grafito">{children}</div>;
}
