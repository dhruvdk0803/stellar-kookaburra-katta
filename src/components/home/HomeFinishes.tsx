import { Link } from 'react-router-dom';
import SectionHeading from './SectionHeading';

// Words that appear in the laminate names, so each link is a working search.
const FINISHES = [
  { label: 'Walnut', search: 'walnut', file: '1659-sf-mochoa', light: false },
  { label: 'Teak', search: 'teak', file: '1646-bm-glasgow-teak', light: true },
  { label: 'Travertine', search: 'travertine', file: '1616-st-gold-travertine', light: true },
  { label: 'Calcutta marble', search: 'calcutta', file: '1621-hg-black-calcutta', light: true },
  { label: 'Alpine grey', search: 'alpine', file: '1628-sf-light-alpine', light: true },
  { label: 'Green', search: 'green', file: '1024-st-pista-green', light: true },
];

const HomeFinishes = () => (
  <section aria-labelledby="home-finishes" className="bg-gray-100 py-12 sm:py-16">
    <div className="wrap">
      <SectionHeading id="home-finishes" title="Pick a laminate by its look" to="/shop?category=sunmica" linkLabel="All laminates" />
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {FINISHES.map((finish) => (
          <li key={finish.search}>
            <Link
              to={`/shop?category=sunmica&search=${finish.search}`}
              className={`group relative block aspect-[4/5] overflow-hidden lg:aspect-[1/2] ${finish.light ? 'text-gray-900' : 'text-white'}`}
            >
              <img
                src={`/images/home/sheets/${finish.file}.webp`}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-[1.04]"
              />
              <span className="absolute bottom-0 left-0 bg-white px-3 py-2 text-lg font-semibold leading-none text-gray-900">{finish.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default HomeFinishes;
