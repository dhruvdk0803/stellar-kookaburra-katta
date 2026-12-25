import PageShell from '@/components/layout/PageShell';
import HomeBrands from '@/components/home/HomeBrands';
import HomeCategories from '@/components/home/HomeCategories';
import HomeFacts from '@/components/home/HomeFacts';
import HomeFinishes from '@/components/home/HomeFinishes';
import HomeHero from '@/components/home/HomeHero';
import HomeNewArrivals from '@/components/home/HomeNewArrivals';
import HomeQuote from '@/components/home/HomeQuote';

// Every catalogue section reads live rows, so products, brands and categories
// added in the admin panel appear here without a code change.
const Index = () => (
  <PageShell>
    <HomeHero />
    <HomeCategories />
    <HomeFinishes />
    <HomeNewArrivals />
    <HomeBrands />
    <HomeQuote />
    <HomeFacts />
  </PageShell>
);

export default Index;
