import { Link } from 'react-router-dom';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { useCategoryTree } from '@/hooks/useCatalog';
import { whatsappLink } from '@/lib/site';
import SheetRack from './SheetRack';

const HomeHero = () => {
  const { data: tree } = useCategoryTree();
  const count = tree?.reduce((sum, root) => sum + root.productCount, 0);

  return (
    <section aria-labelledby="home-title" className="grid [container-type:inline-size] border-b border-gray-200 lg:h-[min(38rem,calc(100dvh-11.5rem))] lg:min-h-[30rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col justify-center px-4 py-9 sm:px-6 lg:py-10 lg:pl-[max(2rem,calc((100cqw-1360px)/2+2rem))] lg:pr-12">
        <h1 id="home-title" className="display text-[clamp(3rem,13.5vw,4.5rem)] leading-[0.9] lg:text-[clamp(3.5rem,5.6vw,5.5rem)]">
          Kaam chal raha hai.
        </h1>
        <p className="mt-5 max-w-md text-pretty text-lg leading-relaxed text-gray-700 sm:text-xl sm:leading-relaxed">
          Laminates, louvers, hinges, switches, lights and pipes for the job you’re on.
          {count ? ` ${count.toLocaleString('en-IN')} products` : ' Everything'} from one shop in Jaipur, with free shipping.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/shop" className="btn btn-signal h-12 px-6 text-lg">Shop materials</Link>
          <a href={whatsappLink('Hi Katta Interiors, I would like a quote for this material list:')} target="_blank" rel="noopener noreferrer" className="btn btn-line h-12 px-5 text-lg">
            <WhatsAppIcon />Send a list
          </a>
        </div>
      </div>
      <SheetRack className="h-[23rem] sm:h-[28rem] lg:h-auto" />
    </section>
  );
};

export default HomeHero;
