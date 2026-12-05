import "./tema-brasa.css";

/** Envuelve /libro y sus páginas legales para encender la paleta Zafiro/Perla/Brasa (ver tema-brasa.css). */
export default function LibroLayout({ children }: { children: React.ReactNode }) {
  return <div className="tema-brasa">{children}</div>;
}
