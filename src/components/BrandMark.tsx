export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconSize = size === 'lg' ? 'w-10 h-10' : size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`${iconSize} rounded-xl bg-[#0F766E] text-white inline-flex items-center justify-center shadow-[0_1px_2px_rgba(15,118,110,0.22)] shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 20.5C12 20.5 4.5 15.8 4.5 9.8C4.5 7.2 6.5 5.2 9 5.2C10.5 5.2 11.4 6 12 6.9C12.6 6 13.5 5.2 15 5.2C17.5 5.2 19.5 7.2 19.5 9.8C19.5 15.8 12 20.5 12 20.5Z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M12 9.5V14.5M9.5 12H14.5" strokeLinecap="round" />
        </svg>
      </span>
      <span className={`${textSize} font-bold tracking-tight text-[#132A27]`}>CareNest</span>
    </span>
  );
}
