import { Link } from 'react-router-dom';
import TextPage from '@/components/content/TextPage';

const PrivacyPolicy = () => (
  <TextPage title="Privacy policy">
    <section>
      <h2>1. Information We Collect</h2>
      <p>We collect information that you provide directly to us. For example, we collect information when you create an account, place an order, subscribe to our newsletter, or communicate with us. The types of information we may collect include your name, email address, postal address, phone number, and payment information.</p>
      <p>At checkout you may optionally share your exact delivery location by using your device's location or placing a pin on a map. We use it only to help deliver your order. To show a readable address for the pin, its coordinates are sent to OpenStreetMap's address lookup service. You can always skip this step and provide your address only.</p>
    </section>

    <section>
      <h2>2. How We Use Your Information</h2>
      <p>We use the information we collect to:</p>
      <ul>
        <li>Process your transactions and send you related information, including order confirmations and receipts.</li>
        <li>Send you technical notices, updates, security alerts, and support messages.</li>
        <li>Respond to your comments, questions, and customer service requests.</li>
        <li>Communicate with you about products, services, offers, and events offered by Katta Interiors.</li>
      </ul>
    </section>

    <section>
      <h2>3. Sharing of Information</h2>
      <p>We do not share or sell your personal information to third parties for their marketing purposes. We may share your information with third-party vendors, consultants, and other service providers who need access to such information to carry out work on our behalf (such as payment processors and shipping companies).</p>
    </section>

    <section>
      <h2>4. Security</h2>
      <p>We take reasonable measures to help protect information about you from loss, theft, misuse, and unauthorized access, disclosure, alteration, and destruction.</p>
    </section>

    <section>
      <h2>5. Deleting Your Account</h2>
      <p>You can delete your account at any time on the <Link to="/delete-account">Delete account</Link> page, on the website or in the app. That page also lists what we delete and what we keep.</p>
    </section>
  </TextPage>
);

export default PrivacyPolicy;
