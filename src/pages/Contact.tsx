import { useState } from 'react';
import { ArrowUpRight, MapPin, Phone } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { PHONE_DISPLAY, PHONE_LINK, whatsappLink } from '@/lib/site';

const EMPTY = { name: '', phone: '', email: '', message: '' };

const Contact = () => {
  const [form, setForm] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const set = (field: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [field]: value }));
    setReady(false);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const message = [
      'Hello Katta Interiors, I have a product inquiry.',
      `Name: ${form.name}`,
      `Phone: ${form.phone}`,
      ...(form.email ? [`Email: ${form.email}`] : []),
      `Message: ${form.message}`,
    ].join('\n');
    window.open(whatsappLink(message), '_blank', 'noopener,noreferrer');
    setReady(true);
  };

  const ways = [
    { href: PHONE_LINK, icon: <Phone className="h-5 w-5" />, label: 'Call', value: PHONE_DISPLAY },
    { href: whatsappLink(), icon: <WhatsAppIcon />, label: 'WhatsApp', value: PHONE_DISPLAY },
    { href: 'https://www.google.com/maps/search/?api=1&query=Jaipur,Rajasthan,India', icon: <MapPin className="h-5 w-5" />, label: 'Find us', value: 'Jaipur, Rajasthan' },
  ];

  return (
    <PageShell title="Contact">
      <div className="wrap grid gap-12 pb-20 pt-10 sm:pt-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <h1 className="display text-5xl sm:text-6xl">Talk to us</h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-gray-700">Stuck on a size, a match or a price? Call, message, or send the form and we’ll reply on WhatsApp.</p>
          <ul className="mt-8 border-t border-gray-200">
            {ways.map((way) => (
              <li key={way.label} className="border-b border-gray-200">
                <a href={way.href} {...(way.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="group flex min-h-16 items-center gap-4 py-3">
                  {way.icon}
                  <span className="min-w-0 flex-1"><span className="block text-gray-600">{way.label}</span><span className="block text-xl font-semibold leading-tight underline-offset-4 group-hover:underline">{way.value}</span></span>
                  <ArrowUpRight aria-hidden="true" className="h-5 w-5 text-gray-600" />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-md bg-gray-100 p-5 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="contact-name" className="mb-1.5 block font-medium">Your name</label><input id="contact-name" required autoComplete="name" value={form.name} onChange={set('name')} className="field" /></div>
            <div><label htmlFor="contact-phone" className="mb-1.5 block font-medium">Mobile number</label><input id="contact-phone" type="tel" required autoComplete="tel" value={form.phone} onChange={set('phone')} className="field" /></div>
          </div>
          <div><label htmlFor="contact-email" className="mb-1.5 block font-medium">Email <span className="font-normal text-gray-600">(optional)</span></label><input id="contact-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} className="field" /></div>
          <div><label htmlFor="contact-message" className="mb-1.5 block font-medium">What do you need?</label><textarea id="contact-message" required rows={6} maxLength={1500} value={form.message} onChange={set('message')} className="field resize-y" /></div>
          <button type="submit" className="btn btn-ink h-12 w-full text-lg"><WhatsAppIcon />Continue on WhatsApp</button>
          <p role="status" aria-live="polite" className="text-gray-700">{ready ? 'WhatsApp has your message ready. Press send there to reach us.' : ''}</p>
        </form>
      </div>
    </PageShell>
  );
};

export default Contact;
