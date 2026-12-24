import { GuestOnly } from '../../features/auth/guards';
import { RegisterPage } from '../../features/auth/register-page';

export default function Page() {
  return <GuestOnly><RegisterPage /></GuestOnly>;
}
