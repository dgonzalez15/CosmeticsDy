import type { ReactNode } from "react";

function IconLeaf() {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
      <path
        d="M6 14C6 8.5 10.2 4.2 15.7 4.3C15.8 9.9 11.6 14 6 14Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M9 13C11 11.2 13.2 9.1 15.1 6.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M6 14C6 18 9 20 12.5 20c4.5 0 8.3-3.6 9.2-8.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconTruck() {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
      <rect
        x="3"
        y="9"
        width="11"
        height="7"
        rx="1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M14 11h4.2l2.8 2.8V16h-7V11Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="7" cy="17" r="1.7" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18" cy="17" r="1.7" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function IconDiamond() {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
      <path
        d="M12 3 20 9 12 21 4 9 12 3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M4 9h16M12 3l3.5 6L12 21 8.5 9 12 3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
      <rect
        x="5"
        y="4"
        width="14"
        height="16"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8.2 12.3 10.6 14.7 16 9.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const features: Array<{ icon: ReactNode; title: string; description: string }> = [
  {
    icon: <IconLeaf />,
    title: "Ciencia cosmética",
    description: "Formulaciones con péptidos, ceramidas y antioxidantes en concentraciones funcionales.",
  },
  {
    icon: <IconTruck />,
    title: "Experiencia premium",
    description: "Texturas elegantes, absorción rápida y acabados limpios para uso diario.",
  },
  {
    icon: <IconDiamond />,
    title: "Asesoría personalizada",
    description: "Te guiamos por WhatsApp para construir una rutina según tu tipo de piel y objetivo.",
  },
  {
    icon: <IconCheck />,
    title: "Compra confiable",
    description: "Logística cuidada, pagos seguros y seguimiento de tu pedido en cada etapa.",
  },
];

export default function Features() {
  return (
    <div className="container feature-grid">
      {features.map((feature) => (
        <article key={feature.title} className="card card-glow">
          <div className="feature-icon" aria-hidden="true">
            {feature.icon}
          </div>
          <h3>{feature.title}</h3>
          <p className="muted">{feature.description}</p>
        </article>
      ))}
    </div>
  );
}
