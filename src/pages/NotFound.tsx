import { Link } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';

const NotFound = () => (
  <PageShell title="Page not found">
    <div className="wrap py-20 sm:py-28">
      <h1 className="display max-w-3xl text-5xl sm:text-7xl">This page isn’t in stock</h1>
      <p className="mt-5 max-w-md text-lg text-gray-700">The link may be old or mistyped. Search above, or start from the shop.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/shop" className="btn btn-signal">Go to the shop</Link>
        <Link to="/" className="btn btn-line">Home</Link>
      </div>
    </div>
  </PageShell>
);

export default NotFound;
