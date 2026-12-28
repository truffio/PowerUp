/** Small drawn symbols, so that words never have to rely on colour. Decoration only: the words say the same. */
const PATHS = {
  met: <><circle cx="12" cy="12" r="9" /><path d="m7.5 12.5 3 3 6-6.5" /></>,
  short: <><path d="M12 3 22 20H2Z" /><path d="M12 9.5v5M12 17.2v.3" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.3v.3" /></>,
  good: <path d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7Z" />,
  sun: <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />,
  cloud: <path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5-1A4.6 4.6 0 0 0 7 18.5Z" />,
  overcast: <><path d="M6 16h10.5a3.6 3.6 0 0 0 .4-7.2 5.4 5.4 0 0 0-10.4-.9A4.1 4.1 0 0 0 6 16Z" /><path d="M7 20h12" /></>,
  pause: <path d="M8.5 5v14M15.5 5v14" strokeWidth="3.5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="shell-icon" data-icon={name} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
