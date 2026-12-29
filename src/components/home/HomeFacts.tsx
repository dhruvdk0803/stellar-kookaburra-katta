import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface Fact { title: string; text: string; link: string; label: string }

const FACTS: (Fact & { offline?: Pick<Fact, 'title' | 'text'> })[] = [
  { title: 'Free delivery, even on one hinge', text: 'There’s no minimum order. In Jaipur we try to bring available items in under 2 hours, though we can’t guarantee it.', link: '/shipping', label: 'How delivery works' },
  {
    title: 'Pay the way you like',
    text: 'Card, UPI, net banking or wallet when you order, or UPI when it reaches you.',
    // Until online payment is switched on.
    offline: { title: 'Pay when it arrives', text: 'Choose UPI on Delivery and pay by UPI when your order reaches you. Nothing in advance.' },
    link: '/shipping',
    label: 'Payment options',
  },
  { title: 'Changed your mind?', text: 'Return unused items within 2 days. Laminates, panels, doorskins and digital locks can’t be returned unless they arrive damaged or wrong.', link: '/returns', label: 'Return policy' },
];

const HomeFacts = () => {
  const { onlinePayment } = useAuth();
  return (
    <section aria-label="Delivery, payment and returns" className="border-t border-gray-200">
      <dl className="wrap grid gap-8 py-12 sm:py-14 md:grid-cols-3 md:gap-12">
        {FACTS.map((fact) => {
          const { title, text } = !onlinePayment && fact.offline ? fact.offline : fact;
          return (
            <div key={fact.title}>
              <dt className="title text-xl">{title}</dt>
              <dd className="mt-2 text-pretty text-gray-700">{text} <Link to={fact.link} className="link whitespace-nowrap">{fact.label}</Link></dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
};

export default HomeFacts;
