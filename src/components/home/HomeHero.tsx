import { Link } from 'react-router-dom';
import { categoryShopUrl } from '@/lib/catalog';
import { whatsappLink } from '@/lib/site';
import { cn } from '@/lib/utils';

// `tone` is the photo's own average colour, shown until it has loaded.
const WALL = [
  { slug: 'digital-lock', name: 'Digital locks', photo: 'lock', tone: '#37291e' },
  { slug: 'lighting', name: 'Lighting', photo: 'lighting', tone: '#584838' },
  { slug: 'kitchen-hardware', name: 'Kitchen fittings', photo: 'kitchen', tone: '#403d39' },
  { slug: 'fans', name: 'Fans', photo: 'fans', tone: '#7e746c' },
  { slug: 'apollo-cpvc-fittings-pipes', name: 'Pipes & fittings', photo: 'pipes', tone: '#7c6d5f' },
  { slug: 'sunmica', name: 'Laminates', photo: 'laminates', tone: '#544839' },
  { slug: 'furniture-fitting', name: 'Hinges & channels', photo: 'hardware', tone: '#2b2824' },
  { slug: 'switches-and-accessories', name: 'Switches', photo: 'switch', tone: '#2f3031' },
  { slug: 'louvers-panels', name: 'Louvers', photo: 'louvers', tone: '#44494c' },
];

/** What the shop sells, in photographs of the real products. */
const HomeHero = () => (
  <section aria-labelledby="home-title" className="grid grid-cols-[minmax(0,1fr)] bg-gray-900 text-white [container-type:inline-size] lg:h-[clamp(34rem,calc(100dvh-10rem),46rem)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
    <div className="flex flex-col justify-center px-4 py-10 sm:px-6 sm:py-14 lg:py-10 lg:pl-[max(2rem,calc((100cqw-1360px)/2+2rem))] lg:pr-12">
      <h1 id="home-title" className="display text-[clamp(2.625rem,11.5vw,4rem)] lg:text-[clamp(2.875rem,4.6vw,4.5rem)]">
        From the front door lock to the last switch.
      </h1>
      <p className="mt-5 max-w-md text-pretty text-lg leading-relaxed text-gray-300 lg:mt-6">
        Finish your home from one shop. Laminates, lights, fans, kitchen fittings and pipes from Havells, Dorset, Ebco, Apollo and more, with free delivery on every order.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/shop" className="btn h-12 bg-white px-6 text-lg text-gray-900 [@media(hover:hover)]:hover:bg-gray-200">Shop all products</Link>
        <a
          href={whatsappLink('Hi Katta Interiors, I would like a quote for this material list:')}
          target="_blank"
          rel="noopener noreferrer"
          className="btn h-12 border border-gray-500 px-6 text-lg text-white [@media(hover:hover)]:hover:border-white"
        >
          Get a price on WhatsApp
        </a>
      </div>
    </div>

    <ul aria-label="Main departments" className="grid min-h-0 grid-cols-2 gap-0.5 sm:grid-cols-4 lg:grid-rows-3">
      {WALL.map((item, index) => (
        <li key={item.slug} className={cn('min-h-0', index === 0 ? 'col-span-2 aspect-[4/3] sm:row-span-2 sm:aspect-auto' : 'aspect-[4/3] sm:aspect-square lg:aspect-auto')}>
          <Link to={categoryShopUrl(item.slug)} style={{ backgroundColor: item.tone }} className="group relative block h-full overflow-hidden outline-offset-[-4px] focus-visible:outline-white">
            <img
              src={`/images/home/photo/${item.photo}-tile.webp`}
              alt=""
              decoding="async"
              {...(index === 0 ? { fetchpriority: 'high' } : {})}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out [@media(hover:hover)]:group-hover:scale-[1.04]"
            />
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent" />
            <span className={cn('absolute bottom-3 left-3.5 right-3 font-semibold leading-tight sm:left-4', index === 0 ? 'text-xl lg:bottom-5 lg:left-6 lg:text-2xl' : 'text-base lg:text-[1.0625rem]')}>{item.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

export default HomeHero;
