import Link from "next/link";
import { buildWhatsAppUrl } from "../lib/whatsapp";

const whatsappUrl = buildWhatsAppUrl(
  "Hola DyCosmetic, quiero recibir asesoría personalizada para mi rutina."
);

export default function WhatsAppButton() {
  return (
    <Link
      href={whatsappUrl}
      className="whatsapp-button"
      target="_blank"
      rel="noreferrer"
      aria-label="Hablar por WhatsApp con DyCosmetic"
    >
      <svg
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        className="whatsapp-icon"
      >
        <path
          fill="currentColor"
          d="M20.5 3.5a11.8 11.8 0 0 0-16.7 0A11.4 11.4 0 0 0 2 11.7 11.3 11.3 0 0 0 3.7 18L2 22l4.2-1.6a11.7 11.7 0 0 0 5.5 1.4h.1c3.1 0 6.1-1.2 8.3-3.4a11.5 11.5 0 0 0 3.4-8.2 11.4 11.4 0 0 0-3.3-8.2ZM12 20.6a9.7 9.7 0 0 1-4.9-1.3l-.4-.2-2.5 1 1-2.4-.2-.4a9.6 9.6 0 0 1-1.3-4.8c0-5.3 4.3-9.5 9.6-9.5 2.5 0 4.9 1 6.7 2.7a9.3 9.3 0 0 1 2.8 6.7 9.4 9.4 0 0 1-9.6 9.6Zm5.3-6.8c-.3-.2-1.8-.9-2-.9-.2 0-.3-.1-.4.1l-.6.7c-.1.1-.2.1-.4 0-.2-.1-1.5-.5-2.9-1.8a11.8 11.8 0 0 1-2-2.4c-.1-.2 0-.3.1-.4l.5-.5.2-.4V8a.6.6 0 0 0-.2-.4l-.5-.7c-.2-.3-.4-.3-.6-.3l-.5-.1c-.2 0-.5.1-.7.3-.2.2-.8.8-.8 2 0 1.2.8 2.3 1 2.5l.1.1c1 1.6 2.5 2.9 4.3 3.7.4.2.8.3 1.1.4.5.1 1 .1 1.4.1.4 0 1.2-.5 1.3-1 .1-.5.1-.9 0-1 0-.1-.1-.1-.2-.2Z"
        />
      </svg>
      <span className="whatsapp-label">Asesoría WhatsApp</span>
    </Link>
  );
}
