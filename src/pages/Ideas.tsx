import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchProductsByIds, type ProductSummary } from '@/api/catalog';
import PageShell from '@/components/layout/PageShell';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { IDEAS, type Idea } from '@/content/ideas';
import { cardPrice } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { whatsappLink } from '@/lib/site';
import { cn } from '@/lib/utils';

const PRODUCT_IDS = IDEAS.flatMap((group) => group.ideas.flatMap((idea) => idea.product ?? []));

const IdeaCard = ({ idea, product, large, eager }: { idea: Idea; product?: ProductSummary; large: boolean; eager: boolean }) => {
  const price = product ? cardPrice(product) : null;
  const to = idea.range?.to ?? (product ? `/product/${product.id}` : undefined);
  const body = (
    <>
      <span className={cn('block overflow-hidden rounded-md bg-gray-100', large ? 'aspect-[4/3] lg:aspect-auto lg:h-[29rem]' : 'aspect-[3/4] lg:aspect-auto lg:h-[29rem]')}>
        <img
          src={`/images/ideas/${idea.photo}.webp`}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-700 ease-out [@media(hover:hover)]:group-hover:scale-[1.03]"
        />
      </span>
      <span className="title mt-3.5 block text-lg sm:text-xl">{idea.title}</span>
      {/* A product that has been hidden or removed leaves just the picture. */}
      <span className="mt-1 block min-h-6 text-gray-600">
        {idea.range?.label ?? (product && (
          <>
            <span className="underline-offset-4 group-hover:underline">{product.name}</span>
            {price && <span className="block font-semibold text-gray-900">{price.from && 'From '}₹{formatRupees(price.amount)}</span>}
          </>
        ))}
      </span>
    </>
  );
  return to ? <Link to={to} className="group block">{body}</Link> : <div>{body}</div>;
};

const Ideas = () => {
  const { data: products } = useQuery({ queryKey: ['ideas'], queryFn: () => fetchProductsByIds(PRODUCT_IDS), staleTime: 60_000 });

  return (
    <PageShell title="Ideas">
      <div className="wrap pb-16 pt-10 sm:pb-20 sm:pt-14">
        <h1 className="display text-[2.625rem] sm:text-6xl">Ideas</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-gray-700">
          Photographs from the brands we stock. Every one shows something you can order here, with today’s price.
        </p>
        {IDEAS.map((group, groupIndex) => {
          // The large photo changes sides from one room to the next.
          const flip = groupIndex % 2 === 1;
          return (
            <section key={group.room} aria-labelledby={`room-${groupIndex}`} className="mt-12 sm:mt-16">
              <div className="mb-6 grid gap-x-10 gap-y-1.5 border-t border-gray-300 pt-5 lg:grid-cols-2">
                <h2 id={`room-${groupIndex}`} className="title text-2xl sm:text-3xl">{group.room}</h2>
                <p className="max-w-lg text-gray-700">{group.text}</p>
              </div>
              <ul className={cn('grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5', flip ? 'lg:grid-cols-[1fr_1fr_2fr]' : 'lg:grid-cols-[2fr_1fr_1fr]')}>
                {group.ideas.map((idea, index) => (
                  <li key={idea.photo} className={cn('min-w-0', index === 0 && 'col-span-2 lg:col-span-1', index === 0 && flip && 'lg:order-last')}>
                    <IdeaCard idea={idea} product={products?.find((row) => row.id === idea.product)} large={index === 0} eager={groupIndex === 0} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <section aria-labelledby="own-room" className="mt-14 grid gap-5 rounded-md bg-gray-900 p-6 text-white sm:mt-20 sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div>
            <h2 id="own-room" className="title text-2xl sm:text-3xl">Working on your own room?</h2>
            <p className="mt-2 max-w-xl text-lg text-gray-300">Send a photo or the measurements on WhatsApp. We’ll suggest what fits and give you a price.</p>
          </div>
          <a href={whatsappLink('Hi Katta Interiors, I am working on a room and need some help choosing materials.')} target="_blank" rel="noopener noreferrer" className="btn h-12 bg-white px-6 text-lg text-gray-900 [@media(hover:hover)]:hover:bg-gray-200"><WhatsAppIcon />Ask on WhatsApp</a>
        </section>
      </div>
    </PageShell>
  );
};

export default Ideas;
