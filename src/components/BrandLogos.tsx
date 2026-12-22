import type { SVGProps } from 'react';
import { ExternalLink } from 'lucide-react';

type LogoProps = SVGProps<SVGSVGElement> & { size?: number };

export function VannDiamondLogo({ size = 20, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M16 2.5L28 11.2L16 29.5L4 11.2L16 2.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M4 11.2H28M16 2.5L11.2 11.2L16 29.5L20.8 11.2L16 2.5Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        opacity="0.78"
      />
    </svg>
  );
}

export function BaseLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="10" fill="#0052FF" />
      <path
        d="M12 6.2A5.8 5.8 0 1 1 6.22 12.6H14.5V11.4H6.22A5.8 5.8 0 0 1 12 6.2Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function WalletConnectLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect width="24" height="24" rx="6" fill="#3B99FC" />
      <path
        d="M7.6 9.8C10.03 7.42 13.97 7.42 16.4 9.8L16.7 10.1C16.82 10.22 16.82 10.42 16.7 10.54L15.65 11.57C15.59 11.63 15.49 11.63 15.43 11.57L15 11.15C13.34 9.52 10.66 9.52 9 11.15L8.55 11.59C8.49 11.65 8.39 11.65 8.33 11.59L7.28 10.56C7.16 10.44 7.16 10.24 7.28 10.12L7.6 9.8ZM18.47 11.83L19.4 12.74C19.52 12.86 19.52 13.06 19.4 13.18L15.2 17.3C15.08 17.42 14.88 17.42 14.76 17.3L12.1 14.69C12.04 14.63 11.96 14.63 11.9 14.69L9.24 17.3C9.12 17.42 8.92 17.42 8.8 17.3L4.6 13.18C4.48 13.06 4.48 12.86 4.6 12.74L5.53 11.83C5.65 11.71 5.85 11.71 5.97 11.83L8.8 14.6C8.86 14.66 8.96 14.66 9.02 14.6L11.78 11.89C11.9 11.77 12.1 11.77 12.22 11.89L14.98 14.6C15.04 14.66 15.14 14.66 15.2 14.6L18.03 11.83C18.15 11.71 18.35 11.71 18.47 11.83Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function OpenSeaLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="10" fill="#2081E2" />
      <path
        d="M6.8 12.8L10.3 7.3C10.5 7 11 7.1 11 7.5V12.8H6.8Z"
        fill="#FFFFFF"
        opacity="0.92"
      />
      <path
        d="M12.1 6.5C14.7 8.4 15.9 10.6 15.5 12.8H12.1V6.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M6.3 14.1H17.7C17.1 16 15.4 17.2 12.2 17.2C9 17.2 7 16 6.3 14.1Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function PinataLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect width="24" height="24" rx="6" fill="#1E1B2E" />
      <path
        d="M12 4.5L18.5 8.2V15.8L12 19.5L5.5 15.8V8.2L12 4.5Z"
        stroke="#FACC15"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M12 4.5V12M12 12L18.5 8.2M12 12L5.5 8.2M12 12V19.5"
        stroke="#A78BFA"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ElevenLabsLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect width="24" height="24" rx="6" fill="#0F172A" stroke="#334155" strokeWidth="1" />
      <rect x="8.2" y="6" width="2.8" height="12" rx="1" fill="#F8FAFC" />
      <rect x="13" y="6" width="2.8" height="12" rx="1" fill="#F8FAFC" />
    </svg>
  );
}

export function GeminiLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient id="vxjGeminiGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.2C12.85 7.7 16.3 11.15 21.8 12C16.3 12.85 12.85 16.3 12 21.8C11.15 16.3 7.7 12.85 2.2 12C7.7 11.15 11.15 7.7 12 2.2Z"
        fill="url(#vxjGeminiGrad)"
      />
    </svg>
  );
}

export function GoogleMapsLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M12 3C8.4 3 5.5 5.9 5.5 9.5C5.5 14.2 12 21 12 21C12 21 18.5 14.2 18.5 9.5C18.5 5.9 15.6 3 12 3Z"
        fill="#34A853"
      />
      <circle cx="12" cy="9.5" r="3" fill="#FFFFFF" />
    </svg>
  );
}

export function CloudSqlLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <ellipse cx="12" cy="6.8" rx="6.8" ry="2.6" fill="#60A5FA" />
      <path
        d="M5.2 6.8V12C5.2 13.4 8.2 14.6 12 14.6C15.8 14.6 18.8 13.4 18.8 12V6.8"
        stroke="#60A5FA"
        strokeWidth="1.6"
      />
      <path
        d="M5.2 12V17.2C5.2 18.6 8.2 19.8 12 19.8C15.8 19.8 18.8 18.6 18.8 17.2V12"
        stroke="#93C5FD"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function GitHubLogo({ size = 16, className = '', ...props }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 2C6.48 2 2 6.58 2 12.26C2 16.8 4.87 20.64 8.84 22C9.34 22.09 9.52 21.78 9.52 21.51C9.52 21.27 9.51 20.47 9.51 19.62C7 20.09 6.35 19 6.15 18.43C6.04 18.14 5.55 17.25 5.12 17.01C4.77 16.82 4.27 16.35 5.11 16.34C5.9 16.33 6.46 17.08 6.65 17.39C7.55 18.93 8.99 18.5 9.56 18.23C9.65 17.56 9.91 17.11 10.2 16.85C7.98 16.59 5.66 15.72 5.66 11.83C5.66 10.72 6.05 9.81 6.69 9.1C6.59 8.84 6.24 7.79 6.79 6.38C6.79 6.38 7.63 6.11 9.54 7.42C10.34 7.19 11.19 7.08 12.04 7.08C12.89 7.08 13.74 7.19 14.54 7.42C16.45 6.1 17.29 6.38 17.29 6.38C17.84 7.79 17.49 8.84 17.39 9.1C18.03 9.81 18.42 10.71 18.42 11.83C18.42 15.73 16.09 16.59 13.86 16.85C14.23 17.17 14.55 17.79 14.55 18.76C14.55 20.14 14.54 21.25 14.54 21.51C14.54 21.78 14.72 22.1 15.22 22C19.19 20.64 22.05 16.8 22.05 12.26C22.05 6.58 17.57 2 12 2Z" />
    </svg>
  );
}

