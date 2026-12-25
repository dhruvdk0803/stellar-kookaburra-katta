import { Link } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import HomeBrands from '@/components/home/HomeBrands';
import { useBrands, useCategoryTree } from '@/hooks/useCatalog';
import { whatsappLink } from '@/lib/site';

const About = () => {
  const { data: tree } = useCategoryTree();
  const { data: brands } = useBrands();
  const products = tree?.reduce((sum, root) => sum + root.productCount, 0);

  return (
    <PageShell title="About">
      <div className="grid border-b border-gray-200 lg:grid-cols-2">
        <div className="flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-14 lg:py-20 xl:px-20">
          <h1 className="display text-5xl sm:text-6xl">One shop for the whole interior</h1>
          <p className="mt-6 max-w-xl text-pretty text-xl leading-relaxed text-gray-700">
            Katta Interior sells interior and construction materials from Jaipur, Rajasthan. We started with sunmica and wall panels. Now the same order can carry the hinges, switches, lights, pipes and adhesive too.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/shop" className="btn btn-signal">Shop materials</Link>
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="btn btn-line"><WhatsAppIcon />Talk to us</a>
          </div>
        </div>
        <img src="/images/home/materials-studio.webp" alt="Wood, stone-finish and fluted panels standing in a studio" width={1024} height={880} className="h-full max-h-[40rem] w-full object-cover" />
      </div>
      <section aria-labelledby="about-how" className="wrap py-12 sm:py-16">
        <h2 id="about-how" className="title max-w-2xl text-3xl sm:text-4xl">
          {products && brands ? `${products.toLocaleString('en-IN')} products from ${brands.length} brands` : 'Named brands, clear prices'}
        </h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-700">
          Every product shows its brand, price and specifications before you order. If you’re not sure what will fit or match, send a photo or a list on WhatsApp and we’ll help you choose.
        </p>
      </section>
      <HomeBrands />
    </PageShell>
  );
};

export default About;
