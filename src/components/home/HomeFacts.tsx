import { Link } from 'react-router-dom';

const FACTS = [
  { title: 'Delivery', text: 'Shipping is free on every order. In Jaipur we try to deliver available items in under 2 hours, though it isn’t guaranteed.', link: '/shipping', label: 'Shipping details' },
  { title: 'Payment', text: 'Pay online by card, UPI, net banking or wallet, or choose UPI on Delivery and pay when it arrives.', link: '/shipping', label: 'Payment options' },
  { title: 'Returns', text: 'Unused items can go back within 2 days. Laminates, panels, doorskins and digital locks are not returnable unless damaged or wrong.', link: '/returns', label: 'Return policy' },
];

const HomeFacts = () => (
  <section aria-label="Delivery, payment and returns" className="wrap py-12 sm:py-16">
    <dl className="grid gap-8 md:grid-cols-3 md:gap-10">
      {FACTS.map((fact) => (
        <div key={fact.title} className="border-t-2 border-gray-900 pt-4">
          <dt className="title text-xl">{fact.title}</dt>
          <dd className="mt-2 text-pretty text-gray-700">{fact.text} <Link to={fact.link} className="link whitespace-nowrap">{fact.label}</Link></dd>
        </div>
      ))}
    </dl>
  </section>
);

export default HomeFacts;
