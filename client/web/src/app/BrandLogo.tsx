type BrandLogoProps = {
  className?: string;
};

export default function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span className={`brand-logo${className ? ` ${className}` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" role="img" aria-hidden="true" focusable="false">
        <path d="M8 16l16-8 16 8-16 8-16-8Z" />
        <path d="M8 16v16l16 8 16-8V16" />
        <path d="M22 26a4 4 0 0 1 8 0c0 2-2 3-2 4v2h-4v-2c0-3 2-3 2-4a2 2 0 0 0-4 0" />
        <circle cx="24" cy="36.5" r="2" />
      </svg>
    </span>
  );
}
