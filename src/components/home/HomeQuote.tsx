import { useState } from 'react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { whatsappLink } from '@/lib/site';

/** Turns a pasted material list into a ready-to-send WhatsApp message. */
const HomeQuote = () => {
  const [list, setList] = useState('');
  const message = `Hi Katta Interiors, please send me a quote for this list:\n\n${list.trim()}`;

  return (
    <section aria-labelledby="home-quote" className="bg-signal">
      <div className="wrap grid gap-8 py-12 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 id="home-quote" className="display text-4xl sm:text-5xl">Got a list from the carpenter?</h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed">
            Type or paste it here, in Hindi or English. We’ll reply on WhatsApp with one price for the whole lot.
          </p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            window.open(whatsappLink(message), '_blank', 'noopener,noreferrer');
          }}
        >
          <label htmlFor="material-list" className="mb-2 block text-lg font-semibold">Your material list</label>
          <textarea
            id="material-list"
            rows={5}
            maxLength={1500}
            required
            value={list}
            onChange={(event) => setList(event.target.value)}
            placeholder={'20 sunmica sheets, walnut 0.8mm\n40 soft close kabja\n12 drawer channel, 18 inch'}
            className="field resize-y border-gray-900 text-lg"
          />
          <button type="submit" className="btn btn-ink mt-3 h-12 w-full px-6 text-lg sm:w-auto"><WhatsAppIcon />Send on WhatsApp</button>
        </form>
      </div>
    </section>
  );
};

export default HomeQuote;
