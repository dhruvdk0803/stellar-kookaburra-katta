import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { deleteMyAccount } from '@/api/auth';
import TextPage from '@/components/content/TextPage';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/errors';
import { whatsappLink } from '@/lib/site';

/** Google Play also links here, so the page explains itself to visitors who aren't signed in. */
const DeleteAccount = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await deleteMyAccount();
      await signOut();
      toast.success('Your account has been deleted');
      navigate('/', { replace: true });
    } catch (error) {
      toast.error(`Your account was not deleted: ${getErrorMessage(error)}`);
      setBusy(false);
    }
  };

  return (
    <TextPage title="Delete account">
      <section>
        <h2>Delete your Katta Interiors account</h2>
        <p>This works for the website and the Katta Interiors app, which share one account. It happens at once and can’t be undone.</p>
        {user?.role === 'admin' ? <p>You are signed in with a staff account, which can’t be deleted here.</p> : user ? (
          <AlertDialog>
            <p>You are signed in as <strong className="[overflow-wrap:anywhere]">{user.email}</strong>.</p>
            <AlertDialogTrigger asChild><button type="button" disabled={busy} className="btn btn-ink mt-5">{busy ? 'Deleting…' : 'Delete my account'}</button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account for good?</AlertDialogTitle>
                <AlertDialogDescription>You won’t be able to sign in or see your orders here any more. Orders on their way will still be delivered.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my account</AlertDialogCancel>
                <AlertDialogAction onClick={remove}>Delete account</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <ul>
            <li><Link to="/login">Sign in</Link>, open Account and choose “Delete account”.</li>
            <li>Can’t sign in? <a href={whatsappLink('Hi Katta Interiors, please delete my account. My account email is: ')} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a> with the email address of your account. We’ll check that it’s yours and delete it for you.</li>
          </ul>
        )}
      </section>

      <section>
        <h2>What we delete</h2>
        <ul>
          <li>Your name, email address, phone number and password.</li>
          <li>Your link to Google sign-in, if you used it, and every signed-in device.</li>
          <li>The exact map location on orders that are finished.</li>
          <li>Your name on reviews you wrote. The review itself stays, without a link to you.</li>
        </ul>
      </section>

      <section>
        <h2>What we keep</h2>
        <p>Orders you placed stay in our business records, with their delivery address and contact number, for accounting, tax, returns and disputes. They are no longer linked to your name or email address.</p>
      </section>
    </TextPage>
  );
};

export default DeleteAccount;