export const PARTNER_URLS = {
  gemini: 'https://ai.google.dev/',
  base: 'https://www.base.org/',
  pinata: 'https://app.pinata.cloud/',
  opensea: 'https://opensea.io/',
  walletconnect: 'https://walletconnect.network/',
  elevenlabs: 'https://elevenlabs.io/',
  elevenlabsVoicebox: 'https://elevenlabs.io/app/voice-lab',
  googleMaps: 'https://maps.google.com/',
  cloudSql: 'https://cloud.google.com/sql',
  github: 'https://github.com/',
} as const;

export interface EcosystemLogoActions {
  onOpenMarketplace: () => void;
  onOpenWallet: () => void;
  onOpenNftStudio: () => void;
  onOpenPinata: () => void;
  onOpenElevenLabs: () => void;
  onOpenGemini: () => void;
  onOpenMaps: () => void;
  onOpenVault: () => void;
  compact?: boolean;
}

export function EcosystemLogoBar({
  onOpenMarketplace,
  onOpenWallet,
  onOpenNftStudio,
  onOpenPinata,
  onOpenElevenLabs,
  onOpenGemini,
  onOpenMaps,
  onOpenVault,
  compact = false,
}: EcosystemLogoActions) {
  const items: Array<{
    label: string;
    icon: (props: LogoProps) => React.ReactElement;
    onClick?: () => void;
    href?: string;
    title: string;
  }> = [
    {
      label: 'Gemini',
      icon: GeminiLogo,
      onClick: onOpenGemini,
      href: PARTNER_URLS.gemini,
      title: 'Open Gemini AI Studio (or visit ai.google.dev)',
    },
    {
      label: 'Base',
      icon: BaseLogo,
      onClick: onOpenWallet,
      href: PARTNER_URLS.base,
      title: 'Connect Base Mainnet / RWA Mints (or visit base.org)',
    },
    {
      label: 'Pinata',
      icon: PinataLogo,
      onClick: onOpenPinata,
      href: PARTNER_URLS.pinata,
      title: 'Open Pinata Cloud IPFS (or visit app.pinata.cloud)',
    },
    {
      label: 'ElevenLabs VB',
      icon: ElevenLabsLogo,
      onClick: onOpenElevenLabs,
      href: PARTNER_URLS.elevenlabs,
      title: 'Open ElevenLabs Voicebox & SFX Studio (or visit elevenlabs.io)',
    },
    {
      label: 'OpenSea',
      icon: OpenSeaLogo,
      onClick: onOpenNftStudio,
      href: PARTNER_URLS.opensea,
      title: 'Open NFT Studio (or visit opensea.io)',
    },
    {
      label: 'WalletConnect',
      icon: WalletConnectLogo,
      onClick: onOpenWallet,
      href: PARTNER_URLS.walletconnect,
      title: 'WalletConnect pairing (or visit walletconnect.network)',
    },
    {
      label: 'VXJ Market',
      icon: VannDiamondLogo,
      onClick: onOpenMarketplace,
      title: 'Open In-App Marketplace & Floor Showcase',
    },
    {
      label: 'Maps',
      icon: GoogleMapsLogo,
      onClick: onOpenMaps,
      href: PARTNER_URLS.googleMaps,
      title: 'Open Vault Map Explorer (or visit maps.google.com)',
    },
    {
      label: 'Cloud SQL',
      icon: CloudSqlLogo,
      onClick: onOpenVault,
      href: PARTNER_URLS.cloudSql,
      title: 'Open Cloud SQL Vault',
    },
    {
      label: 'GitHub',
      icon: GitHubLogo,
      href: PARTNER_URLS.github,
      title: 'Open GitHub',
    },
  ];

  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto py-0.5"
      aria-label="Connected studio ecosystem logos and portals"
    >
      {items.map(({ label, icon: Icon, onClick, href, title }) => (
        <div
          key={label}
          className="inline-flex items-center rounded-lg bg-slate-900/90 border border-slate-800 hover:border-slate-600 transition-colors shrink-0"
        >
          {onClick ? (
            <button
              type="button"
              onClick={onClick}
              title={title}
              className={`inline-flex items-center gap-1.5 ${
                compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              } font-medium text-slate-200 hover:text-white whitespace-nowrap`}
            >
              <Icon size={compact ? 13 : 14} className="shrink-0 text-cyan-300" />
              <span>{label}</span>
            </button>
          ) : (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              title={title}
              className={`inline-flex items-center gap-1.5 ${
                compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              } font-medium text-slate-200 hover:text-white whitespace-nowrap`}
            >
              <Icon size={compact ? 13 : 14} className="shrink-0 text-slate-200" />
              <span>{label}</span>
            </a>
          )}
          {onClick && href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${label} website`}
              aria-label={`Open ${label} official portal`}
              className="pr-2 pl-1 py-1 text-slate-500 hover:text-cyan-300 transition-colors border-l border-slate-800/90"
            >
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
