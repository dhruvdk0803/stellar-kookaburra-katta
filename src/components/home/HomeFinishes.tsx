import { Link } from 'react-router-dom';
import { whatsappLink } from '@/lib/site';
import SectionHeading from './SectionHeading';

// Words that appear in the laminate names, so each link is a working search.
const FINISHES = [
  { label: 'Walnut', search: 'walnut', file: '1659-sf-mochoa' },
  { label: 'Teak', search: 'teak', file: '1646-bm-glasgow-teak' },
  { label: 'Travertine', search: 'travertine', file: '1616-st-gold-travertine' },
  { label: 'Calcutta marble', search: 'calcutta', file: '1621-hg-black-calcutta' },
  { label: 'Alpine grey', search: 'alpine', file: '1628-sf-light-alpine' },
  { label: 'Green', search: 'green', file: '1024-st-pista-green' },
];

const HomeFinishes = () => (
  <section aria-labelledby="home-finishes" className="bg-gray-100 py-12 sm:py-16 lg:py-20">
    <div className="wrap">
      <SectionHeading
        id="home-finishes"
        title="Which look suits your room?"
        text={(
          <>
            Choose a wood, stone or colour and see the laminates in it. Not sure what will match?{' '}
            <a href={whatsappLink('Hi Katta Interiors, please help me choose a laminate. I will send a photo of my room.')} target="_blank" rel="noopener noreferrer" className="link">Send us a photo of the room</a>
          </>
        )}
        to="/shop?category=sunmica"
        linkLabel="All laminates"
      />
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {FINISHES.map((finish) => (
          <li key={finish.search}>
            <Link
              to={`/shop?category=sunmica&search=${finish.search}`}
              className="group relative block aspect-[4/5] overflow-hidden rounded-md lg:aspect-[1/2]"
            >
              <img
                src={`/images/home/sheets/${finish.file}.webp`}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-[1.04]"
              />
              <span className="absolute bottom-0 left-0 rounded-tr-md bg-white px-3 py-2 text-base font-semibold leading-none text-gray-900">{finish.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default HomeFinishes;
