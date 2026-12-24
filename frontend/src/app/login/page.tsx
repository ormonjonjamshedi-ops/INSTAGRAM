import { GuestOnly } from '../../features/auth/guards';
import { LoginPage } from '../../features/auth/login-page';

export default function Page() {
  return <GuestOnly><LoginPage /></GuestOnly>;
}
