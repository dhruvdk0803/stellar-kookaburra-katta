/** Shop contact details, in one place. */
export const SITE_ORIGIN = 'https://www.kattainterior.in';
export const PHONE_DISPLAY = '+91 80057 08058';
export const PHONE_LINK = 'tel:+918005708058';
const WHATSAPP_NUMBER = '918005708058';

export const whatsappLink = (message = 'Hi Katta Interiors, I have a question.') =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
