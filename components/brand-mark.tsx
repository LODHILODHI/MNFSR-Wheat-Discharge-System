import Image from "next/image";

export function BrandMark({
  size = 168,
  className = "",
  priority = false,
}: {
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/mnfsr-logo.png"
      alt="Ministry of National Food Security and Research"
      width={size}
      height={size}
      priority={priority}
      className={`rounded-full ${className}`}
    />
  );
}

export function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <BrandMark size={52} priority />
      <div>
        <p className="text-sm font-semibold leading-tight text-white">
          MNFSR Wheat Discharge
        </p>
        <p className="text-[11px] text-white/70">Ministry portal</p>
      </div>
    </div>
  );
}
