import WhatsAppIcon from '@/components/WhatsAppIcon';
import { whatsappLink } from '@/lib/site';

/** Desktop only: on phones the same link lives in the menu, footer and product pages. */
const WhatsAppButton = () => (
  <a
    href={whatsappLink()}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Chat on WhatsApp"
    className="fixed bottom-4 right-4 z-30 hidden h-12 w-12 items-center justify-center rounded-full bg-[#1fa855] text-white shadow-[0_6px_18px_-4px_rgba(20,20,18,0.4)] transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-95 lg:flex"
  >
    <WhatsAppIcon className="h-6 w-6" />
  </a>
);

export default WhatsAppButton;
