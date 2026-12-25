import { Navigate } from 'react-router-dom';
import { categoryShopUrl } from '@/lib/catalog';

/**
 * Old address of the pipes and fittings page. The shop shows the same products
 * with proper filters now, so saved links and ads simply land there.
 */
const Plumbing = () => <Navigate to={categoryShopUrl('apollo-cpvc-fittings-pipes')} replace />;

export default Plumbing;
