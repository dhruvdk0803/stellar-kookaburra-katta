import { useState } from 'react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { whatsappLink } from '@/lib/site';

/** Turns a pasted material list into a ready-to-send WhatsApp message. */
const HomeQuote = () => {
  const [list, setList] = useState('');
  const message = `Hi Katta Interiors, please send me a quote for this list:\n\n${list.trim()}`;

  return (
    <section aria-labelledby="home-quote" className="bg-white">
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-9 py-12 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <div>
            <h2 id="home-quote" className="display text-[2.25rem] sm:text-5xl">Kaam chal raha hai? Send us the list.</h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-gray-700">
              Skip the rounds of the market. Type or paste what your carpenter or electrician has asked for, in Hindi or English, and we’ll reply on WhatsApp with one price for everything.
            </p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            window.open(whatsappLink(message), '_blank', 'noopener,noreferrer');
          }}
          className="rounded-md bg-gray-100 p-5 sm:p-7"
        >
          <label htmlFor="material-list" className="block text-lg font-semibold">Your list</label>
          <textarea
            id="material-list"
            rows={6}
            maxLength={1500}
            required
            value={list}
            onChange={(event) => setList(event.target.value)}
            placeholder={'20 sunmica sheets, walnut 0.8mm\n40 soft close kabja\n12 drawer channel, 18 inch\n6 ceiling fans\n1 digital lock, main door'}
            // Ruled like the page the list usually comes on; the lines scroll with the writing.
            className="mt-3 block w-full resize-y border-0 border-t border-gray-300 bg-[repeating-linear-gradient(transparent_0_2.375rem,#c8c8c1_2.375rem_2.4375rem)] bg-local py-0 text-lg leading-[2.4375rem] placeholder:text-gray-500 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-900"
          />
          <button type="submit" className="btn btn-signal mt-5 h-[3.25rem] w-full px-6 text-lg"><WhatsAppIcon />Get a price on WhatsApp</button>
        </form>
      </div>
    </section>
  );
};

export default HomeQuote;
