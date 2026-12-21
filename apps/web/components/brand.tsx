import { Icon } from './icon';
export function Brand() {
  return <div className="brand"><span className="brand-mark"><Icon name="vault" width={23} height={23}/></span><span>EnvVault<span className="brand-dot">.</span><small>SECRET WORKSPACE</small></span></div>;
}
